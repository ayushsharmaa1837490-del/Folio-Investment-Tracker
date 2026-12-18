import { randomUUID } from "node:crypto";
import type { State } from "../shared/types.js";
import { fiscalYear } from "./engine.js";
export function seedDemo(state: State): State {
  const fy = fiscalYear();
  const year = fy - 1;
  const now = new Date().toISOString();
  const rows: [string, "BUY" | "SELL", number, number, string, number][] = [
    ["RELIANCE.BSE", "BUY", 60, 1240, `${year}-01-10`, 80],
    ["TCS.BSE", "BUY", 24, 3420, `${year}-02-12`, 90],
    ["HDFCBANK.BSE", "BUY", 50, 1630, `${year}-03-05`, 70],
    ["INFY.BSE", "BUY", 40, 1745, `${year}-05-18`, 60],
    ["RELIANCE.BSE", "BUY", 30, 1320, `${year}-07-22`, 40],
    ["ITC.BSE", "BUY", 120, 412, `${year}-09-08`, 45],
    ["TCS.BSE", "BUY", 12, 3580, `${year}-11-14`, 50],
    ["TATAMOTORS.BSE", "BUY", 45, 720, `${fy}-01-12`, 45],
    ["RELIANCE.BSE", "SELL", 70, 1460, `${fy}-04-06`, 120],
    ["INFY.BSE", "SELL", 15, 1630, `${fy}-04-08`, 45],
    ["TCS.BSE", "SELL", 8, 3790, `${fy}-04-10`, 50],
    ["ITC.BSE", "BUY", 40, 435, `${fy}-04-12`, 20],
  ];
  const cutoff = now.slice(0, 10);
  const transactions = rows
    .filter((r) => r[4] <= cutoff)
    .map(([symbol, type, quantity, price, trade_date, fees], i) => ({
      id: randomUUID(),
      symbol,
      type,
      quantity: String(quantity),
      price: String(price),
      trade_date,
      fees: String(fees),
      notes: "Synthetic demonstration transaction",
      created_at: now,
      updated_at: now,
      sequence: i + 1,
    }));
  const fixtures: Record<string, number> = {
    "RELIANCE.BSE": 1515,
    "TCS.BSE": 3842,
    "HDFCBANK.BSE": 1785,
    "INFY.BSE": 1582,
    "ITC.BSE": 461,
    "TATAMOTORS.BSE": 682,
  };
  return {
    ...state,
    demo: true,
    historyPrices: [
      {
        symbol: "RELIANCE.BSE",
        date: year + "-03-31",
        price: "1305",
        source: "DEMO",
      },
      {
        symbol: "TCS.BSE",
        date: year + "-03-31",
        price: "3500",
        source: "DEMO",
      },
      {
        symbol: "HDFCBANK.BSE",
        date: year + "-03-31",
        price: "1680",
        source: "DEMO",
      },
    ],
    sectors: {
      ...state.sectors,
      "TCS.BSE": "Technology",
      "INFY.BSE": "Technology",
      "HDFCBANK.BSE": "Financial services",
      "RELIANCE.BSE": "Energy",
      "ITC.BSE": "Consumer goods",
      "TATAMOTORS.BSE": "Automotive",
    },
    transactions,
    prices: Object.fromEntries(
      Object.entries(fixtures).map(([symbol, price]) => [
        symbol,
        {
          symbol,
          price: String(price),
          currency: "INR" as const,
          source: "DEMO" as const,
          as_of: now,
          fetched_at: now,
        },
      ]),
    ),
  };
}
