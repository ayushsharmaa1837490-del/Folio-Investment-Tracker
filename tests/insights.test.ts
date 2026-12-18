import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { backupStatus, dataQuality, goalProgress } from "../shared/insights";
import type { Holding, Portfolio } from "../shared/types";
import { parsePreferences, preferencesKey } from "../src/preferences";
import { NumberExplanation } from "../src/screens/OverviewTools";
import { createDemoApi } from "../src/demo";

const now = Date.parse("2026-12-10T12:00:00Z");
const week = 7 * 86400000;
const holding: Holding = {
  symbol: "TEST.BSE",
  quantity: 2,
  cost_basis: 100,
  average_cost: 50,
  market_value: 120,
  unrealized: 20,
  return_pct: 20,
  status: "MANUAL",
  lots: [],
  price: {
    symbol: "TEST.BSE",
    price: "60",
    currency: "INR",
    source: "MANUAL",
    as_of: new Date(now).toISOString(),
    fetched_at: new Date(now).toISOString(),
  },
};
describe("Dashboard explanations and workspace helpers", () => {
  it("distinguishes missing prices, date review and sector gaps", () => {
    expect(
      dataQuality([holding], { "TEST.BSE": "Technology" }, now)[0],
    ).toMatchObject({ missing: false, review: false, sector: false });
    expect(
      dataQuality(
        [{ ...holding, price: null, market_value: null }],
        {},
        now,
      )[0],
    ).toMatchObject({ missing: true, review: false, sector: true });
    for (const as_of of [
      "invalid",
      new Date(now + 1).toISOString(),
      new Date(now - week - 1).toISOString(),
    ]) {
      expect(
        dataQuality(
          [{ ...holding, price: { ...holding.price!, as_of } }],
          {},
          now,
        )[0].review,
      ).toBe(true);
    }
    expect(
      dataQuality(
        [
          {
            ...holding,
            price: {
              ...holding.price!,
              as_of: new Date(now - week).toISOString(),
            },
          },
        ],
        {},
        now,
      )[0].review,
    ).toBe(false);
    expect(
      dataQuality(
        [{ ...holding, price: { ...holding.price!, error: "Saved error" } }],
        { "TEST.BSE": " Unclassified " },
        now,
      )[0],
    ).toMatchObject({ review: true, sector: true });
  });
  it("calculates goal progress with decimal money and no invented missing valuation", () => {
    expect(goalProgress(371126, "500000")).toEqual({
      percent: 74.2,
      remaining: 128874,
    });
    expect(goalProgress(0.1, "0.30")).toEqual({
      percent: 33.3,
      remaining: 0.2,
    });
    expect(goalProgress(700, "500")).toEqual({ percent: 100, remaining: 0 });
    expect(goalProgress(499999.99, "500000")).toEqual({
      percent: 99.9,
      remaining: 0.01,
    });
    expect(goalProgress(0, "500")).toEqual({ percent: 0, remaining: 500 });
    expect(goalProgress(null, "500")).toBeNull();
    for (const target of ["0", "-1", "bad", "Infinity", "0x10", "1e3"])
      expect(goalProgress(10, target)).toBeNull();
  });
  it("tracks the exported revision, weekly reminders and restored revision mismatches", () => {
    const receipt = { revision: 8, at: new Date(now).toISOString() };
    expect(backupStatus(8, receipt, now)).toEqual({
      changes: 0,
      overdue: false,
    });
    expect(backupStatus(10, receipt, now)).toEqual({
      changes: 2,
      overdue: true,
    });
    expect(backupStatus(8, receipt, now + week)).toEqual({
      changes: 0,
      overdue: true,
    });
    expect(backupStatus(2, receipt, now)).toEqual({
      changes: null,
      overdue: true,
    });
    expect(backupStatus(8, receipt, now - 1)).toEqual({
      changes: null,
      overdue: true,
    });
    expect(backupStatus(8, undefined, now)).toEqual({
      changes: null,
      overdue: true,
    });
  });
  it("isolates account preferences and tolerates invalid storage", () => {
    expect(preferencesKey({ uid: "alice", auth_mode: "firebase" })).not.toBe(
      preferencesKey({ uid: "bob", auth_mode: "firebase" }),
    );
    expect(preferencesKey({ uid: "alice", auth_mode: "local" })).not.toBe(
      preferencesKey({ uid: "alice", auth_mode: "firebase" }),
    );
    expect(parsePreferences("broken")).toEqual({});
    expect(
      parsePreferences(
        '{"tourSeen":"yes","backup":{"revision":-1,"at":"bad"}}',
      ),
    ).toEqual({ tourSeen: false });
    const valid = {
      tourSeen: true,
      backup: { revision: 5, at: new Date(now).toISOString() },
    };
    expect(parsePreferences(JSON.stringify(valid))).toEqual(valid);
  });
  it("explains engine numbers, fiscal-year boundaries and missing valuations", async () => {
    const records = new Map<string, string>();
    const api = createDemoApi({
      getItem: (key) => records.get(key) ?? null,
      setItem: (key, value) => {
        records.set(key, value);
      },
    });
    const portfolio: Portfolio = await (await api("/portfolio/summary")).json();
    const render = (
      metric: "value" | "cost" | "unrealized" | "realized",
      p = portfolio,
    ) =>
      renderToStaticMarkup(
        createElement(NumberExplanation, {
          metric,
          portfolio: p,
          close: () => {},
        }),
      );
    expect(render("cost")).toContain("open FIFO lots");
    expect(render("value", { ...portfolio, market_value: null })).toContain(
      "complete total needs a saved price",
    );
    expect(render("unrealized")).toContain("shares you still hold");
    const match = portfolio.matches[0];
    const boundary = {
      ...portfolio,
      matches: [
        {
          ...match,
          id: "before",
          symbol: "EXCLUDED.BSE",
          sold: `${portfolio.fy}-03-31`,
        },
        {
          ...match,
          id: "start",
          symbol: "FIRST.BSE",
          sold: `${portfolio.fy}-04-01`,
        },
        {
          ...match,
          id: "end",
          symbol: "LAST.BSE",
          sold: `${portfolio.fy + 1}-03-31`,
        },
        {
          ...match,
          id: "after",
          symbol: "EXCLUDED.BSE",
          sold: `${portfolio.fy + 1}-04-01`,
        },
      ],
    };
    const html = render("realized", boundary);
    expect(html).toContain("FIRST");
    expect(html).toContain("LAST");
    expect(html).not.toContain("EXCLUDED");
  });
});
