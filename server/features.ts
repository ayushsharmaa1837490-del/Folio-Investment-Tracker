import type { Express, Request } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { State } from "../shared/types.js";
import { calculate, DomainError, transactionSchema } from "./engine.js";
import { importSchema, newTrades, previewImport } from "./imports.js";
import { assertAccount, audit, normalize, undo } from "./workspace.js";
import {
  registerJournal,
  recordList,
  snapshotList,
  availableDates,
} from "./journal.js";
import {
  manualPrice,
  previewPrices,
  previewSale,
  setPrice,
} from "./planning.js";

type Read = (req: Request) => Promise<State>;
type Save = (req: Request, state: State) => Promise<void>;
const accountSchema = z.object({
  name: z.string().trim().min(1).max(60),
  broker: z.string().trim().max(60).default(""),
});
const policySchema = z.object({
  name: z.string().trim().min(1).max(60),
  effective_from: z.iso.date().refine((v) => v >= "1900-01-01"),
  long_term_days: z.number().int().min(1).max(3650),
  notes: z.string().trim().min(1).max(500),
});
const goalSchema = z.object({
  name: z.string().trim().min(1).max(60),
  target: z
    .string()
    .regex(
      /^\d{1,12}(\.\d{1,2})?$/,
      "Use a positive INR amount with up to 2 decimal places.",
    )
    .refine((v) => Number(v) > 0, "Goal must be greater than zero."),
});

export function registerFeatures(app: Express, read: Read, save: Save) {
  registerJournal(app, read, save);
  app.get("/api/workspace", async (req, res) => {
    const s = await read(req);
    res.json({
      accounts: s.accounts,
      records: s.records ?? [],
      priceDates: availableDates(s),
      policies: s.policies,
      sectors: s.sectors,
      revision: s.revision,
      goal: s.goal ?? null,
      transaction_count: s.transactions.length,
    });
  });
  app.put("/api/goal", async (req, res) => {
    const { goal } = z.object({ goal: goalSchema.nullable() }).parse(req.body);
    const s = await read(req);
    s.goal = goal;
    audit(
      s,
      "GOAL_UPDATED",
      goal ? `${goal.name}: INR ${goal.target}` : "Investment goal removed",
    );
    await save(req, s);
    res.json(goal);
  });
  app.post("/api/accounts", async (req, res) => {
    const body = accountSchema.parse(req.body);
    const s = await read(req);
    if (s.accounts!.length >= 25)
      throw new DomainError("ACCOUNT_LIMIT", "Maximum 25 portfolios.");
    const account = { ...body, id: randomUUID() };
    s.accounts!.push(account);
    audit(s, "ACCOUNT_CREATED", account.name);
    await save(req, s);
    res.status(201).json(account);
  });
  app.put("/api/accounts/:id", async (req, res) => {
    const body = accountSchema.parse(req.body);
    const s = await read(req);
    assertAccount(s, String(req.params.id));
    const account = s.accounts!.find((a) => a.id === req.params.id)!;
    Object.assign(account, body);
    audit(s, "ACCOUNT_UPDATED", account.name);
    await save(req, s);
    res.json(account);
  });
  app.post("/api/policies", async (req, res) => {
    const body = policySchema.parse(req.body);
    const s = await read(req);
    if (s.policies!.length >= 100)
      throw new DomainError("POLICY_LIMIT", "Maximum 100 policy versions.");
    const policy = {
      ...body,
      id: randomUUID(),
      created_at: new Date().toISOString(),
    };
    s.policies!.push(policy);
    audit(
      s,
      "POLICY_CREATED",
      `${policy.name}; effective ${policy.effective_from}; threshold ${policy.long_term_days} days`,
    );
    await save(req, s);
    res.status(201).json(policy);
  });
  app.post("/api/planning/sell", async (req, res) => {
    res.json(previewSale(await read(req), req.body));
  });
  app.post("/api/planning/prices", async (req, res) => {
    const input = z
      .object({
        csv: z.string().min(1).max(80000),
        portfolio_id: z.string().default("all"),
        commit: z.boolean().default(false),
        revision: z.number().int().optional(),
      })
      .parse(req.body);
    const s = await read(req);
    if (input.commit && input.revision !== s.revision)
      throw new DomainError(
        "PRICE_CHANGED",
        "Your workspace changed. Preview these prices again.",
        409,
      );
    const rows = previewPrices(s, input.csv, input.portfolio_id);
    if (!input.commit) return void res.json({ rows, revision: s.revision });
    const at = new Date().toISOString();
    for (const row of rows) setPrice(s, row.symbol, row.price, at);
    audit(
      s,
      "BULK_PRICES",
      "Updated manual prices for " + rows.length + " holdings",
    );
    await save(req, s);
    res.json({ updated: rows.length });
  });
  app.put("/api/portfolio/prices/:symbol", async (req, res) => {
    const s = await read(req);
    const symbol = String(req.params.symbol);
    const price = manualPrice.parse(req.body.price);
    if (!calculate(s).holdings.some((h) => h.symbol === symbol))
      throw new DomainError("NOT_FOUND", "Open holding not found.", 404);
    setPrice(s, symbol, price, new Date().toISOString());
    audit(s, "MANUAL_PRICE", `${symbol}: INR ${price}`);
    await save(req, s);
    res.json(s.prices[symbol]);
  });
  app.put("/api/sectors/:symbol", async (req, res) => {
    const sector = z.string().trim().min(1).max(50).parse(req.body.sector);
    const s = await read(req);
    const symbol = String(req.params.symbol);
    if (!s.transactions.some((t) => t.symbol === symbol))
      throw new DomainError(
        "NOT_FOUND",
        "Record a trade in this symbol first.",
        404,
      );
    s.sectors![symbol] = sector;
    audit(s, "SECTOR_UPDATED", `${symbol}: ${sector}`);
    await save(req, s);
    res.json({ symbol, sector });
  });
  app.post("/api/import/preview", async (req, res) => {
    res.json(previewImport(await read(req), importSchema.parse(req.body)));
  });
  app.post("/api/import/commit", async (req, res) => {
    const input = importSchema.parse(req.body);
    const s = await read(req);
    if (input.revision !== s.revision)
      throw new DomainError(
        "IMPORT_CHANGED",
        "Your ledger changed. Preview the file again before importing.",
        409,
      );
    const preview = previewImport(s, input);
    if (preview.error || preview.rows.some((r) => r.error))
      throw new DomainError(
        "IMPORT_INVALID",
        preview.error || "Fix the invalid rows and preview again.",
      );
    const rows = preview.rows.filter(
      (r) => !r.duplicate || !input.skip_duplicates,
    );
    if (!rows.length)
      throw new DomainError(
        "IMPORT_EMPTY",
        "There are no new trades to import.",
      );
    const trades = newTrades(s, rows);
    s.transactions.push(...trades);
    audit(
      s,
      "CSV_IMPORT",
      `Imported ${trades.length} trades`,
      trades.map((after) => ({ after })),
    );
    await save(req, s);
    res.status(201).json({ imported: trades.length });
  });
  app.get("/api/audit", async (req, res) =>
    res.json((await read(req)).audit!.slice().reverse()),
  );
  app.post("/api/audit/:id/undo", async (req, res) => {
    const s = await read(req);
    undo(s, String(req.params.id));
    await save(req, s);
    res.json({ ok: true });
  });
  app.get("/api/backup", async (req, res) => {
    const s = await read(req);
    // Deleted or renamed trades can leave cached prices with no matching symbol.
    const symbols = new Set(s.transactions.map((trade) => trade.symbol));
    res
      .attachment(`folio-backup-${new Date().toISOString().slice(0, 10)}.json`)
      .json({
        format: "folio-v2",
        records: s.records ?? [],
        historyPrices: s.historyPrices ?? [],
        exported_at: new Date().toISOString(),
        revision: s.revision,
        goal: s.goal ?? null,
        accounts: s.accounts,
        transactions: s.transactions,
        prices: Object.fromEntries(
          Object.entries(s.prices).filter(([symbol]) => symbols.has(symbol)),
        ),
        policies: s.policies,
        sectors: s.sectors,
        demo: s.demo,
      });
  });
  app.post("/api/backup/restore", async (req, res) => {
    const s = await read(req);
    if (s.transactions.length || s.records?.length)
      throw new DomainError(
        "RESTORE_NOT_EMPTY",
        "Restore into an empty workspace to protect trades and financial records.",
        409,
      );
    const trade = transactionSchema.and(
      z.object({
        id: z.string().uuid(),
        created_at: z.iso.datetime(),
        updated_at: z.iso.datetime(),
        sequence: z.number().int().positive(),
      }),
    );
    const backup = z
      .object({
        format: z.literal("folio-v2"),
        records: recordList.default([]),
        historyPrices: snapshotList.default([]),
        goal: goalSchema.nullable().default(null),
        demo: z.boolean(),
        accounts: z
          .array(
            accountSchema.extend({
              id: z
                .string()
                .min(1)
                .max(80)
                .regex(/^[\w-]+$/),
            }),
          )
          .min(1)
          .max(25),
        transactions: z.array(trade).max(10000),
        prices: z.record(
          z.string(),
          z.object({
            symbol: z.string(),
            price: z
              .string()
              .regex(/^\d{1,9}(\.\d{1,6})?$/)
              .refine((v) => Number(v) > 0),
            currency: z.literal("INR"),
            source: z.enum(["MANUAL", "DEMO", "ALPHA_VANTAGE"]),
            as_of: z.iso.datetime(),
            fetched_at: z.iso.datetime(),
            error: z.string().max(500).optional(),
          }),
        ),
        policies: z
          .array(
            policySchema.extend({
              id: z.string().min(1).max(80),
              created_at: z.iso.datetime(),
            }),
          )
          .min(1)
          .max(100),
        sectors: z.record(z.string().max(20), z.string().max(50)),
      })
      .parse(req.body);
    const unique = (values: (string | number)[]) =>
      new Set(values).size === values.length;
    if (
      !unique(backup.transactions.map((t) => t.id)) ||
      !unique(backup.transactions.map((t) => t.sequence)) ||
      !unique(backup.accounts.map((a) => a.id)) ||
      !unique(backup.policies.map((p) => p.id)) ||
      !backup.policies.some((p) => p.effective_from === "1900-01-01")
    )
      throw new DomainError(
        "BACKUP_INVALID",
        "Backup has duplicate identifiers or no baseline policy.",
      );
    const next = normalize({ ...s, ...backup });
    if (
      next.historyPrices?.some(
        (r) => next.prices[r.symbol]?.as_of.slice(0, 10) === r.date,
      )
    )
      throw new DomainError(
        "BACKUP_INVALID",
        "Duplicate current and historical price for the same day.",
      );
    for (const entry of next.records ?? [])
      if (entry.kind === "dividend") assertAccount(next, entry.portfolio_id);
    for (const t of next.transactions)
      assertAccount(next, t.portfolio_id || "main");
    for (const [symbol, price] of Object.entries(next.prices))
      if (
        symbol !== price.symbol ||
        !next.transactions.some((t) => t.symbol === symbol)
      )
        throw new DomainError(
          "BACKUP_INVALID",
          "A saved price has no matching trade symbol.",
        );
    audit(
      next,
      "BACKUP_RESTORED",
      `Restored ${next.transactions.length} trades. Original audit history is not imported.`,
    );
    await save(req, next);
    res.json({ restored: next.transactions.length });
  });
}
