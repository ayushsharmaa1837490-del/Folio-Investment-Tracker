import type { Express, Request } from "express";
import { z } from "zod";
import type { State, Price, Snapshot } from "../shared/types.js";
import { calculate, DomainError, today } from "./engine.js";
import { manualPrice } from "./planning.js";
import { assertAccount, audit, scoped } from "./workspace.js";

const name = z.string().trim().min(1).max(60);
const amount = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,2})?$/,
    "Enter an INR amount with at most 2 decimals.",
  );
const base = {
  id: z.string().uuid(),
  amount: amount.refine((v) => Number(v) > 0, "Amount must be positive."),
};
const symbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9.&-]{0,19}$/);
const date = z.iso
  .date()
  .refine(
    (d) => d >= "1900-01-01" && d <= today(),
    "Choose today or a past date.",
  );
const payment = z.object({
  ...base,
  kind: z.literal("dividend"),
  symbol,
  date,
  portfolio_id: z.string().min(1).max(80),
});
const record = z.discriminatedUnion("kind", [
  payment,
  z.object({ ...base, kind: z.literal("goal"), name, saved: amount }),
  z.object({ ...base, kind: z.enum(["asset", "debt"]), name }),
]);
export const recordList = z
  .array(record)
  .max(2000)
  .refine(
    (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
    "Duplicate record IDs.",
  );
const snapshot = z.object({
  symbol,
  date,
  price: manualPrice,
  source: z.enum(["MANUAL", "DEMO", "ALPHA_VANTAGE"]),
});
export const snapshotList = z
  .array(snapshot)
  .max(20000)
  .refine(
    (rows) => new Set(rows.map((r) => r.date + r.symbol)).size === rows.length,
    "Duplicate dated prices.",
  );

export function availableDates(s: State) {
  return [
    ...new Set([
      ...(s.historyPrices || []).map((r) => r.date),
      ...Object.values(s.prices).map((p) => p.as_of.slice(0, 10)),
    ]),
  ]
    .sort()
    .reverse();
}

// Reconstruct the ledger as of the chosen day, without substituting later quotes.
export function onDate(s: State, day: string) {
  const prices: Record<string, Price> = {};
  const stamp = day + "T23:59:59.999Z";
  for (const row of s.historyPrices || [])
    if (row.date === day)
      prices[row.symbol] = {
        symbol: row.symbol,
        source: row.source,
        price: row.price,
        as_of: stamp,
        fetched_at: stamp,
        currency: "INR",
      };
  for (const p of Object.values(s.prices))
    if (p.as_of.slice(0, 10) === day) prices[p.symbol] = p;
  return calculate(
    {
      ...s,
      prices,
      transactions: s.transactions.filter((t) => t.trade_date <= day),
    },
    new Date(stamp),
  );
}

export function registerJournal(
  app: Express,
  read: (req: Request) => Promise<State>,
  save: (req: Request, s: State) => Promise<void>,
) {
  app.get("/api/history", async (req, res) => {
    const s = scoped(await read(req), req.query.portfolio_id);
    res.json(onDate(s, date.parse(req.query.date)));
  });
  app.put("/api/history", async (req, res) => {
    const s = await read(req);
    const row: Snapshot = snapshot.parse({ ...req.body, source: "MANUAL" });
    if (req.body.revision !== s.revision)
      throw new DomainError("STALE", "Reload before saving a price.", 409);
    if (
      row.date === today() ||
      s.prices[row.symbol]?.as_of.slice(0, 10) === row.date
    )
      throw new DomainError(
        "DATE",
        "This date uses the saved holding price. Use Holdings for a new current price.",
      );
    if (
      !onDate(scoped(s, req.body.portfolio_id), row.date).holdings.some(
        (h) => h.symbol === row.symbol,
      )
    )
      throw new DomainError("DATE", "Select a holding open on this date.");
    const other = (s.historyPrices || []).filter(
      (p) => p.symbol !== row.symbol || p.date !== row.date,
    );
    s.historyPrices = snapshotList.parse([...other, row]);
    audit(
      s,
      "HISTORICAL_PRICE",
      row.symbol + " · " + row.date + " · INR " + row.price,
    );
    await save(req, s);
    res.json(row);
  });
  app.put("/api/records", async (req, res) => {
    const s = await read(req);
    const body = z
      .object({ revision: z.number().int(), records: recordList })
      .parse(req.body);
    if (body.revision !== s.revision)
      throw new DomainError(
        "STALE",
        "The workspace changed. Reload before saving.",
        409,
      );
    for (const r of body.records)
      if (r.kind === "dividend") assertAccount(s, r.portfolio_id);
    s.records = body.records;
    audit(
      s,
      "RECORDS_UPDATED",
      "Saved " + body.records.length + " financial records",
    );
    await save(req, s);
    res.json({ ok: true });
  });
}
