import type { Holding } from "./types";
import { dataQuality } from "./insights";

// Monthly deposits at the end of each month. Keep cents until display.
export function projectSip(monthly: number, rate: number, years: number) {
  if (
    ![monthly, rate, years].every(Number.isFinite) ||
    monthly < 1 ||
    monthly > 1e8 ||
    rate < -50 ||
    rate > 50 ||
    !Number.isInteger(years) ||
    years < 1 ||
    years > 50
  )
    throw new Error(
      "Use ₹1 to ₹10 crore monthly, −50% to 50% per year and 1–50 whole years.",
    );
  const months = 12 * years;
  const invested = monthly * months;
  let value = 0;
  for (let i = 0; i < months; i++) value = value * (1 + rate / 1200) + monthly;
  value = Math.round(value * 100) / 100;
  return {
    invested,
    value,
    growth: Math.round((value - invested) * 100) / 100,
  };
}

// A transparent classroom rubric. Use invested cost so missing prices cannot inflate the score.
export function health(
  holdings: Holding[],
  sectors: Record<string, string>,
  now = Date.now(),
) {
  const total = holdings.reduce((s, h) => s + h.cost_basis, 0);
  if (!total) return null;
  const rows = dataQuality(holdings, sectors, now);
  const groups = new Map<string, number>();
  let complete = 0,
    known = 0;
  for (const row of rows) {
    if (!row.review && !row.missing) complete++;
    if (row.sector) continue;
    complete++;
    const { symbol, cost_basis } = row.holding;
    const sector = sectors[symbol].trim().toLowerCase();
    groups.set(sector, (groups.get(sector) || 0) + cost_basis);
    known += cost_basis;
  }
  const largest = holdings.reduce((a, b) =>
    a.cost_basis >= b.cost_basis ? a : b,
  );
  const share = largest.cost_basis / total;
  const spread = Math.round(40 * (1 - share));
  const balance = Math.round(
    (30 * (known - Math.max(0, ...groups.values()))) / total,
  );
  const quality = Math.round((30 * complete) / (2 * rows.length));
  return {
    score: spread + balance + quality,
    spread,
    balance,
    quality,
    largest: largest.symbol,
    share: share * 100,
    sectors: groups.size,
    review: rows.filter((r) => r.missing || r.review || r.sector).length,
  };
}
