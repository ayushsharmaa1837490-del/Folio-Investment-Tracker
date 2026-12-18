import { describe, expect, it } from "vitest";
import { createJudgeApi } from "../src/demo";
import { health, projectSip } from "../shared/planning";
import type { Portfolio } from "../shared/types";

function demo() {
  const request = createJudgeApi();
  return async (path: string, body?: unknown) => {
    const result = await request(
      "/" + path,
      body ? { method: "POST", body: JSON.stringify(body) } : {},
    );
    return result.json();
  };
}
const prices = "symbol,price\nTCS.BSE,4000\nINFY.BSE,1500.50";
describe("Planning tools and temporary judge sessions", () => {
  it("uses the real FIFO engine across lots, and leaves the saved ledger intact", async () => {
    const call = demo();
    const before = await call("workspace");
    const input = {
      portfolio_id: "main",
      symbol: "TCS.BSE",
      quantity: "18",
      price: "3900",
      fees: "18",
    };
    const sale = await call("planning/sell", input);
    expect(sale.lots.map((l: { quantity: string }) => l.quantity)).toEqual([
      "16",
      "2",
    ]);
    expect(sale.proceeds).toBe(70182);
    expect(sale.remaining).toBe(10);
    expect(await call("workspace")).toEqual(before);
    await call("transactions", {
      ...input,
      type: "SELL",
      trade_date: new Date().toISOString().slice(0, 10),
    });
    const p: Portfolio = await call("portfolio/summary");
    expect(p.matches.slice(-2).map((m) => m.gain)).toEqual(
      sale.lots.map((l: { gain: number }) => l.gain),
    );
    expect(p.holdings.find((h) => h.symbol === input.symbol)?.quantity).toBe(
      sale.remaining,
    );
  });
  it("rejects sales across portfolios, excess shares and excessive fees", async () => {
    const call = demo();
    const other = await call("accounts", { name: "Second" });
    const sale = {
      portfolio_id: "main",
      symbol: "TCS.BSE",
      quantity: "1",
      price: "10",
    };
    for (const patch of [
      { quantity: "29" },
      { fees: "11" },
      { portfolio_id: other.id },
      { portfolio_id: "all" },
    ])
      await expect(
        call("planning/sell", { ...sale, ...patch }),
      ).rejects.toThrow();
  });
  it("rejects invalid or duplicated rows as a batch and prevents stale commits", async () => {
    const call = demo();
    const preview = await call("planning/prices", { csv: prices });
    const body = { commit: true, revision: preview.revision, csv: prices };
    for (const extra of [
      "tcs.bse,5",
      "UNKNOWN,4",
      "ITC.BSE,0",
      "ITC.BSE,1.1234567",
      "ITC.BSE",
      "ITC.BSE,2,3",
    ])
      await expect(
        call("planning/prices", { ...body, csv: prices + "\n" + extra }),
      ).rejects.toThrow();
    expect((await call("backup")).prices["TCS.BSE"].price).toBe("3842");
    expect((await call("workspace")).revision).toBe(preview.revision);
    await call("accounts", { name: "Another" });
    await expect(call("planning/prices", body)).rejects.toThrow(/changed/);
  });
  it("updates both prices in one revision and isolates a fresh judge session", async () => {
    const first = demo(),
      second = demo();
    const csv = "\uFEFF" + prices;
    const preview = await first("planning/prices", { csv });
    expect(preview.rows).toHaveLength(2);
    await first("planning/prices", {
      csv,
      revision: preview.revision,
      commit: true,
    });
    const data = await first("backup");
    expect(data.revision).toBe(preview.revision + 1);
    expect(data.prices["TCS.BSE"]).toMatchObject({
      price: "4000",
      source: "MANUAL",
    });
    expect(data.prices["INFY.BSE"].price).toBe("1500.50");
    expect((await second("backup")).prices["TCS.BSE"].price).toBe("3842");
  });
  it("handles zero growth, assumed returns and invalid SIP inputs", () => {
    expect(projectSip(5000, 0, 10)).toEqual({
      invested: 600000,
      growth: 0,
      value: 600000,
    });
    expect(projectSip(1000, 12, 1).value).toBe(12682.5);
    expect(projectSip(1000, -5, 1).growth).toBeLessThan(0);
    for (const n of [0, 1.5, NaN, 51])
      expect(() => projectSip(5000, 10, n)).toThrow();
  });
  it("shows score components and gives no spread points for one holding", async () => {
    const call = demo();
    const p: Portfolio = await call("portfolio/summary");
    const { sectors } = await call("workspace");
    const one = p.holdings[0];
    expect(health([], sectors)).toBeNull();
    expect(health([one], sectors)).toMatchObject({
      spread: 0,
      balance: 0,
      quality: 30,
    });
    expect(health([{ ...one, price: null }], {})).toMatchObject({
      score: 0,
      review: 1,
    });
    const score = health(p.holdings, sectors)!;
    expect(score.score).toBe(score.spread + score.balance + score.quality);
    expect(score.quality).toBe(30);
    expect(health(p.holdings, {}, Date.now() + 8 * 86400000)).toMatchObject({
      quality: 0,
      balance: 0,
    });
  });
});
