import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";

const instance = createApp({
  dataDir: mkdtempSync(join(tmpdir(), "folio-features-")),
});
const alice = request.agent(instance.app);
const bob = request.agent(instance.app);
const trade = {
  symbol: "TCS.BSE",
  type: "BUY",
  quantity: "10",
  price: "100",
  fees: "0",
  trade_date: "2024-01-01",
};
let account = "",
  original = "",
  sale = "",
  importedEvent = "";
beforeAll(async () => {
  await alice.post("/api/auth/register").send({
    email: "features@example.com",
    password: "TestingPass!123",
    name: "Feature tester",
  });
  await bob.post("/api/auth/register").send({
    email: "restore@example.com",
    password: "TestingPass!123",
    name: "Restore tester",
  });
});
afterAll(() => instance.db?.close());
describe("Workspace upgrades", { concurrent: false }, () => {
  it("opens a legacy-shaped workspace with safe defaults", async () => {
    const w = await alice.get("/api/workspace");
    expect(w.body.accounts[0].id).toBe("main");
    expect(w.body.policies[0].effective_from).toBe("1900-01-01");
  });
  it("isolates FIFO by portfolio and consolidates only after matching", async () => {
    account = (
      await alice
        .post("/api/accounts")
        .send({ name: "Second broker", broker: "Demo broker" })
    ).body.id;
    original = (await alice.post("/api/transactions").send(trade)).body.id;
    expect(
      (
        await alice.post("/api/transactions").send({
          ...trade,
          portfolio_id: account,
          type: "SELL",
          quantity: "1",
        })
      ).status,
    ).toBe(400);
    await alice
      .post("/api/transactions")
      .send({ ...trade, portfolio_id: account, price: "200" });
    const r = await alice.post("/api/transactions").send({
      ...trade,
      portfolio_id: account,
      type: "SELL",
      price: "250",
      quantity: "4",
      trade_date: "2025-04-01",
    });
    sale = r.body.id;
    const p = (await alice.get("/api/portfolio/summary")).body;
    expect(p.realized).toBe(200);
    expect(p.holdings[0].cost_basis).toBe(2200);
    expect(p.holdings[0].quantity).toBe(16);
    const scoped = (
      await alice.get(`/api/portfolio/summary?portfolio_id=${account}`)
    ).body;
    expect(scoped.cost_basis).toBe(1200);
    expect(scoped.realized).toBe(200);
    expect(
      (await alice.get("/api/transactions?portfolio_id=main")).body,
    ).toHaveLength(1);
    expect(
      (await bob.get(`/api/portfolio/summary?portfolio_id=${account}`)).status,
    ).toBe(404);
  });
  it("rejects unowned portfolio writes and retains existing data", async () => {
    expect(
      (
        await bob
          .post("/api/transactions")
          .send({ ...trade, portfolio_id: account })
      ).status,
    ).toBe(404);
    expect(
      (
        await alice
          .put(`/api/transactions/${original}`)
          .send({ ...trade, portfolio_id: "missing" })
      ).status,
    ).toBe(404);
  });
  it("selects policy versions by sale date, including the effective-day boundary", async () => {
    const before = (await alice.get("/api/reports/gains?fy=2025")).body;
    expect(before.matches[0].term).toBe("LTCG");
    await alice.post("/api/policies").send({
      name: "New version",
      effective_from: "2025-04-02",
      long_term_days: 700,
      notes: "Test threshold only",
    });
    expect(
      (await alice.get("/api/reports/gains?fy=2025")).body.matches[0].term,
    ).toBe("LTCG");
    const changed = await alice.post("/api/policies").send({
      name: "Effective on sale",
      effective_from: "2025-04-01",
      long_term_days: 700,
      notes: "Explicit test assumption",
    });
    const after = (await alice.get("/api/reports/gains?fy=2025")).body;
    expect(after.matches[0].term).toBe("STCG");
    expect(after.matches[0].policy_id).toBe(changed.body.id);
    expect(after.total).toBe(before.total);
  });
  it("previews mapped quoted CSV, commits once and detects equivalent numeric duplicates", async () => {
    const input = {
      portfolio_id: account,
      csv: 'Ticker,Side,Shares,Rate,Date,Remark\r\nINFY.BSE,buy,10.00,100,2024-05-01,"Broker, purchase"\r\nINFY.BSE,sell,2,150,2025-04-01,"Sale\nnotes"',
      mapping: {
        symbol: "Ticker",
        type: "Side",
        quantity: "Shares",
        price: "Rate",
        trade_date: "Date",
        notes: "Remark",
      },
    };
    const preview = await alice.post("/api/import/preview").send(input);
    expect(preview.status).toBe(200);
    expect(preview.body.ready).toBe(2);
    expect(preview.body.rows[0].trade.notes).toBe("Broker, purchase");
    const commit = await alice
      .post("/api/import/commit")
      .send({ ...input, revision: preview.body.revision });
    expect(commit.status).toBe(201);
    expect(commit.body.imported).toBe(2);
    const repeated = await alice
      .post("/api/import/preview")
      .send({ ...input, csv: input.csv.replace("10.00", "10") });
    expect(repeated.body.duplicates).toBe(2);
    expect(repeated.body.ready).toBe(0);
    const keep = await alice
      .post("/api/import/preview")
      .send({ ...input, skip_duplicates: false });
    expect(keep.body.ready).toBe(2);
    expect(
      (
        await alice
          .post("/api/import/commit")
          .send({ ...input, revision: preview.body.revision })
      ).status,
    ).toBe(409);
    importedEvent = (await alice.get("/api/audit")).body.find(
      (e: any) => e.action === "CSV_IMPORT",
    ).id;
  });
  it("rejects invalid CSV atomically and detects oversells before import", async () => {
    const csv =
      "symbol,type,quantity,price,trade_date\nBAD.BSE,BUY,0,1,2025-01-01\nBAD.BSE,SELL,1,1,2025-02-01";
    const preview = await alice.post("/api/import/preview").send({ csv });
    expect(preview.body.rows[0].error).toContain("quantity");
    expect(preview.body.error).toContain("insufficient shares");
    expect(
      (
        await alice
          .post("/api/import/commit")
          .send({ csv, revision: preview.body.revision })
      ).status,
    ).toBe(400);
    expect(
      (await alice.get("/api/transactions?symbol=BAD.BSE")).body,
    ).toHaveLength(0);
    expect(
      (
        await alice
          .post("/api/import/preview")
          .send({ csv: "symbol,symbol\nA,B" })
      ).status,
    ).toBe(400);
    expect(
      (
        await alice.post("/api/import/preview").send({
          csv:
            "symbol,type,quantity,price,trade_date\n" +
            Array(51).fill("TCS.BSE,BUY,1,1,2025-01-01").join("\n"),
        })
      ).status,
    ).toBe(400);
  });
  it("undoes an entire import while retaining its audit entry and prevents repeat undo", async () => {
    expect((await bob.post(`/api/audit/${importedEvent}/undo`)).status).toBe(
      400,
    );
    expect((await alice.post(`/api/audit/${importedEvent}/undo`)).status).toBe(
      200,
    );
    expect(
      (await alice.get("/api/transactions?symbol=INFY.BSE")).body,
    ).toHaveLength(0);
    const events = (await alice.get("/api/audit")).body;
    expect(events.some((e: any) => e.id === importedEvent)).toBe(true);
    expect(events.some((e: any) => e.undo_of === importedEvent)).toBe(true);
    expect((await alice.post(`/api/audit/${importedEvent}/undo`)).status).toBe(
      409,
    );
  });
  it("blocks undo when later edits conflict, and restores a deleted trade", async () => {
    const creation = (await alice.get("/api/audit")).body.find(
      (e: any) =>
        e.action === "TRADE_CREATED" && e.changes[0].after.id === original,
    );
    await alice
      .put(`/api/transactions/${original}`)
      .send({ ...trade, price: "120" });
    expect((await alice.post(`/api/audit/${creation.id}/undo`)).status).toBe(
      409,
    );
    expect((await alice.delete(`/api/transactions/${original}`)).status).toBe(
      204,
    );
    const deletion = (await alice.get("/api/audit")).body.find(
      (e: any) => e.action === "TRADE_DELETED",
    );
    expect((await alice.post(`/api/audit/${deletion.id}/undo`)).status).toBe(
      200,
    );
    expect((await alice.get(`/api/transactions/${original}`)).body.price).toBe(
      "120",
    );
  });
  it("rejects undo of a purchase consumed by a later sale", async () => {
    const creation = (await alice.get("/api/audit")).body.find(
      (e: any) =>
        e.action === "TRADE_CREATED" &&
        e.changes[0].after.portfolio_id === account &&
        e.changes[0].after.type === "BUY",
    );
    expect((await alice.post(`/api/audit/${creation.id}/undo`)).status).toBe(
      400,
    );
    expect((await alice.get(`/api/transactions/${sale}`)).status).toBe(200);
  });
  it("saves sector classifications and exports scoped PDF and CSV reports", async () => {
    expect(
      (await alice.put("/api/sectors/TCS.BSE").send({ sector: "Technology" }))
        .status,
    ).toBe(200);
    expect((await alice.get("/api/workspace")).body.sectors["TCS.BSE"]).toBe(
      "Technology",
    );
    const csv = await alice.get(
      `/api/reports/gains/export?fy=2025&portfolio_id=${account}`,
    );
    expect(csv.text).toContain("Second broker");
    expect(csv.text).toContain("Effective on sale");
    const pdf = await alice.get(
      `/api/reports/gains/export?fy=2025&format=pdf&portfolio_id=${account}`,
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdf.body.length).toBeGreaterThan(1000);
  });
  it("saves an isolated goal, validates amounts and advances the backup revision", async () => {
    const before = (await alice.get("/api/workspace")).body;
    const goal = { name: "Competition fund", target: "500000.25" };
    expect((await alice.put("/api/goal").send({ goal })).status).toBe(200);
    const saved = (await alice.get("/api/workspace")).body;
    expect(saved.goal).toEqual(goal);
    expect(saved.revision).toBe(before.revision + 1);
    expect(saved.transaction_count).toBe(3);
    expect((await bob.get("/api/workspace")).body.goal).toBeNull();
    expect((await alice.get("/api/profile")).body.uid).not.toBe(
      (await bob.get("/api/profile")).body.uid,
    );
    for (const target of [
      "0",
      "-1",
      "10.001",
      "Infinity",
      "1000000000000",
      "1e3",
    ]) {
      expect(
        (await alice.put("/api/goal").send({ goal: { ...goal, target } }))
          .status,
      ).toBe(400);
    }
    expect((await alice.get("/api/workspace")).body.revision).toBe(
      saved.revision,
    );
    expect((await alice.put("/api/goal").send({ goal: null })).status).toBe(
      200,
    );
    expect((await alice.get("/api/workspace")).body.goal).toBeNull();
    await alice.put("/api/goal").send({ goal });
  });
  it("round-trips a backup to an empty account without credentials or mutable audit history", async () => {
    const backup = (await alice.get("/api/backup")).body;
    expect(backup.format).toBe("folio-v2");
    expect(backup.goal.target).toBe("500000.25");
    expect(backup.revision).toBe(
      (await alice.get("/api/workspace")).body.revision,
    );
    expect(backup.profile).toBeUndefined();
    expect(backup.audit).toBeUndefined();
    expect(backup.password).toBeUndefined();
    expect((await alice.post("/api/backup/restore").send(backup)).status).toBe(
      409,
    );
    const corrupt = structuredClone(backup);
    corrupt.transactions[0].portfolio_id = "unknown";
    expect((await bob.post("/api/backup/restore").send(corrupt)).status).toBe(
      404,
    );
    expect((await bob.get("/api/transactions")).body).toHaveLength(0);
    expect((await bob.post("/api/backup/restore").send(backup)).status).toBe(
      200,
    );
    const a = (await alice.get("/api/portfolio/summary")).body;
    const b = (await bob.get("/api/portfolio/summary")).body;
    expect(b.cost_basis).toBe(a.cost_basis);
    expect(b.realized).toBe(a.realized);
    expect((await bob.get("/api/workspace")).body.goal).toEqual(backup.goal);
    expect((await bob.get("/api/audit")).body[0].action).toBe(
      "BACKUP_RESTORED",
    );
  });
  it("isolates dated valuations and savings in the local repository", async () => {
    const records = [
      {
        kind: "goal",
        name: "Course",
        saved: "1250.30",
        amount: "7500",
        id: crypto.randomUUID(),
      },
    ];
    const { body: ws } = await alice.get("/api/workspace");
    await alice
      .put("/api/records")
      .send({ records, revision: ws.revision })
      .expect(200);
    await alice
      .put("/api/records")
      .send({ records: [], revision: ws.revision })
      .expect(409);
    expect((await alice.get("/api/backup")).body.records).toEqual(records);
    expect((await bob.get("/api/workspace")).body.records).toEqual([]);
    await request(instance.app).get("/api/history?date=2024-01-01").expect(401);
    const { body: past } = await alice
      .get("/api/history?date=2024-01-01")
      .expect(200);
    expect(past.holdings.length).toBeGreaterThan(0);
    await alice
      .put("/api/history")
      .send({
        symbol: past.holdings[0].symbol,
        price: "108.25",
        date: "2024-01-01",
        revision: ws.revision + 1,
      })
      .expect(200);
    expect(
      (await alice.get("/api/history?date=2024-01-01")).body.holdings[0].price
        .price,
    ).toBe("108.25");
    expect(
      (await bob.get("/api/history?date=2024-01-01")).body.holdings[0].price,
    ).toBeNull();
  });
});
