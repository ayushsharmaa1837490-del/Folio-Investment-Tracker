import Decimal from "decimal.js";
import type { Holding } from "./types";

const WEEK = 7 * 86400000;
export type BackupReceipt = { revision: number; at: string };

export function dataQuality(
  holdings: Holding[],
  sectors: Record<string, string>,
  now = Date.now(),
) {
  return holdings.map((holding) => {
    const missing = !holding.price || holding.market_value == null;
    const timestamp = Date.parse(holding.price?.as_of || "");
    return {
      holding,
      missing,
      review:
        !missing &&
        (!!holding.price?.error ||
          !Number.isFinite(timestamp) ||
          timestamp > now ||
          now - timestamp > WEEK),
      sector:
        !sectors[holding.symbol]?.trim() ||
        sectors[holding.symbol].trim().toLowerCase() === "unclassified",
    };
  });
}

export function goalProgress(value: number | null, target: string) {
  if (
    value == null ||
    !Number.isFinite(value) ||
    value < 0 ||
    !/^\d{1,12}(\.\d{1,2})?$/.test(target) ||
    Number(target) <= 0
  )
    return null;
  const amount = new Decimal(target);
  const reached = amount.lte(value);
  return {
    percent: reached
      ? 100
      : Math.min(
          99.9,
          new Decimal(value).div(amount).mul(100).toDecimalPlaces(1).toNumber(),
        ),
    remaining: Decimal.max(0, amount.sub(value)).toDecimalPlaces(2).toNumber(),
  };
}

export function backupStatus(
  revision: number,
  receipt?: BackupReceipt,
  now = Date.now(),
) {
  const valid =
    receipt &&
    Number.isInteger(receipt.revision) &&
    receipt.revision >= 0 &&
    receipt.revision <= revision &&
    Number.isFinite(Date.parse(receipt.at)) &&
    Date.parse(receipt.at) <= now;
  return {
    changes: valid ? revision - receipt.revision : null,
    overdue:
      !valid ||
      revision !== receipt.revision ||
      now - Date.parse(receipt.at) >= WEEK,
  };
}
