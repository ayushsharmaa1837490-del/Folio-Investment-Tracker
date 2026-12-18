import Decimal from "decimal.js";
import type { MoneyRecord, Portfolio, Workspace } from "./types";
import { priceScenario } from "./scenario";

export function sum(values: (number | string)[]) {
  return values
    .reduce<Decimal>((n, v) => n.add(v), new Decimal(0))
    .toDecimalPlaces(2)
    .toNumber();
}
export function balances(
  records: MoneyRecord[],
  value: number | null,
  scope = "all",
) {
  const dividends = records.filter(
    (r) =>
      r.kind === "dividend" && (scope === "all" || r.portfolio_id === scope),
  );
  const total = (kind: string) =>
    sum(records.filter((r) => r.kind === kind).map((r) => r.amount));
  const assets = total("asset"),
    debts = total("debt");
  return {
    assets,
    debts,
    income: sum(dividends.map((r) => r.amount)),
    worth:
      value == null || scope !== "all" ? null : sum([value, assets, -debts]),
  };
}
export function dailyGains(p: Portfolio) {
  const days = new Map<string, number>();
  for (const match of p.matches)
    days.set(match.sold, sum([days.get(match.sold) ?? 0, match.gain]));
  return days;
}
export function ranking(p: Portfolio) {
  return p.holdings
    .filter((h) => h.unrealized != null)
    .sort((a, b) => b.unrealized! - a.unrealized!);
}
const inr = (amount: number | null) =>
  amount == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
      }).format(amount);
export function ask(
  question: string,
  p: Portfolio,
  w: Workspace,
  scope: string,
  hindi = false,
) {
  const q = question.trim().toLowerCase();
  const hi = hindi || /[\u0900-\u097f]/.test(q);
  const t = (en: string, other: string) => (hi ? other : en);
  const missing = t(
    "A total needs a saved price for every holding.",
    "कुल राशि के लिए हर शेयर की कीमत दर्ज करें।",
  );
  const words = q.toUpperCase().split(/[\s,?!।]+/);
  const stock = p.holdings.find(
    (h) =>
      words.includes(h.symbol) ||
      words.includes(h.symbol.replace(/\.BSE$/, "")),
  );
  const change = q.match(/([+-]?\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत)/);
  if (change) {
    const pct = Number(change[1]);
    if (!Number.isFinite(pct) || Math.abs(pct) > 100)
      return t(
        "Try a change between −100% and +100%.",
        "−100% से +100% के बीच बदलाव चुनें।",
      );
    const move =
      /fall|crash|drops?|down|decline|decrease|गिर|घट|कम|gir|kam/.test(q)
        ? -Math.abs(pct)
        : pct;
    const test = priceScenario(p.holdings, move, stock?.symbol);
    return test.value == null
      ? missing
      : (stock ? stock.symbol + " · " : "") +
          t(
            "At " +
              move +
              "%, the simulated portfolio value is " +
              inr(test.value) +
              " (change " +
              inr(test.change) +
              ").",
            move +
              "% बदलाव पर अनुमानित पोर्टफोलियो मूल्य " +
              inr(test.value) +
              " है। अंतर " +
              inr(test.change) +
              "।",
          );
  }
  const totals = balances(w.records || [], p.market_value, scope);
  if (/dividend|लाभांश/.test(q)) {
    const income = stock
      ? balances(
          (w.records || []).filter(
            (r) => r.kind === "dividend" && r.symbol === stock.symbol,
          ),
          null,
          scope,
        ).income
      : totals.income;
    return (
      (stock ? stock.symbol + " · " : "") +
      t("Recorded dividends · ", "दर्ज लाभांश · ") +
      inr(income)
    );
  }
  if (stock) {
    if (/\breali[sz]ed\b|बेच|बिक्री|fifo/.test(q)) {
      const sales = p.matches.filter(
        (m) =>
          m.symbol === stock.symbol &&
          m.sold >= p.fy + "-04-01" &&
          m.sold < p.fy + 1 + "-04-01",
      );
      return (
        stock.symbol +
        t(" · Realized this FY ", " · इस वित्त वर्ष की बिक्री का लाभ/हानि ") +
        inr(sum(sales.map((m) => m.gain)))
      );
    }
    return (
      stock.symbol +
      " · " +
      stock.quantity +
      t(" shares · saved value ", " शेयर · दर्ज मूल्य ") +
      (stock.market_value == null
        ? t("unavailable", "अनुपलब्ध")
        : inr(stock.market_value) +
          t(" · open P/L ", " · लाभ/हानि ") +
          inr(stock.unrealized))
    );
  }
  if (/net worth|networth|संपत्ति/.test(q))
    return scope !== "all"
      ? t("Select All portfolios first.", "सभी पोर्टफोलियो चुनें।")
      : totals.worth == null
        ? missing
        : t("Net worth · ", "शुद्ध संपत्ति · ") + inr(totals.worth);
  if (/goal|target|लक्ष्य/.test(q)) {
    if (scope !== "all")
      return t("Select All portfolios first.", "सभी पोर्टफोलियो चुनें।");
    const goal = w.goal;
    const goals = (w.records || []).flatMap((r) =>
      r.kind === "goal"
        ? [
            r.name +
              t(" · remaining ", " · बाकी ") +
              inr(Math.max(0, sum([r.amount, -Number(r.saved)]))),
          ]
        : [],
    );
    if (goal)
      goals.unshift(
        p.market_value == null
          ? missing
          : goal.name +
              t(" · remaining ", " · बाकी ") +
              inr(Math.max(0, sum([goal.target, -p.market_value]))),
      );
    return (
      goals.slice(0, 5).join(" | ") ||
      t(
        "Set a goal on Overview or Finances.",
        "डैशबोर्ड या मेरे वित्त में लक्ष्य जोड़ें।",
      )
    );
  }
  const best = /best|top|most|highest|profitabl|winner|सबसे|sabse/.test(q);
  const worst = /worst|lowest|loser|सबसे.*(नुकसान|घाटा)|sabse.*loss/.test(q);
  if (best || worst) {
    if (!p.complete_valuation) return missing;
    const sorted = ranking(p);
    const h = worst ? sorted.at(-1) : sorted[0];
    return !h
      ? t("No open holdings.", "कोई खुली होल्डिंग नहीं।")
      : h.symbol +
          t(" · unrealized P/L ", " · कागज़ी लाभ/हानि ") +
          inr(h.unrealized);
  }
  if (/\breali[sz]ed\b|बेच|बिक्री|fifo/.test(q))
    return (
      t(
        "Realized this financial year · ",
        "इस वित्त वर्ष में बिक्री का लाभ/हानि · ",
      ) + inr(p.realized_fy)
    );
  if (/profit|gain|loss|munafa|nuksan|लाभ|मुनाफ|हानि|घाटा/.test(q))
    return p.unrealized == null
      ? missing
      : t("Saved value minus remaining cost · ", "दर्ज मूल्य घटा शेष लागत · ") +
          inr(p.unrealized);
  if (/invested|cost|लागत|निवेश/.test(q))
    return (
      t("Open purchase cost · ", "खुली खरीद की लागत · ") + inr(p.cost_basis)
    );
  if (/summary|portfolio|value|total|कुल|पोर्टफोलियो|सारांश/.test(q))
    return p.market_value == null
      ? missing
      : t("Portfolio value · ", "पोर्टफोलियो मूल्य · ") +
          inr(p.market_value) +
          t(" · Open P/L ", " · कागज़ी लाभ/हानि ") +
          inr(p.unrealized);
  return t(
    "Try portfolio value, best stock, realized profit, dividends, goal or a 20% fall.",
    "कुल मूल्य, सबसे अधिक लाभ, बिक्री, लाभांश, लक्ष्य या 20% गिरावट पूछें।",
  );
}
