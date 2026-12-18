import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { State, TaxPolicy, TradeChange } from "../shared/types.js";
import { DomainError } from "./engine.js";

// Defaults let older saved portfolios open without a destructive migration.
export function normalize(state: State): State {
  state.accounts ??= [{ id: "main", name: "Main portfolio", broker: "" }];
  state.policies ??= [
    {
      id: "initial",
      name: "Initial holding policy",
      effective_from: "1900-01-01",
      long_term_days: state.profile.long_term_days,
      notes:
        "User-configured day threshold. No asset-specific tax law or tax rates applied.",
      created_at: state.profile.created_at,
    },
  ];
  state.sectors ??= {};
  state.audit ??= [];
  return state;
}

export function assertAccount(state: State, id: string) {
  if (!normalize(state).accounts!.some((a) => a.id === id))
    throw new DomainError(
      "ACCOUNT_NOT_FOUND",
      "Choose an existing portfolio.",
      404,
    );
}

export function scoped(state: State, id: unknown): State {
  normalize(state);
  if (id == null || id === "" || id === "all") return state;
  if (typeof id !== "string")
    throw new DomainError("ACCOUNT_FILTER", "Choose one portfolio.");
  assertAccount(state, id);
  return {
    ...state,
    accounts: state.accounts!.filter((a) => a.id === id),
    transactions: state.transactions.filter(
      (t) => (t.portfolio_id || "main") === id,
    ),
  };
}

export function policyAt(state: State, date: string): TaxPolicy {
  const policies = normalize(state).policies!;
  // Later appended versions win when two versions have the same effective date.
  return policies
    .filter((p) => p.effective_from <= date)
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from))
    .at(-1)!;
}

export function audit(
  state: State,
  action: string,
  detail: string,
  changes: TradeChange[] = [],
  undo_of?: string,
) {
  normalize(state).audit!.push({
    id: randomUUID(),
    action,
    detail,
    changes: structuredClone(changes),
    at: new Date().toISOString(),
    ...(undo_of ? { undo_of } : {}),
  });
}

export function undo(state: State, id: string) {
  normalize(state);
  const entry = state.audit!.find((e) => e.id === id);
  if (!entry?.changes.length)
    throw new DomainError(
      "NOT_UNDOABLE",
      "This event has no transaction changes to undo.",
    );
  if (state.audit!.some((e) => e.undo_of === id))
    throw new DomainError(
      "ALREADY_UNDONE",
      "This event was already undone.",
      409,
    );
  for (const change of entry.changes) {
    const current = state.transactions.find(
      (t) => t.id === (change.after || change.before)!.id,
    );
    if (!isDeepStrictEqual(current, change.after))
      throw new DomainError(
        "UNDO_CONFLICT",
        "A transaction changed after this event. Undo the newer changes first.",
        409,
      );
  }
  const changes: TradeChange[] = [];
  for (const change of entry.changes) {
    const id = (change.after || change.before)!.id;
    state.transactions = state.transactions.filter((t) => t.id !== id);
    if (change.before) state.transactions.push(structuredClone(change.before));
    changes.push({ before: change.after, after: change.before });
  }
  audit(
    state,
    "UNDO",
    `Undid ${entry.action.toLowerCase()}: ${entry.detail}`,
    changes,
    id,
  );
}
