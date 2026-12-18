import { parse } from "csv-parse/sync";
import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  ImportPreview,
  ImportRow,
  State,
  Transaction,
} from "../shared/types.js";
import { calculate, DomainError, transactionSchema } from "./engine.js";
import { assertAccount } from "./workspace.js";

export const importSchema = z.object({
  csv: z.string().min(1).max(150000),
  portfolio_id: z.string().default("main"),
  mapping: z.record(z.string(), z.string()).default({}),
  skip_duplicates: z.boolean().default(true),
  revision: z.number().int().optional(),
});
export type ImportInput = z.infer<typeof importSchema>;
const fields = [
  "symbol",
  "type",
  "quantity",
  "price",
  "fees",
  "trade_date",
  "notes",
];

// Ignore formatting differences (10 and 10.00) when detecting possible repeats.
function fingerprint(t: ImportRow["trade"]) {
  if (!t) return "";
  return JSON.stringify([
    t.portfolio_id || "main",
    t.symbol,
    t.type,
    t.trade_date,
    ...[t.quantity, t.price, t.fees].map((v) => new Decimal(v).toString()),
  ]);
}

export function newTrades(state: State, rows: ImportRow[]): Transaction[] {
  const now = new Date().toISOString();
  const sequence = Math.max(0, ...state.transactions.map((t) => t.sequence));
  return rows.map((r, i) => ({
    ...r.trade!,
    id: randomUUID(),
    created_at: now,
    updated_at: now,
    sequence: sequence + i + 1,
  }));
}

export function previewImport(state: State, input: ImportInput): ImportPreview {
  assertAccount(state, input.portfolio_id);
  let records: Record<string, string>[];
  try {
    records = parse(input.csv, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      columns(headers: string[]) {
        const normalized = headers.map((h) => h.trim());
        if (new Set(normalized).size !== normalized.length)
          throw new Error("Duplicate column names.");
        return normalized;
      },
      max_record_size: 10000,
    });
  } catch {
    throw new DomainError(
      "CSV_FORMAT",
      "Invalid CSV. Check quotes, duplicate headers and the number of columns.",
    );
  }
  if (!records.length || records.length > 50)
    throw new DomainError(
      "CSV_SIZE",
      "Import between 1 and 50 trades at a time.",
    );
  const seen = new Set(state.transactions.map(fingerprint));
  const rows: ImportRow[] = records.map((record, i) => {
    const values = Object.fromEntries(
      fields.map((field) => [field, record[input.mapping[field] || field]]),
    );
    values.type = values.type?.toUpperCase();
    const parsed = transactionSchema.safeParse({
      ...values,
      portfolio_id: input.portfolio_id,
      fees: values.fees || "0",
      notes: values.notes || "",
    });
    if (!parsed.success)
      return {
        row: i + 2,
        duplicate: false,
        error: parsed.error.issues
          .map((e) => `${e.path.join(".")}: ${e.message}`)
          .join("; "),
      };
    const key = fingerprint(parsed.data);
    const duplicate = seen.has(key);
    seen.add(key);
    return { row: i + 2, trade: parsed.data, duplicate };
  });
  const accepted = rows.filter(
    (r) => r.trade && (!r.duplicate || !input.skip_duplicates),
  );
  let error: string | undefined;
  try {
    if (state.transactions.length + accepted.length > 10000)
      throw new DomainError(
        "LEDGER_LIMIT",
        "Maximum 10,000 trades per workspace.",
      );
    calculate({
      ...state,
      transactions: [...state.transactions, ...newTrades(state, accepted)],
    });
  } catch (e) {
    error = (e as Error).message;
  }
  return {
    rows,
    revision: state.revision,
    ready: accepted.length,
    duplicates: rows.filter((r) => r.duplicate).length,
    error,
  };
}
