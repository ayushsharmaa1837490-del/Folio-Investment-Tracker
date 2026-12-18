import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import type { NextFunction, Request, Response } from "express";
import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { z, ZodError } from "zod";
import type { State } from "../shared/types.js";
import { configureAuth } from "./auth.js";
import { seedDemo } from "./demo.js";
import {
  calculate,
  DomainError,
  report,
  reportCsv,
  transactionSchema,
} from "./engine.js";
import { registerFeatures } from "./features.js";
import { registerMarketChart } from "./market.js";
import { reportPdf } from "./reports.js";
import { openDatabase, SqliteRepository } from "./repository.js";
import { assertAccount, audit, normalize, scoped } from "./workspace.js";
export function createApp(
  options: {
    dataDir?: string;
  } = {},
) {
  const app = express();
  const db = openDatabase(options.dataDir);
  const repo = new SqliteRepository(db);
  const origins = (
    process.env.APP_ORIGIN ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4000,http://127.0.0.1:4000"
  ).split(",");
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.setHeader("X-Request-ID", req.requestId);
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'"],
          "style-src": ["'self'", "'unsafe-inline'"],
          "connect-src": ["'self'", ...origins],
          "img-src": ["'self'", "data:"],
          "frame-src": ["'self'", "https://www.tradingview-widget.com"],
        },
      },
    }),
  );
  registerMarketChart(app);
  app.use(
    cors({
      origin: origins,
      credentials: true,
      exposedHeaders: ["X-Request-ID"],
    }),
  );
  app.use(express.json({ limit: "5mb" }));
  app.use(cookieParser());
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin &&
      !origins.includes(req.headers.origin)
    ) {
      next(
        new DomainError("ORIGIN_REJECTED", "This origin is not allowed.", 403),
      );
      return;
    }
    next();
  });
  app.get("/api/health", (_req, res) =>
    res.json({ status: "ok", service: "folio", version: "2.0.0" }),
  );
  const auth = configureAuth(app, db);
  app.use("/api", auth);
  const read = async (req: Request): Promise<State> => {
    const current = await repo.read(req.identity.uid);
    if (current) return normalize(current);
    const state: State = {
      profile: {
        display_name: req.identity.name || "Investor",
        email: req.identity.email,
        currency: "INR",
        long_term_days: 365,
        created_at: new Date().toISOString(),
      },
      transactions: [],
      prices: {},
      revision: -1,
      demo: false,
    };
    normalize(state);
    try {
      await repo.save(req.identity.uid, state, -1);
      return { ...state, revision: 0 };
    } catch (e) {
      const recovered = await repo.read(req.identity.uid);
      if (recovered) return normalize(recovered);
      throw e;
    }
  };
  const save = async (req: Request, state: State) => {
    if (state.transactions.length > 10000)
      throw new DomainError(
        "LEDGER_LIMIT",
        "Maximum 10,000 trades per workspace.",
      );
    calculate(state);
    await repo.save(req.identity.uid, state, state.revision);
  };
  registerFeatures(app, read, save);
  app.get("/api/profile", async (req, res) => {
    const state = await read(req);
    res.json({
      ...state.profile,
      demo: state.demo,
      auth_mode: "local",
      uid: req.identity!.uid,
    });
  });
  app.put("/api/profile", async (req, res) => {
    const body = z
      .object({
        display_name: z.string().trim().min(1).max(80),
        long_term_days: z.number().int().min(1).max(3650),
      })
      .parse(req.body);
    const state = await read(req);
    if (body.long_term_days !== state.profile.long_term_days) {
      if (state.policies!.length >= 100)
        throw new DomainError("POLICY_LIMIT", "Maximum 100 policy versions.");
      state.policies!.push({
        id: randomUUID(),
        name: "Updated baseline policy",
        effective_from: "1900-01-01",
        long_term_days: body.long_term_days,
        notes:
          "Baseline updated through profile settings. Later effective versions take precedence.",
        created_at: new Date().toISOString(),
      });
    }
    state.profile = { ...state.profile, ...body };
    audit(state, "PROFILE_UPDATED", "Profile settings updated");
    await save(req, state);
    res.json(state.profile);
  });
  app.get("/api/transactions", async (req, res) => {
    const filters = z
      .object({
        symbol: z.string().max(20).optional(),
        type: z.enum(["BUY", "SELL"]).optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        sort: z.enum(["asc", "desc"]).default("desc"),
      })
      .parse(req.query);
    const state = scoped(await read(req), req.query.portfolio_id);
    let rows = state.transactions.filter(
      (t) =>
        (!filters.symbol || t.symbol.includes(filters.symbol.toUpperCase())) &&
        (!filters.type || t.type === filters.type) &&
        (!filters.from || t.trade_date >= filters.from) &&
        (!filters.to || t.trade_date <= filters.to),
    );
    rows = rows.sort(
      (a, b) =>
        (a.trade_date.localeCompare(b.trade_date) || a.sequence - b.sequence) *
        (filters.sort === "asc" ? 1 : -1),
    );
    res.json(rows);
  });
  app.get("/api/transactions/:id", async (req, res) => {
    const row = (await read(req)).transactions.find(
      (t) => t.id === req.params.id,
    );
    if (!row) throw new DomainError("NOT_FOUND", "Transaction not found.", 404);
    res.json(row);
  });
  app.post("/api/transactions", async (req, res) => {
    const body = transactionSchema.parse(req.body);
    const state = await read(req);
    const now = new Date().toISOString();
    assertAccount(state, body.portfolio_id);
    if (state.transactions.length >= 10000)
      throw new DomainError(
        "LEDGER_LIMIT",
        "This portfolio supports up to 10,000 transactions.",
      );
    const tx = {
      ...body,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
      sequence: Math.max(0, ...state.transactions.map((t) => t.sequence)) + 1,
    };
    state.transactions.push(tx);
    audit(state, "TRADE_CREATED", `${tx.type} ${tx.quantity} ${tx.symbol}`, [
      { after: tx },
    ]);
    await save(req, state);
    res.status(201).json(tx);
  });
  app.put("/api/transactions/:id", async (req, res) => {
    const body = transactionSchema.parse(req.body);
    const state = await read(req);
    const index = state.transactions.findIndex((t) => t.id === req.params.id);
    if (index < 0)
      throw new DomainError("NOT_FOUND", "Transaction not found.", 404);
    assertAccount(state, body.portfolio_id);
    const before = state.transactions[index];
    state.transactions[index] = {
      ...before,
      ...body,
      updated_at: new Date().toISOString(),
    };
    audit(state, "TRADE_UPDATED", `${body.symbol} trade edited`, [
      { before, after: state.transactions[index] },
    ]);
    await save(req, state);
    res.json(state.transactions[index]);
  });
  app.delete("/api/transactions/:id", async (req, res) => {
    const state = await read(req);
    if (!state.transactions.some((t) => t.id === req.params.id))
      throw new DomainError("NOT_FOUND", "Transaction not found.", 404);
    const before = state.transactions.find((t) => t.id === req.params.id)!;
    state.transactions = state.transactions.filter(
      (t) => t.id !== req.params.id,
    );
    audit(
      state,
      "TRADE_DELETED",
      `${before.type} ${before.quantity} ${before.symbol}`,
      [{ before }],
    );
    await save(req, state);
    res.status(204).end();
  });
  app.get("/api/portfolio/summary", async (req, res) =>
    res.json(calculate(scoped(await read(req), req.query.portfolio_id))),
  );
  app.get("/api/portfolio/holdings", async (req, res) =>
    res.json(
      calculate(scoped(await read(req), req.query.portfolio_id)).holdings,
    ),
  );
  const fy = (req: Request) =>
    z.coerce.number().int().min(1900).max(2200).parse(req.query.fy);
  app.get("/api/reports/gains", async (req, res) =>
    res.json(report(scoped(await read(req), req.query.portfolio_id), fy(req))),
  );
  app.get("/api/reports/gains/export", async (req, res) => {
    const format = z
      .enum(["csv", "pdf"])
      .default("csv")
      .parse(req.query.format);
    const r = report(scoped(await read(req), req.query.portfolio_id), fy(req));
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="folio-gains-${r.fy}-${r.fy + 1}.${format}"`,
    );
    if (format === "pdf") res.type("application/pdf").send(await reportPdf(r));
    else res.type("text/csv").send(reportCsv(r));
  });
  app.post("/api/demo/seed", async (req, res) => {
    const state = await read(req);
    if (state.transactions.length)
      throw new DomainError(
        "PORTFOLIO_NOT_EMPTY",
        "Sample data can only be loaded into an empty portfolio.",
        409,
      );
    const seeded = seedDemo(state);
    audit(
      seeded,
      "DEMO_LOADED",
      "Loaded synthetic sample trades",
      seeded.transactions.map((after) => ({ after })),
    );
    await save(req, seeded);
    res.json({ ok: true });
  });
  app.use("/api", (_req, _res, next) =>
    next(new DomainError("NOT_FOUND", "API endpoint not found.", 404)),
  );
  app.use(express.static(resolve("dist")));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
  app.use((error: any, req: Request, res: Response, _next: NextFunction) => {
    const validation = error instanceof ZodError;
    const known = error instanceof DomainError;
    const status = known
      ? error.status
      : validation || error.type === "entity.parse.failed"
        ? 400
        : 500;
    console.error(
      JSON.stringify({
        level: status >= 500 ? "error" : "warn",
        request_id: req.requestId,
        code: known
          ? error.code
          : validation
            ? "VALIDATION"
            : error.name || "INTERNAL_ERROR",
        status,
      }),
    );
    res.status(status).json({
      error: {
        code: known
          ? error.code
          : validation
            ? "VALIDATION_ERROR"
            : "REQUEST_FAILED",
        message: known
          ? error.message
          : validation
            ? error.issues[0].message
            : "Unable to complete the request. Please try again.",
        request_id: req.requestId,
      },
    });
  });
  return { app, db, repo };
}
