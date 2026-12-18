import { describe, expect, it } from "vitest";
import { calculate } from "../server/engine";
import { priceScenario } from "../shared/scenario";
import type { State } from "../shared/types";

function portfolio() {
  const state: State = {
    profile: {
      display_name: "Test",
      email: "test@example.com",
      currency: "INR",
      long_term_days: 365,
      created_at: "2025-01-01",
    },
    transactions: [
      {
        id: "buy",
        symbol: "TEST.BSE",
        type: "BUY",
        quantity: "20",
        price: "100",
        fees: "0",
        trade_date: "2025-01-01",
        notes: "",
        sequence: 1,
        created_at: "2025-01-01",
        updated_at: "2025-01-01",
      },
      {
        id: "sell",
        symbol: "TEST.BSE",
        type: "SELL",
        quantity: "5",
        price: "120",
        fees: "0",
        trade_date: "2025-02-01",
        notes: "",
        sequence: 2,
        created_at: "2025-02-01",
        updated_at: "2025-02-01",
      },
    ],
    prices: {
      "TEST.BSE": {
        symbol: "TEST.BSE",
        price: "130",
        source: "MANUAL",
        currency: "INR",
        as_of: "2025-02-01T00:00:00Z",
        fetched_at: "2025-02-01T00:00:00Z",
      },
    },
    revision: 0,
    demo: false,
  };
  return calculate(state);
}

describe("Price sensitivity", () => {
  it("revalues remaining shares while preserving sale history and saved prices", () => {
    const p = portfolio();
    const before = JSON.stringify(p);
    expect(p.realized).toBe(100);
    expect(priceScenario(p.holdings, 10)).toMatchObject({
      value: 2145,
      change: 195,
      gain: 645,
    });
    expect(priceScenario(p.holdings, -10)).toMatchObject({
      value: 1755,
      change: -195,
      gain: 255,
    });
    expect(priceScenario(p.holdings, 0)).toMatchObject({
      value: 1950,
      change: 0,
      gain: 450,
    });
    expect(JSON.stringify(p)).toBe(before);
  });
  it("changes only the selected symbol and never hides missing prices", () => {
    const p = portfolio();
    const other = { ...p.holdings[0], symbol: "OTHER.BSE" };
    expect(priceScenario([...p.holdings, other], 10, "TEST.BSE")).toMatchObject(
      { value: 4095, change: 195, gain: 1095 },
    );
    const incomplete = priceScenario(
      [...p.holdings, { ...other, price: null, market_value: null }],
      10,
    );
    expect(incomplete.value).toBeNull();
    expect(incomplete.gain).toBeNull();
    expect(incomplete.rows[0].value).toBe(2145);
    expect(incomplete.rows[1].value).toBeNull();
  });
  it("handles fractional prices and rejects invalid scenario inputs", () => {
    const h = {
      ...portfolio().holdings[0],
      quantity: 0.3,
      cost_basis: 0.01,
      market_value: 0.03,
      price: { ...portfolio().holdings[0].price!, price: "0.1" },
    };
    expect(priceScenario([h], 50)).toMatchObject({
      value: 0.05,
      change: 0.02,
      gain: 0.04,
    });
    expect(priceScenario([h], -100).value).toBe(0);
    for (const change of [NaN, Infinity, -101, 101])
      expect(() => priceScenario([h], change)).toThrow();
  });
});
