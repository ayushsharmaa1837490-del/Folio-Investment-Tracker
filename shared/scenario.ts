import Decimal from "decimal.js";
import type { Holding } from "./types";

const Money = Decimal.clone({ precision: 40 });

// A price sensitivity calculation. It never changes trades or saved prices.
export function priceScenario(
  holdings: Holding[],
  change: number,
  symbol: string | Set<string> = "all",
) {
  if (!Number.isFinite(change) || change < -100 || change > 100)
    throw new Error("Use a price change between -100% and 100%.");
  const money = (value: Decimal) => value.toDecimalPlaces(2).toNumber();
  const rows = holdings.map((holding) => {
    if (!holding.price)
      return { symbol: holding.symbol, value: null, change: null, gain: null };
    const factor = new Money(1).add(
      symbol === "all" ||
        symbol === holding.symbol ||
        (symbol instanceof Set && symbol.has(holding.symbol))
        ? new Money(change).div(100)
        : 0,
    );
    const value = money(
      new Money(holding.quantity).mul(holding.price.price).mul(factor),
    );
    return {
      symbol: holding.symbol,
      value,
      change: money(new Money(value).sub(holding.market_value!)),
      gain: money(new Money(value).sub(holding.cost_basis)),
    };
  });
  const complete = rows.every((row) => row.value !== null);
  const sum = (key: "value" | "change" | "gain") =>
    complete
      ? money(rows.reduce((total, row) => total.add(row[key]!), new Money(0)))
      : null;
  return {
    rows,
    value: sum("value"),
    change: sum("change"),
    gain: sum("gain"),
  };
}
