import { describe, expect, it, vi } from "vitest";
import { createDemoApi } from "../src/demo";
import { isDeepStrictEqual } from "../src/demo-platform";
import { marketChartUrl } from "../shared/market-chart";

function fixture() {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const request = createDemoApi(store);
  const call = async (path: string, method = "GET", body?: unknown) => {
    const response = await request(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return response.status === 204 ? null : response.json();
  };
  return { values, store, request, call };
}
const buy = {
  symbol: "TEST.BSE",
  type: "BUY",
  quantity: "10",
  price: "100",
  fees: "0",
  trade_date: "2024-01-01",
};
const csv =
  "symbol,type,quantity,price,fees,trade_date\nTEST.BSE,BUY,2,100,0,2024-01-01";

describe("Free browser edition", () => {
  it("restores a priced portfolio after the last trade of a different symbol was deleted", async () => {
    const f = fixture();
    const trade = await f.call("/transactions", "POST", buy);
    await f.call("/portfolio/prices/TEST.BSE", "PUT", { price: "110" });
    await f.call("/transactions/" + trade.id, "DELETE");
    const backup = await f.call("/backup");
    expect(backup.prices["TEST.BSE"]).toBeUndefined();
    const other = fixture();
    await other.call("/demo/reset", "POST", { sample: false });
    await other.call("/backup/restore", "POST", backup);
    expect((await other.call("/portfolio/summary")).market_value).toBe(371126);
  });
  it("persists goals across reloads, restores them, and still accepts older backups", async () => {
    const f = fixture();
    const goal = { name: "My goal", target: "500000.25" };
    await f.call("/goal", "PUT", { goal });
    const backup = await f.call("/backup");
    const reloaded = createDemoApi(f.store);
    expect((await (await reloaded("/workspace")).json()).goal).toEqual(goal);
    expect(backup.revision).toBe((await f.call("/workspace")).revision);
    const before = [...f.values.values()][0];
    await expect(
      f.call("/goal", "PUT", { goal: { ...goal, target: "-1" } }),
    ).rejects.toThrow();
    expect([...f.values.values()][0]).toBe(before);
    const other = fixture();
    await other.call("/demo/reset", "POST", { sample: false });
    await other.call("/backup/restore", "POST", backup);
    expect((await other.call("/workspace")).goal).toEqual(goal);
    await other.call("/goal", "PUT", { goal: null });
    expect((await other.call("/workspace")).goal).toBeNull();
    delete backup.goal;
    delete backup.revision;
    await other.call("/demo/reset", "POST", { sample: false });
    await other.call("/backup/restore", "POST", backup);
    expect((await other.call("/workspace")).goal).toBeNull();
  });
  it("seeds once, persists across instances, and needs no network", async () => {
    const f = fixture();
    const network = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Offline"));
    try {
      expect((await f.call("/profile")).auth_mode).toBe("demo");
      const p = await f.call("/portfolio/summary");
      expect(p.holdings).toHaveLength(6);
      expect(p.market_value).toBe(371126);
      expect(p.realized).toBe(15474.17);
      await f.call("/profile", "PUT", { display_name: "Browser tester" });
      const reopened = createDemoApi(f.store);
      expect((await (await reopened("/profile")).json()).display_name).toBe(
        "Browser tester",
      );
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });
  it("validates trade edits, rejects oversells atomically, and updates manual valuation", async () => {
    const f = fixture();
    await f.call("/demo/reset", "POST", { sample: false });
    const t = await f.call("/transactions", "POST", buy);
    await f.call(`/transactions/${t.id}`, "PUT", { ...buy, price: "110" });
    const before = [...f.values.values()][0];
    await expect(
      f.call("/transactions", "POST", { ...buy, type: "SELL", quantity: "11" }),
    ).rejects.toThrow();
    expect([...f.values.values()][0]).toBe(before);
    await f.call("/transactions", "POST", {
      ...buy,
      type: "SELL",
      quantity: "4",
      price: "120",
      trade_date: "2025-04-01",
    });
    await f.call("/portfolio/prices/TEST.BSE", "PUT", { price: "150" });
    const p = await f.call("/portfolio/summary");
    expect(p.realized).toBe(40);
    expect(p.market_value).toBe(900);
    expect(p.unrealized).toBe(240);
    await expect(
      f.call("/portfolio/prices/TEST.BSE", "PUT", { price: "0.0000001" }),
    ).rejects.toThrow(/decimal places/);
    const backup = await f.call("/backup");
    const restored = fixture();
    await restored.call("/demo/reset", "POST", { sample: false });
    await restored.call("/backup/restore", "POST", backup);
    expect((await restored.call("/portfolio/summary")).market_value).toBe(900);
    await expect(f.call(`/transactions/${t.id}`, "DELETE")).rejects.toThrow();
    const report = await f.call("/reports/gains?fy=2025");
    expect(report.total).toBe(40);
    expect(
      await (
        await f.request("/reports/gains/export?fy=2025&format=csv")
      ).text(),
    ).toContain("TEST.BSE");
  });
  it("imports CSV, detects duplicates, refuses a stale preview, and supports undo", async () => {
    const f = fixture();
    await f.call("/demo/reset", "POST", { sample: false });
    const preview = await f.call("/import/preview", "POST", { csv });
    expect(preview.ready).toBe(1);
    await f.call("/profile", "PUT", { display_name: "Changed" });
    await expect(
      f.call("/import/commit", "POST", { csv, revision: preview.revision }),
    ).rejects.toThrow(/ledger changed/);
    const fresh = await f.call("/import/preview", "POST", { csv });
    expect(
      await f.call("/import/commit", "POST", { csv, revision: fresh.revision }),
    ).toEqual({ imported: 1 });
    expect((await f.call("/import/preview", "POST", { csv })).duplicates).toBe(
      1,
    );
    const events = await f.call("/audit");
    await f.call(`/audit/${events[0].id}/undo`, "POST");
    expect(await f.call("/transactions")).toEqual([]);
  });
  it("restores a validated backup only into an empty workspace", async () => {
    const f = fixture();
    const backup = await f.call("/backup");
    await expect(f.call("/backup/restore", "POST", backup)).rejects.toThrow(
      /empty workspace/,
    );
    await f.call("/demo/reset", "POST", { sample: false });
    await f.call("/backup/restore", "POST", backup);
    expect(await f.call("/transactions")).toHaveLength(
      backup.transactions.length,
    );
    expect((await f.call("/portfolio/summary")).market_value).toBe(371126);
  });
  it("keeps portfolio FIFO separate and applies versioned policies", async () => {
    const f = fixture();
    await f.call("/demo/reset", "POST", { sample: false });
    const account = await f.call("/accounts", "POST", { name: "Second" });
    await f.call("/transactions", "POST", buy);
    await expect(
      f.call("/transactions", "POST", {
        ...buy,
        portfolio_id: account.id,
        type: "SELL",
      }),
    ).rejects.toThrow();
    await f.call("/transactions", "POST", {
      ...buy,
      portfolio_id: account.id,
      price: "200",
    });
    await f.call("/policies", "POST", {
      name: "Demo policy",
      effective_from: "2025-01-01",
      long_term_days: 700,
      notes: "Test assumption",
    });
    await f.call("/transactions", "POST", {
      ...buy,
      type: "SELL",
      quantity: "1",
      price: "150",
      trade_date: "2025-04-01",
    });
    const scoped = await f.call(
      `/portfolio/summary?portfolio_id=${account.id}`,
    );
    expect(scoped.realized).toBe(0);
    expect(scoped.cost_basis).toBe(2000);
    expect((await f.call("/reports/gains?fy=2025")).short_term).toBe(50);
  });
  it("retains saved records when storage is full or corrupt", async () => {
    const f = fixture();
    await f.call("/profile");
    const before = [...f.values.values()][0];
    f.store.setItem = () => {
      throw new Error("Quota exceeded");
    };
    await expect(f.call("/transactions", "POST", buy)).rejects.toThrow(
      /Nothing was saved/,
    );
    expect([...f.values.values()][0]).toBe(before);
    const key = [...f.values.keys()][0];
    f.values.set(key, "broken");
    await expect(f.call("/profile")).rejects.toThrow(/could not be read/);
    expect(f.values.get(key)).toBe("broken");
  });
  it("serializes overlapping saves without losing trades", async () => {
    const f = fixture();
    await f.call("/demo/reset", "POST", { sample: false });
    await Promise.all([
      f.call("/transactions", "POST", buy),
      f.call("/transactions", "POST", { ...buy, quantity: "3" }),
    ]);
    expect((await f.call("/portfolio/summary")).holdings[0].quantity).toBe(13);
  });
  it("compares persisted audit records independent of property order", () => {
    expect(isDeepStrictEqual({ a: 1, b: [2] }, { b: [2], a: 1 })).toBe(true);
    expect(isDeepStrictEqual(undefined, undefined)).toBe(true);
    expect(isDeepStrictEqual({ a: 1 }, { a: "1" })).toBe(false);
    expect(isDeepStrictEqual([], {})).toBe(false);
  });
  it("uses a fixed chart origin and rejects injected symbols", () => {
    expect(new URL(marketChartUrl("BSE:SENSEX")).origin).toBe(
      "https://www.tradingview-widget.com",
    );
    expect(() => marketChartUrl("https://example.com")).toThrow();
  });
});
