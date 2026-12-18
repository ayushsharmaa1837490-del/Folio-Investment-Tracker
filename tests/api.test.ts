import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
const instance = createApp({
  dataDir: mkdtempSync(join(tmpdir(), "folio-tests-")),
});
const alice = request.agent(instance.app);
const bob = request.agent(instance.app);
const buy = {
  symbol: "TCS.BSE",
  type: "BUY",
  quantity: "10",
  price: "100",
  fees: "10",
  trade_date: "2024-01-01",
  notes: "",
};
let id = "",
  recovery = "";
beforeAll(async () => {
  const result = await alice.post("/api/auth/register").send({
    email: "alice@example.com",
    password: "StrongPass!123",
    name: "Alice",
  });
  expect(result.status).toBe(201);
  recovery = result.body.recoveryCode;
  await bob.post("/api/auth/register").send({
    email: "bob@example.com",
    password: "StrongPass!123",
    name: "Bob",
  });
});
afterAll(() => instance.db?.close());
describe("Authenticated portfolio workflow", { concurrent: false }, () => {
  it("protects APIs and rejects forged tokens", async () => {
    expect((await request(instance.app).get("/api/transactions")).status).toBe(
      401,
    );
    expect(
      (
        await request(instance.app)
          .get("/api/profile")
          .set("Authorization", "Bearer not-a-token")
      ).status,
    ).toBe(401);
  });
  it("rejects untrusted browser origins", async () => {
    expect(
      (
        await alice
          .post("/api/transactions")
          .set("Origin", "https://evil.example")
          .send(buy)
      ).status,
    ).toBe(403);
  });
  it("creates a buy and derives holdings", async () => {
    const r = await alice
      .post("/api/transactions")
      .send({ ...buy, user_id: "bob" });
    expect(r.status).toBe(201);
    id = r.body.id;
    const p = await alice.get("/api/portfolio/summary");
    expect(p.body.cost_basis).toBe(1010);
    expect(p.body.holdings[0].quantity).toBe(10);
  });
  it("enforces ownership for read, update and delete", async () => {
    expect((await bob.get(`/api/transactions/${id}`)).status).toBe(404);
    expect((await bob.put(`/api/transactions/${id}`).send(buy)).status).toBe(
      404,
    );
    expect((await bob.delete(`/api/transactions/${id}`)).status).toBe(404);
    expect((await bob.get("/api/transactions")).body).toEqual([]);
  });
  it("rejects oversells and malformed values without persisting them", async () => {
    expect(
      (
        await alice
          .post("/api/transactions")
          .send({ ...buy, type: "SELL", quantity: 11 })
      ).status,
    ).toBe(400);
    expect(
      (await alice.post("/api/transactions").send({ ...buy, quantity: 0 }))
        .status,
    ).toBe(400);
    expect((await alice.get("/api/transactions")).body).toHaveLength(1);
  });
  it("rejects invalid historical edits and deletions atomically", async () => {
    const r = await alice.post("/api/transactions").send({
      ...buy,
      type: "SELL",
      quantity: 5,
      price: 120,
      fees: 5,
      trade_date: "2025-04-01",
    });
    expect(r.status).toBe(201);
    expect(
      (await alice.put(`/api/transactions/${id}`).send({ ...buy, quantity: 4 }))
        .status,
    ).toBe(400);
    expect((await alice.delete(`/api/transactions/${id}`)).status).toBe(400);
    expect((await alice.get("/api/portfolio/summary")).body.cost_basis).toBe(
      505,
    );
  });
  it("recalculates edited cost basis and exports the same report", async () => {
    expect(
      (await alice.put(`/api/transactions/${id}`).send({ ...buy, price: 110 }))
        .status,
    ).toBe(200);
    const r = await alice.get("/api/reports/gains?fy=2025");
    expect(r.body.total).toBe(40);
    expect(r.body.matches[0].cost_basis).toBe(555);
    const csv = await alice.get("/api/reports/gains/export?fy=2025&format=csv");
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain('"Total realized","40"');
  });
  it("sets manual prices and keeps them when a removed provider endpoint is requested", async () => {
    expect(
      (await alice.put("/api/portfolio/prices/TCS.BSE").send({ price: 150 }))
        .status,
    ).toBe(200);
    const result = await alice.post("/api/portfolio/prices/refresh");
    expect(result.status).toBe(404);
    const p = await alice.get("/api/portfolio/summary");
    expect(p.body.market_value).toBe(750);
    expect(p.body.unrealized).toBe(195);
    expect(p.body.holdings[0].price.source).toBe("MANUAL");
    const invalid = await alice
      .put("/api/portfolio/prices/TCS.BSE")
      .send({ price: "0.0000001" });
    expect(invalid.status).toBe(400);
    expect((await alice.get("/api/backup")).body.prices["TCS.BSE"].price).toBe(
      "150",
    );
  });
  it("supports filters and updating the classification policy", async () => {
    expect((await alice.get("/api/transactions?type=SELL")).body).toHaveLength(
      1,
    );
    expect(
      (await alice.get("/api/transactions?from=2025-01-01")).body,
    ).toHaveLength(1);
    await alice
      .put("/api/profile")
      .send({ display_name: "Alice Updated", long_term_days: 700 });
    expect(
      (await alice.get("/api/reports/gains?fy=2025")).body.matches[0].term,
    ).toBe("STCG");
  });
  it("loads synthetic data only into an empty portfolio", async () => {
    expect((await alice.post("/api/demo/seed")).status).toBe(409);
    expect((await bob.post("/api/demo/seed")).status).toBe(200);
    const p = await bob.get("/api/portfolio/summary");
    expect(p.body.holdings.length).toBeGreaterThan(1);
    expect(p.body.holdings.every((h: any) => h.price.source === "DEMO")).toBe(
      true,
    );
  });
  it("previews an isolated sale and updates a price batch through Express", async () => {
    const before = (await bob.get("/api/workspace")).body;
    const sale = {
      portfolio_id: "main",
      symbol: "TCS.BSE",
      quantity: "18",
      price: "3900",
      fees: "18",
    };
    await request(instance.app)
      .post("/api/planning/sell")
      .send(sale)
      .expect(401);
    const { body } = await bob
      .post("/api/planning/sell")
      .send(sale)
      .expect(200);
    expect(body.remaining).toBe(10);
    const csv = "symbol,price\nTCS.BSE,4000\nINFY.BSE,1500";
    const { body: preview } = await bob
      .post("/api/planning/prices")
      .send({ csv })
      .expect(200);
    expect(preview.revision).toBe(before.revision);
    await bob
      .post("/api/planning/prices")
      .send({ csv, commit: true, revision: preview.revision })
      .expect(200);
    const data = (await bob.get("/api/backup")).body;
    expect(data.transactions).toHaveLength(before.transaction_count);
    expect(data.prices["TCS.BSE"].price).toBe("4000");
    expect(data.revision).toBe(before.revision + 1);
    expect((await alice.get("/api/backup")).body.prices["TCS.BSE"].price).toBe(
      "150",
    );
  });
  it("persists portfolios in the database", async () => {
    const row = instance
      .db!.prepare(
        "SELECT state FROM portfolios WHERE uid=(SELECT id FROM users WHERE email=?)",
      )
      .get("alice@example.com");
    expect(JSON.parse(row!.state as string).transactions).toHaveLength(2);
  });
  it("recovers a local account and revokes existing sessions", async () => {
    const r = await request(instance.app).post("/api/auth/reset").send({
      email: "alice@example.com",
      password: "NewStrongPass!123",
      code: recovery,
    });
    expect(r.status).toBe(200);
    expect(r.body.recoveryCode).not.toBe(recovery);
    expect((await alice.get("/api/profile")).status).toBe(401);
    expect(
      (
        await alice
          .post("/api/auth/login")
          .send({ email: "alice@example.com", password: "StrongPass!123" })
      ).status,
    ).toBe(401);
    expect(
      (
        await alice
          .post("/api/auth/login")
          .send({ email: "alice@example.com", password: "NewStrongPass!123" })
      ).status,
    ).toBe(200);
    expect((await alice.get("/api/profile")).body.display_name).toBe(
      "Alice Updated",
    );
  });
  it("revokes session on sign-out", async () => {
    expect((await alice.post("/api/auth/logout")).status).toBe(200);
    expect((await alice.get("/api/transactions")).status).toBe(401);
  });
});
describe("Public chart boundary", () => {
  it("isolates the public chart and rejects injected symbols without weakening the app CSP", async () => {
    const chart = await request(instance.app)
      .get("/market-chart")
      .query({ symbol: "BSE:RELIANCE" });
    expect(chart.status).toBe(302);
    const destination = new URL(chart.headers.location);
    expect(destination.origin).toBe("https://www.tradingview-widget.com");
    expect(
      JSON.parse(decodeURIComponent(destination.hash.slice(1))).symbols,
    ).toEqual([["BSE:RELIANCE", "BSE:RELIANCE|1D"]]);
    expect(chart.headers["set-cookie"]).toBeUndefined();
    expect(
      (
        await request(instance.app)
          .get("/market-chart")
          .query({ symbol: "</script><script>alert(1)</script>" })
      ).status,
    ).toBe(400);
    expect(
      (await request(instance.app).get("/api/health")).headers[
        "content-security-policy"
      ],
    ).toMatch(/script-src 'self';/);
  });
});
