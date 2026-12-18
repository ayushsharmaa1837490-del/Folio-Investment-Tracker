import { describe, expect, it } from "vitest";
import { createJudgeApi } from "../src/demo";
import { ask, balances, dailyGains, sum } from "../shared/finance";
import { priceScenario } from "../shared/scenario";
import { setPrice } from "../server/planning";
import { onDate } from "../server/journal";
import type { Portfolio, State, Workspace } from "../shared/types";

function demo() {
  const request = createJudgeApi();
  return async (path: string, method = "GET", body?: unknown) =>
    (
      await request("/" + path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
      })
    ).json();
}
const reset = { sample: false };
describe("Financial records, history and simulation", () => {
  it("replays trades by date and never values past shares at today's price", async () => {
    const call = demo();
    const year = (await call("portfolio/summary")).fy - 1;
    const sample = await call("history?date=" + year + "-03-31");
    expect(sample.holdings.length).toBe(3);
    expect(sample.market_value).toBe(246300);
    const before = await call("history?date=" + year + "-03-30");
    expect(before.market_value).toBeNull();
    expect(before.realized).toBe(0);
    expect((await call("history?date=1900-01-01")).holdings).toHaveLength(0);
    await expect(call("history?date=2999-01-01")).rejects.toThrow();
  });
  it("keeps historical edits separate and skips other portfolios", async () => {
    const call = demo();
    const p = await call("portfolio/summary");
    const date = p.fy - 1 + "-03-30";
    const data = {
      symbol: "TCS.BSE",
      price: "100",
      date,
      revision: (await call("workspace")).revision,
    };
    await call("history", "PUT", data);
    const past = await call("history?date=" + date);
    expect(past.priced_market_value).toBe(2400);
    expect(past.market_value).toBeNull();
    expect((await call("portfolio/summary")).market_value).toBe(p.market_value);
    await expect(call("history", "PUT", data)).rejects.toThrow(/Reload/);
    const account = await call("accounts", "POST", { name: "Second" });
    expect(
      (await call("history?date=" + date + "&portfolio_id=" + account.id))
        .holdings,
    ).toHaveLength(0);
  });
  it("archives the last price of each day only", async () => {
    const call = demo();
    const s: State = {
      ...(await call("backup")),
      profile: await call("profile"),
    };
    const yesterday = new Date(Date.now() - 86400000).toISOString(),
      today = new Date().toISOString();
    const h = s.prices["TCS.BSE"];
    h.as_of = yesterday;
    const count = s.historyPrices!.length;
    setPrice(s, h.symbol, "100", today);
    setPrice(s, h.symbol, "101", today);
    expect(s.historyPrices).toHaveLength(count + 1);
    expect(
      onDate(s, yesterday.slice(0, 10)).holdings.find(
        (r) => r.symbol === h.symbol,
      )?.price?.price,
    ).toBe(h.price);
  });
  it("restores all new records, and accepts a legacy backup", async () => {
    const call = demo();
    const second = demo();
    const backup = await call("backup");
    await second("demo/reset", "POST", reset);
    await second("backup/restore", "POST", backup);
    expect((await second("workspace")).records).toEqual(backup.records);
    expect((await second("backup")).historyPrices).toEqual(
      backup.historyPrices,
    );
    delete backup.records;
    delete backup.historyPrices;
    await second("demo/reset", "POST", reset);
    await second("backup/restore", "POST", backup);
    expect((await second("workspace")).records).toEqual([]);
  });
  it("validates revisions and account references before storing records", async () => {
    const call = demo();
    const w = await call("workspace");
    const body = { revision: w.revision, records: w.records };
    const div = w.records[0];
    for (const bad of [
      { amount: "-1" },
      { date: "2999-01-01" },
      { portfolio_id: "bad" },
      { amount: "NaN" },
    ]) {
      await expect(
        call("records", "PUT", { ...body, records: [{ ...div, ...bad }] }),
      ).rejects.toThrow();
    }
    await expect(
      call("records", "PUT", { ...body, records: [div, div] }),
    ).rejects.toThrow();
    await call("records", "PUT", { ...body, records: [div] });
    await expect(call("records", "PUT", body)).rejects.toThrow(/changed/);
    expect((await call("workspace")).records).toEqual([div]);
  });
  it("does not add dividend income or earmarked goals to personal wealth twice", async () => {
    const w = await demo()("workspace");
    expect(balances(w.records, 371126)).toEqual({
      assets: 50000,
      debts: 18000,
      income: 420,
      worth: 403126,
    });
    expect(balances(w.records, null).worth).toBeNull();
    expect(balances(w.records, 1, "another")).toMatchObject({
      worth: null,
      income: 0,
    });
  });
  it("combines lots within a sale day, including realized losses", async () => {
    const p = await demo()("portfolio/summary");
    const days = dailyGains(p);
    expect(sum([...days.values()])).toBe(p.realized);
    if (p.matches.length) expect(days.size).toBeLessThan(p.matches.length);
  });
  it("limits shocks to the chosen sector, including the -100% boundary", async () => {
    const call = demo();
    const p: Portfolio = await call("portfolio/summary");
    const impact = priceScenario(
      p.holdings,
      -100,
      new Set(["TCS.BSE", "INFY.BSE"]),
    );
    expect(impact.rows.find((r) => r.symbol === "TCS.BSE")?.value).toBe(0);
    expect(impact.rows.find((r) => r.symbol === "RELIANCE.BSE")?.change).toBe(
      0,
    );
    expect(p.market_value).toBe(371126);
  });
  it("answers Hindi, Hinglish and English questions using the selected portfolio", async () => {
    const call = demo();
    const p: Portfolio = await call("portfolio/summary"),
      w: Workspace = await call("workspace");
    expect(ask("20% गिरावट", p, w, "all")).toContain("2,96,900.80");
    expect(ask("portfolio 20% gir gaya", p, w, "all")).toContain("2,96,900.80");
    expect(ask("best stock", p, w, "all")).toContain("TCS.BSE");
    expect(ask("worst stock", p, w, "all")).toContain("INFY.BSE");
    expect(ask("TCS profit", p, w, "all")).toContain("9,786.00");
    expect(ask("TCS falls 20%", p, w, "all")).toContain("3,49,610.80");
    expect(ask("लक्ष्य कितना बचा", p, w, "all")).toContain("1,25,000.00");
    expect(ask("unrealized profit", p, w, "all")).toContain("22,326.83");
    expect(ask("net worth", p, w, "main")).toContain("All portfolios");
    expect(ask("profit", { ...p, unrealized: null }, w, "all")).toContain(
      "price",
    );
  });
});
