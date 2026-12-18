import { parse } from "csv-parse/sync";
import Decimal from "decimal.js";
import { z } from "zod";
import type { State } from "../shared/types.js";
import {
  calculate,
  DomainError,
  money,
  today,
  transactionSchema,
} from "./engine.js";
import { scoped } from "./workspace.js";

// Run the normal FIFO engine on a separate list. Never write a hypothetical trade.
export function previewSale(state: State, input: unknown) {
  const trade = transactionSchema.parse({
    ...z
      .object({
        portfolio_id: z
          .string()
          .min(1)
          .refine((id) => id !== "all", "Pick one portfolio."),
        symbol: z.string(),
        quantity: z.string(),
        price: z.string(),
        fees: z.string().default("0"),
      })
      .parse(input),
    type: "SELL",
    trade_date: today(),
  });
  const book = scoped(state, trade.portfolio_id);
  const sale = {
    ...trade,
    id: "preview",
    created_at: "",
    updated_at: "",
    sequence: Math.max(0, ...book.transactions.map((t) => t.sequence)) + 1,
  };
  const result = calculate({
    ...book,
    transactions: [...book.transactions, sale],
  });
  const lots = result.matches.filter((m) => m.sell_id === sale.id);
  const sum = (key: "proceeds" | "gain" | "cost_basis") =>
    money(lots.reduce((total, lot) => total.add(lot[key]), new Decimal(0)));
  return {
    lots,
    proceeds: sum("proceeds"),
    gain: sum("gain"),
    cost: sum("cost_basis"),
    remaining:
      result.holdings.find((h) => h.symbol === trade.symbol)?.quantity ?? 0,
  };
}

export const manualPrice = z.coerce
  .string()
  .regex(/^\d{1,9}(\.\d{1,6})?$/, "Enter a price with up to 6 decimal places.")
  .refine(
    (v) => Number(v) > 0 && Number(v) <= 999999999,
    "Enter a positive price up to 999999999.",
  );

export function setPrice(
  state: State,
  symbol: string,
  price: string,
  at: string,
) {
  const previous = state.prices[symbol];
  if (previous && previous.as_of.slice(0, 10) < at.slice(0, 10)) {
    const date = previous.as_of.slice(0, 10);
    const history = (state.historyPrices ??= []);
    if (history.length >= 20000)
      throw new DomainError("PRICE_LIMIT", "Historical price storage is full.");
    history.push({
      date,
      symbol,
      price: previous.price,
      source: previous.source,
    });
  }
  state.prices[symbol] = {
    symbol,
    price,
    source: "MANUAL",
    currency: "INR",
    as_of: at,
    fetched_at: at,
  };
}

export function previewPrices(state: State, csv: string, portfolio: string) {
  let lines: string[][];
  try {
    lines = parse(csv, {
      bom: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 120,
    });
  } catch {
    throw new DomainError(
      "PRICE_FILE",
      "Invalid CSV. Each row needs a symbol and a price.",
    );
  }
  const header = lines.shift();
  if (
    header?.length !== 2 ||
    header[0].toLowerCase() !== "symbol" ||
    header[1].toLowerCase() !== "price" ||
    !lines.length ||
    lines.length > 1000
  )
    throw new DomainError(
      "PRICE_FILE",
      "Use the header symbol,price and 1 to 1,000 rows.",
    );
  const holdings = calculate(scoped(state, portfolio)).holdings;
  const allowed = new Set(holdings.map((h) => h.symbol));
  const seen = new Set<string>();
  return lines.map(([name, value], i) => {
    const symbol = name.trim().toUpperCase();
    const price = manualPrice.safeParse(value.trim());
    if (!allowed.has(symbol) || seen.has(symbol) || !price.success) {
      const issue = !allowed.has(symbol)
        ? "use an open holding in this view"
        : seen.has(symbol)
          ? "duplicate symbol"
          : "enter a positive INR price with up to 6 decimals";
      throw new DomainError(
        "PRICE_ROW",
        "Row " + (i + 2) + " (" + symbol + "): " + issue + ".",
      );
    }
    seen.add(symbol);
    return {
      symbol,
      price: price.data,
      previous: state.prices[symbol]?.price ?? null,
    };
  });
}
