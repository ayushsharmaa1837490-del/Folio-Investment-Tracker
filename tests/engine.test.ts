import { describe, expect, it } from "vitest";
import {
  calculate,
  report,
  reportCsv,
  transactionSchema,
} from "../server/engine.js";
import type { State, Transaction } from "../shared/types.js";
const tx = (
  id: string,
  type: "BUY" | "SELL",
  quantity: string,
  price: string,
  trade_date: string,
  fees = "0",
  sequence = Number(id),
): Transaction => ({
  id,
  type,
  quantity,
  price,
  trade_date,
  fees,
  symbol: "TEST.BSE",
  notes: "",
  sequence,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});
const state = (transactions: Transaction[]): State => ({
  transactions,
  prices: {},
  revision: 0,
  demo: false,
  profile: {
    display_name: "Test",
    email: "test@example.com",
    currency: "INR",
    long_term_days: 365,
    created_at: "",
  },
});
describe("FIFO accounting", () => {
  it("matches the SRS multi-lot fixture exactly", () => {
    const p = calculate(
      state([
        tx("1", "BUY", "10", "100", "2024-01-01"),
        tx("2", "BUY", "5", "120", "2025-01-01"),
        tx("3", "SELL", "12", "150", "2025-04-01"),
      ]),
    );
    expect(
      p.matches.map((m) => [m.quantity, m.cost_basis, m.proceeds, m.gain]),
    ).toEqual([
      ["10", 1000, 1500, 500],
      ["2", 240, 300, 60],
    ]);
    expect(p.realized).toBe(560);
    expect(p.cost_basis).toBe(360);
    expect(p.holdings[0].quantity).toBe(3);
    expect(p.matches.map((m) => m.term)).toEqual(["LTCG", "STCG"]);
  });
  it("allocates fees proportionally across partial lots", () => {
    const p = calculate(
      state([
        tx("1", "BUY", "10", "100", "2024-01-01", "10"),
        tx("2", "BUY", "5", "120", "2024-02-01", "5"),
        tx("3", "SELL", "12", "150", "2025-04-01", "12"),
      ]),
    );
    expect(p.matches[0]).toMatchObject({
      buy_fees: 10,
      sell_fees: 10,
      cost_basis: 1010,
      proceeds: 1490,
      gain: 480,
    });
    expect(p.matches[1]).toMatchObject({
      buy_fees: 2,
      sell_fees: 2,
      cost_basis: 242,
      proceeds: 298,
      gain: 56,
    });
    expect(p.cost_basis).toBe(363);
    expect(p.realized).toBe(536);
  });
  it("reconciles rounded lot formulas, report totals and dashboard totals", () => {
    const s = state([
      tx("1", "BUY", "60", "1240", "2024-01-10", "80"),
      tx("2", "BUY", "30", "1320", "2024-07-22", "40"),
      tx("3", "SELL", "70", "1460", "2025-04-06", "120"),
    ]);
    const p = calculate(s);
    const r = report(s, 2025);
    for (const m of p.matches)
      expect(Number((m.proceeds - m.cost_basis).toFixed(2))).toBe(m.gain);
    expect(p.realized).toBe(14386.67);
    expect(r.total).toBe(p.realized);
    expect(Number((r.proceeds - r.cost_basis).toFixed(2))).toBe(r.total);
  });
  it("has no fractional-share residual when a lot is fully sold", () => {
    const p = calculate(
      state([
        tx("1", "BUY", ".3".replace(".", "0."), "0.1", "2024-01-01", "0.01"),
        tx("2", "SELL", "0.1", "0.3", "2024-02-01"),
        tx("3", "SELL", "0.2", "0.3", "2024-03-01"),
      ]),
    );
    expect(p.holdings).toHaveLength(0);
    expect(p.cost_basis).toBe(0);
    expect(p.realized).toBe(0.05);
  });
  it("rejects selling before acquisition even when total buys are sufficient", () => {
    expect(() =>
      calculate(
        state([
          tx("1", "BUY", "10", "100", "2025-04-02"),
          tx("2", "SELL", "2", "100", "2025-04-01"),
        ]),
      ),
    ).toThrow("insufficient shares");
  });
  it("preserves entry order on the same day", () => {
    expect(() =>
      calculate(
        state([
          tx("2", "BUY", "10", "100", "2025-04-01"),
          tx("1", "SELL", "2", "100", "2025-04-01"),
        ]),
      ),
    ).toThrow("insufficient shares");
  });
  it("classifies the exact threshold as short term and the next day as long term", () => {
    const p = calculate(
      state([
        tx("1", "BUY", "2", "100", "2023-01-01"),
        tx("2", "SELL", "1", "110", "2024-01-01"),
        tx("3", "SELL", "1", "110", "2024-01-02"),
      ]),
    );
    expect(p.matches.map((m) => [m.holding_days, m.term])).toEqual([
      [365, "STCG"],
      [366, "LTCG"],
    ]);
  });
  it("reports only sales within April through March inclusive", () => {
    const s = state([
      tx("1", "BUY", "5", "100", "2023-01-01"),
      tx("2", "SELL", "1", "110", "2024-03-31"),
      tx("3", "SELL", "1", "120", "2024-04-01"),
      tx("4", "SELL", "1", "130", "2025-03-31"),
      tx("5", "SELL", "1", "140", "2025-04-01"),
    ]);
    expect(report(s, 2024).matches.map((m) => m.sell_id)).toEqual(["3", "4"]);
    expect(report(s, 2024).total).toBe(50);
  });
  it("does not fabricate a market value for unpriced holdings", () => {
    const p = calculate(state([tx("1", "BUY", "2", "100", "2024-01-01")]));
    expect(p.market_value).toBeNull();
    expect(p.unrealized).toBeNull();
    expect(p.holdings[0].status).toBe("UNAVAILABLE");
  });
  it("computes manual valuation and preserves source and stale status", () => {
    const s = state([tx("1", "BUY", "2", "100", "2024-01-01")]);
    s.prices["TEST.BSE"] = {
      symbol: "TEST.BSE",
      price: "90",
      currency: "INR",
      source: "MANUAL",
      as_of: "2025-01-01T00:00:00Z",
      fetched_at: "2025-01-01T00:00:00Z",
    };
    expect(calculate(s).unrealized).toBe(-20);
    expect(calculate(s).holdings[0].status).toBe("MANUAL");
    s.prices["TEST.BSE"].error = "Provider unavailable";
    expect(calculate(s).holdings[0].status).toBe("STALE");
  });
  it("recomputes gain when an earlier acquisition is corrected", () => {
    const s = state([
      tx("1", "BUY", "10", "100", "2024-01-01"),
      tx("2", "SELL", "5", "120", "2024-06-01"),
    ]);
    expect(calculate(s).realized).toBe(100);
    s.transactions[0].price = "110";
    expect(calculate(s).realized).toBe(50);
    expect(calculate(s).cost_basis).toBe(550);
  });
  it("exports dates, lot IDs, policy, currency and current report values", () => {
    const s = state([
      tx("1", "BUY", "2", "100", "2024-01-01"),
      tx("2", "SELL", "1", "120", "2024-06-01"),
    ]);
    const csv = reportCsv(report(s, 2024));
    expect(csv).toContain('"INR"');
    expect(csv).toContain('"LTCG policy"');
    expect(csv).toContain('"2024-06-01"');
    expect(csv).toContain('"Total realized","20"');
  });
  it("handles thousands of transactions within the calculation target", () => {
    const s = state(
      Array.from({ length: 5000 }, (_, i) =>
        tx(
          String(i + 1),
          i % 2 ? "SELL" : "BUY",
          "1",
          i % 2 ? "110" : "100",
          "2025-01-01",
        ),
      ),
    );
    const start = performance.now();
    const p = calculate(s);
    expect(p.realized).toBe(25000);
    expect(p.holdings).toHaveLength(0);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
describe("Input validation", () => {
  const valid = {
    symbol: "tcs.bse",
    type: "BUY",
    quantity: 10,
    price: 100,
    trade_date: "2024-01-01",
  };
  it("normalizes symbols and defaults fees", () =>
    expect(transactionSchema.parse(valid)).toMatchObject({
      symbol: "TCS.BSE",
      fees: "0",
    }));
  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { price: "NaN" },
    { quantity: "1e5" },
    { price: Infinity },
    { fees: -1 },
    { trade_date: "2024-02-30" },
    { trade_date: "2999-01-01" },
    { symbol: "<script>" },
    { quantity: "1.1234567" },
    { type: "SELL", fees: 1001 },
  ])("rejects invalid input %j", (change) =>
    expect(() => transactionSchema.parse({ ...valid, ...change })).toThrow(),
  );
});
