import Decimal from "decimal.js";
import { z } from "zod";
import type {
  GainsReport,
  Holding,
  Match,
  Portfolio,
  State,
  Transaction,
} from "../shared/types.js";
import { normalize, policyAt } from "./workspace.js";
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export const money = (v: Decimal.Value) =>
  new Decimal(v).toDecimalPlaces(2).toNumber();
export const today = () => new Date().toISOString().slice(0, 10);
export const fiscalYear = (date = today()) =>
  Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
export const disclaimer =
  "Informational accounting estimate. Verify transactions and tax treatment before filing. No tax payable or investment recommendation is calculated.";
const amount = (positive: boolean) =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .refine(
      (v) =>
        /^\d{1,9}(\.\d{1,6})?$/.test(v) &&
        new Decimal(v).gte(positive ? "0.000001" : 0),
      "Enter a valid amount with at most 6 decimal places and 9 whole digits.",
    );
export const transactionSchema = z
  .object({
    portfolio_id: z.string().min(1).max(80).default("main"),
    symbol: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z][A-Z0-9.&-]{0,19}$/,
        "Use a valid stock symbol (for example TCS.BSE).",
      ),
    type: z.enum(["BUY", "SELL"]),
    quantity: amount(true),
    price: amount(true),
    fees: amount(false).default("0"),
    trade_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (v) =>
          !isNaN(Date.parse(v)) &&
          new Date(v).toISOString().slice(0, 10) === v &&
          v >= "1900-01-01" &&
          v <= today(),
        "Use a real trade date, today or earlier.",
      ),
    notes: z.string().trim().max(500).default(""),
  })
  .refine(
    (v) =>
      v.type !== "SELL" ||
      new Decimal(v.fees).lte(new Decimal(v.price).mul(v.quantity)),
    "Sell fees cannot exceed gross proceeds.",
  );
export class DomainError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
type Lot = { tx: Transaction; remaining: Decimal; cost: Decimal };
export function calculate(state: State, now = new Date()): Portfolio {
  normalize(state);
  const lots = new Map<string, Lot[]>();
  const heads = new Map<string, number>();
  const matches: Match[] = [];
  const txs = [...state.transactions].sort(
    (a, b) =>
      a.trade_date.localeCompare(b.trade_date) ||
      a.sequence - b.sequence ||
      a.id.localeCompare(b.id),
  );
  let realized = new Decimal(0),
    openCost = new Decimal(0);
  const history: Portfolio["history"] = [];
  const rawGains: { sold: string; gain: Decimal }[] = [];
  for (const tx of txs) {
    const q = new Decimal(tx.quantity),
      fee = new Decimal(tx.fees),
      price = new Decimal(tx.price);
    const key = `${tx.portfolio_id || "main"}:${tx.symbol}`;
    if (!lots.has(key)) lots.set(key, []);
    const queue = lots.get(key)!;
    if (tx.type === "BUY") {
      const cost = q.mul(price).add(fee);
      queue.push({ tx, remaining: q, cost });
      openCost = openCost.add(cost);
    } else {
      const policy = policyAt(state, tx.trade_date);
      let needed = q,
        remainingFee = fee;
      let index = heads.get(key) || 0;
      while (needed.gt(0)) {
        const lot = queue[index];
        if (!lot)
          throw new DomainError(
            "INSUFFICIENT_HOLDING",
            `Cannot sell ${tx.quantity} ${tx.symbol} on ${tx.trade_date}: insufficient shares at that point in the ledger. Earlier trades on the same date are processed first.`,
          );
        if (lot.remaining.eq(0)) {
          index++;
          continue;
        }
        const taken = Decimal.min(needed, lot.remaining);
        const cost = taken.eq(lot.remaining)
          ? lot.cost
          : lot.cost.mul(taken).div(lot.remaining);
        const sellFee = taken.eq(needed) ? remainingFee : fee.mul(taken).div(q);
        const proceeds = taken.mul(price).sub(sellFee);
        // Reports and dashboard sum the same rounded lot amounts, so the visible
        // proceeds - basis = gain identity always reconciles to the paise.
        const gain = new Decimal(money(proceeds)).sub(money(cost));
        const days = Math.round(
          (Date.parse(tx.trade_date) - Date.parse(lot.tx.trade_date)) /
            86400000,
        );
        matches.push({
          id: `${tx.id}:${lot.tx.id}`,
          portfolio_id: tx.portfolio_id || "main",
          policy_id: policy.id,
          policy_days: policy.long_term_days,
          symbol: tx.symbol,
          buy_id: lot.tx.id,
          sell_id: tx.id,
          acquired: lot.tx.trade_date,
          sold: tx.trade_date,
          quantity: taken.toString(),
          buy_price: lot.tx.price,
          sell_price: tx.price,
          buy_fees: money(cost.sub(taken.mul(lot.tx.price))),
          sell_fees: money(sellFee),
          cost_basis: money(cost),
          proceeds: money(proceeds),
          gain: money(gain),
          holding_days: days,
          term: days > policy.long_term_days ? "LTCG" : "STCG",
        });
        rawGains.push({ sold: tx.trade_date, gain });
        realized = realized.add(gain);
        openCost = openCost.sub(cost);
        needed = needed.sub(taken);
        lot.remaining = lot.remaining.sub(taken);
        lot.cost = lot.cost.sub(cost);
        remainingFee = remainingFee.sub(sellFee);
      }
      heads.set(key, index);
    }
    const point = {
      date: tx.trade_date,
      cost_basis: money(openCost),
      realized: money(realized),
    };
    if (history.at(-1)?.date === point.date)
      history[history.length - 1] = point;
    else history.push(point);
  }
  const holdings: Holding[] = [];
  // Match within each account first; only then combine open lots for valuation.
  const bySymbol = new Map<string, Lot[]>();
  for (const queue of lots.values()) {
    const symbol = queue[0].tx.symbol;
    bySymbol.set(symbol, [...(bySymbol.get(symbol) || []), ...queue]);
  }
  for (const [symbol, queue] of bySymbol) {
    const open = queue.filter((l) => l.remaining.gt(0));
    if (!open.length) continue;
    const quantity = open.reduce((s, l) => s.add(l.remaining), new Decimal(0));
    const cost = open.reduce((s, l) => s.add(l.cost), new Decimal(0));
    const price = state.prices[symbol] || null;
    const mv = price ? quantity.mul(price.price) : null;
    const gain = mv?.sub(cost) ?? null;
    const status = !price
      ? "UNAVAILABLE"
      : price.error
        ? "STALE"
        : price.source === "MANUAL"
          ? "MANUAL"
          : price.source === "DEMO"
            ? "DEMO"
            : now.getTime() - Date.parse(price.as_of) > 86400000
              ? "STALE"
              : "DELAYED";
    holdings.push({
      symbol,
      quantity: quantity.toNumber(),
      cost_basis: money(cost),
      average_cost: cost.div(quantity).toNumber(),
      market_value: mv ? money(mv) : null,
      unrealized: gain ? money(gain) : null,
      return_pct: gain ? gain.div(cost).mul(100).toNumber() : null,
      price,
      status,
      lots: open.map((l) => ({
        buy_id: l.tx.id,
        acquired: l.tx.trade_date,
        quantity: l.remaining.toNumber(),
        cost_basis: money(l.cost),
      })),
    });
  }
  holdings.sort((a, b) => b.cost_basis - a.cost_basis);
  const complete = holdings.every((h) => h.price);
  const priced = holdings.reduce(
    (s, h) => s.add(h.market_value ?? 0),
    new Decimal(0),
  );
  const fy = fiscalYear(now.toISOString());
  return {
    holdings,
    matches,
    cost_basis: money(openCost),
    market_value: complete ? money(priced) : null,
    priced_market_value: money(priced),
    unrealized: complete ? money(priced.sub(openCost)) : null,
    realized: money(realized),
    realized_fy: money(
      rawGains
        .filter((g) => fiscalYear(g.sold) === fy)
        .reduce((s, g) => s.add(g.gain), new Decimal(0)),
    ),
    fy,
    complete_valuation: complete,
    as_of: now.toISOString(),
    history,
  };
}
export function report(state: State, fy: number): GainsReport {
  const p = calculate(state);
  const matches = p.matches.filter((m) => fiscalYear(m.sold) === fy);
  const sum = (field: "gain" | "proceeds" | "cost_basis", term?: string) =>
    money(
      matches
        .filter((m) => !term || m.term === term)
        .reduce((s, m) => s.add(m[field]), new Decimal(0)),
    );
  return {
    fy,
    start: `${fy}-04-01`,
    end: `${fy + 1}-03-31`,
    as_of: p.as_of,
    long_term_days: state.profile.long_term_days,
    policies: state.policies!,
    accounts: state.accounts!,
    matches,
    short_term: sum("gain", "STCG"),
    long_term: sum("gain", "LTCG"),
    total: sum("gain"),
    proceeds: sum("proceeds"),
    cost_basis: sum("cost_basis"),
    disclaimer,
  };
}
export function csvCell(value: unknown) {
  let s = String(value ?? "");
  if (/^[=+@\t\r]/.test(s) || /^-\D/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}
export function reportCsv(r: GainsReport) {
  const rows: unknown[][] = [
    ["Folio · FIFO gain/loss report"],
    ["Financial year", `${r.fy}-${r.fy + 1}`],
    ["Currency", "INR"],
    ["As of", r.as_of],
    [
      "LTCG policy",
      "Version selected by sale date; holding days must exceed the threshold.",
    ],
    ...r.policies.map((p) => [
      "Policy",
      p.id,
      p.name,
      p.effective_from,
      p.long_term_days,
      p.notes,
    ]),
    ["Notice", r.disclaimer],
    [],
    [
      "Symbol",
      "Acquired",
      "Sold",
      "Quantity",
      "Buy price",
      "Sell price",
      "Buy fees",
      "Sell fees",
      "Cost basis",
      "Net proceeds",
      "Gain / loss",
      "Holding days",
      "Term",
      "Buy lot ID",
      "Sale ID",
      "Portfolio",
      "Policy ID",
      "Threshold days",
    ],
    ...r.matches.map((m) => [
      m.symbol,
      m.acquired,
      m.sold,
      m.quantity,
      m.buy_price,
      m.sell_price,
      m.buy_fees,
      m.sell_fees,
      m.cost_basis,
      m.proceeds,
      m.gain,
      m.holding_days,
      m.term,
      m.buy_id,
      m.sell_id,
      r.accounts.find((a) => a.id === m.portfolio_id)?.name,
      m.policy_id,
      m.policy_days,
    ]),
    [],
    ["STCG", r.short_term],
    ["LTCG", r.long_term],
    ["Total realized", r.total],
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
