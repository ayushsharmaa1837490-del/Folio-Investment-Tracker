import type { Express } from "express";
import { z } from "zod";
import type { State } from "../shared/types";
import {
  calculate,
  report,
  reportCsv,
  transactionSchema,
} from "../server/engine";
import { seedDemo } from "../server/demo";
import { registerFeatures } from "../server/features";
import { assertAccount, audit, normalize, scoped } from "../server/workspace";

type Identity = {
  uid: string;
  displayName: string | null;
  email: string | null;
};
type Store = Pick<Storage, "getItem" | "setItem">;
type Handler = (req: any, res: any) => unknown;
const config = {
  mode: "demo",
  provider: "manual",
  provider_configured: false,
  allowed: false,
};
const initialState = (identity?: Identity): State =>
  normalize({
    profile: {
      display_name: identity?.displayName || "Demo Investor",
      email: identity?.email || "No account required",
      currency: "INR",
      long_term_days: 365,
      created_at: new Date().toISOString(),
    },
    transactions: [],
    prices: {},
    revision: 0,
    demo: false,
  });

// Same screen contracts and accounting helpers, with browser storage instead of a server.
export function createDemoApi(
  storage: Store,
  identity?: Identity,
  examples = false,
) {
  const key = identity
    ? `folio-browser-demo-v1:user:${identity.uid}`
    : "folio-browser-demo-v1";
  const read = async (): Promise<State> => {
    const raw = storage.getItem(key);
    if (raw) {
      try {
        const state = JSON.parse(raw) as State;
        if (
          !state.profile ||
          !Array.isArray(state.transactions) ||
          !Number.isInteger(state.revision)
        )
          throw Error();
        return normalize(state);
      } catch {
        throw new Error(
          "Saved demo data could not be read. Export or recover your browser data before resetting it.",
        );
      }
    }
    const state = identity
      ? initialState(identity)
      : normalize(seedDemo(initialState()));
    if (!identity && examples) seedExamples(state);
    storage.setItem(key, JSON.stringify(state));
    return state;
  };
  const save = async (_req: unknown, state: State) => {
    if (state.transactions.length > 10000)
      throw new Error("Maximum 10,000 trades per workspace.");
    calculate(state); // Reject oversells before touching persisted data.
    const current = storage.getItem(key);
    if (current && JSON.parse(current).revision !== state.revision)
      throw new Error("Data changed in another tab. Reload and try again.");
    const json = JSON.stringify({ ...state, revision: state.revision + 1 });
    if (json.length * 2 > 4 * 1024 * 1024)
      throw new Error(
        "Browser workspace is full. Export a JSON backup before reducing records.",
      );
    try {
      storage.setItem(key, json);
    } catch {
      throw new Error(
        "Browser storage is unavailable or full. Nothing was saved. Export a backup from Settings.",
      );
    }
  };
  const routes: { method: string; path: string; handler: Handler }[] = [];
  const route = (method: string, path: string, handler: Handler) =>
    routes.push({ method, path: `/api${path}`, handler });
  // Reuse the existing CSV, backup, audit, policy, portfolio and sector handlers.
  const registrar = Object.fromEntries(
    ["get", "post", "put"].map((method) => [
      method,
      (path: string, handler: Handler) =>
        routes.push({ method: method.toUpperCase(), path, handler }),
    ]),
  );
  registerFeatures(registrar as unknown as Express, read, save);
  route("GET", "/auth/config", (_req, res) => res.json(config));
  route("GET", "/market/config", (_req, res) => res.json(config));
  route("GET", "/profile", async (_req, res) => {
    const s = await read();
    res.json({
      ...s.profile,
      email: identity?.email || s.profile.email,
      auth_mode: identity ? "firebase" : "demo",
      uid: identity?.uid || "guest",
      demo: s.demo,
    });
  });
  route("PUT", "/profile", async (req, res) => {
    const s = await read();
    s.profile.display_name = z
      .string()
      .trim()
      .min(1)
      .max(80)
      .parse(req.body.display_name);
    audit(s, "PROFILE_UPDATED", "Display name updated");
    await save(req, s);
    res.json(s.profile);
  });
  route("GET", "/transactions", async (req, res) => {
    const s = scoped(await read(), req.query.portfolio_id);
    res.json(
      s.transactions
        .slice()
        .sort(
          (a, b) =>
            b.trade_date.localeCompare(a.trade_date) || b.sequence - a.sequence,
        ),
    );
  });
  for (const method of ["POST", "PUT", "DELETE"]) {
    route(
      method,
      method === "POST" ? "/transactions" : "/transactions/:id",
      async (req, res) => {
        const s = await read();
        const before = s.transactions.find((t) => t.id === req.params.id);
        if (method !== "POST" && !before)
          throw new Error("Transaction not found.");
        if (method === "DELETE") {
          s.transactions = s.transactions.filter((t) => t.id !== before!.id);
          audit(s, "TRADE_DELETED", `${before!.symbol} trade deleted`, [
            { before },
          ]);
          await save(req, s);
          res.status(204).end();
          return;
        }
        const body = transactionSchema.parse(req.body);
        assertAccount(s, body.portfolio_id);
        const now = new Date().toISOString();
        const after = {
          ...body,
          id: before?.id || crypto.randomUUID(),
          created_at: before?.created_at || now,
          updated_at: now,
          sequence:
            before?.sequence ||
            Math.max(0, ...s.transactions.map((t) => t.sequence)) + 1,
        };
        s.transactions = s.transactions.filter((t) => t.id !== after.id);
        s.transactions.push(after);
        audit(
          s,
          before ? "TRADE_UPDATED" : "TRADE_CREATED",
          `${after.type} ${after.quantity} ${after.symbol}`,
          [{ before, after }],
        );
        await save(req, s);
        res.status(before ? 200 : 201).json(after);
      },
    );
  }
  route("GET", "/portfolio/summary", async (req, res) =>
    res.json(calculate(scoped(await read(), req.query.portfolio_id))),
  );
  for (const path of ["/reports/gains", "/reports/gains/export"])
    route("GET", path, async (req, res) => {
      const fy = z.coerce
        .number()
        .int()
        .min(1900)
        .max(2200)
        .parse(req.query.fy);
      const result = report(scoped(await read(), req.query.portfolio_id), fy);
      if (path.endsWith("export")) {
        if (req.query.format !== "csv")
          throw new Error("Use Print / Save PDF in the browser demo.");
        res.type("text/csv").send(reportCsv(result));
      } else res.json(result);
    });
  route("POST", "/demo/seed", async (req, res) => {
    const s = await read();
    if (s.transactions.length)
      throw new Error("Load samples only into an empty workspace.");
    await save(req, seedDemo(s));
    res.json({ ok: true });
  });
  route("POST", "/demo/reset", async (req, res) => {
    const prior = await read();
    const next = req.body.sample
      ? seedDemo(initialState(identity))
      : initialState(identity);
    next.revision = prior.revision;
    await save(req, next);
    res.json({ ok: true });
  });
  const execute = async (
    path: string,
    options: RequestInit,
  ): Promise<Response> => {
    const url = new URL(`/api${path}`, "https://folio.invalid");
    const method = options.method || "GET";
    const parts = url.pathname.split("/");
    const found = routes.find(
      (r) =>
        r.method === method &&
        r.path.split("/").length === parts.length &&
        r.path
          .split("/")
          .every((part, i) => part.startsWith(":") || part === parts[i]),
    );
    if (!found)
      throw new Error(
        "This action requires the optional server edition. The free demo uses manual prices and browser storage.",
      );
    const params = Object.fromEntries(
      found.path
        .split("/")
        .flatMap((p, i) =>
          p.startsWith(":") ? [[p.slice(1), decodeURIComponent(parts[i])]] : [],
        ),
    );
    let response: Response | undefined,
      status = 200;
    const headers = new Headers();
    const res = {
      status(code: number) {
        status = code;
        return res;
      },
      attachment(name: string) {
        headers.set("Content-Disposition", `attachment; filename="${name}"`);
        return res;
      },
      type(value: string) {
        headers.set("Content-Type", value);
        return res;
      },
      json(value: unknown) {
        response = Response.json(value, { status, headers });
      },
      send(value: string) {
        response = new Response(value, { status, headers });
      },
      end() {
        response = new Response(null, { status, headers });
      },
    };
    try {
      await found.handler(
        {
          body: options.body ? JSON.parse(String(options.body)) : {},
          query: Object.fromEntries(url.searchParams),
          params,
        },
        res,
      );
      if (!response) throw new Error("Demo operation did not return a result.");
      return response;
    } catch (error) {
      if (error instanceof z.ZodError) throw new Error(error.issues[0].message);
      throw error;
    }
  };
  let queue = Promise.resolve();
  return (path: string, options: RequestInit = {}) => {
    const run = async () =>
      typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks.request(key, () => execute(path, options))
        : execute(path, options);
    const result = queue.then(run);
    queue = result.then(
      () => {},
      () => {},
    );
    return result;
  };
}

function seedExamples(state: State) {
  state.records = [
    {
      id: crypto.randomUUID(),
      kind: "dividend",
      portfolio_id: "main",
      symbol: "TCS.BSE",
      date: new Date().toISOString().slice(0, 10),
      amount: "420",
    },
    {
      id: crypto.randomUUID(),
      kind: "goal",
      name: "Education",
      amount: "200000",
      saved: "75000",
    },
    {
      id: crypto.randomUUID(),
      kind: "asset",
      name: "Savings account",
      amount: "50000",
    },
    {
      id: crypto.randomUUID(),
      kind: "debt",
      name: "Education loan",
      amount: "18000",
    },
  ];
}
// A judge gets a new, isolated ledger on every page load, even when a user is signed in.
export function createJudgeApi() {
  let snapshot: string | null = null;
  return createDemoApi(
    {
      getItem: () => snapshot,
      setItem: (_, value) => {
        snapshot = value;
      },
    },
    undefined,
    true,
  );
}
export const judgeRequest = createJudgeApi();
let instance: ReturnType<typeof createDemoApi>;
let owner: string | undefined;
export async function demoRequest(path: string, options: RequestInit = {}) {
  const { firebaseAuth } = await import("./firebase-auth");
  const auth = await firebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to open your portfolio.");
  if (!instance || owner !== user.uid) {
    instance = createDemoApi(localStorage, user);
    owner = user.uid;
  }
  const result = await instance(path, options);
  if (auth.currentUser?.uid !== user.uid)
    throw new Error("Your sign-in changed. Reopen your portfolio.");
  return result;
}
