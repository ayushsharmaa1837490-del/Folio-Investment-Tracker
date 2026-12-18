import { History, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { AuditEntry } from "../../shared/types";
import { api } from "../api";
import { Empty, ErrorBox, Modal, currency } from "../ui";

import { useLanguage } from "../language";
export function AuditHistory({
  revision,
  saved,
}: {
  revision: number;
  saved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [events, setEvents] = useState<AuditEntry[]>([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  useEffect(() => {
    let alive = true;
    api<AuditEntry[]>("/audit")
      .then((data) => {
        if (alive) setEvents(data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [revision]);
  const undone = new Set(events.map((e) => e.undo_of));
  const pages = Math.max(1, Math.ceil(events.length / 20));
  async function restore() {
    setBusy(true);
    setError("");
    try {
      await api(`/audit/${selected!.id}/undo`, { method: "POST" });
      await saved();
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A RECORD YOU CAN FOLLOW</div>
          <h1>
            {t("Audit history", "बदलाव का इतिहास")}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Review changes across your workspace. Restore a trade without losing
            its history.
          </p>
        </div>
        <History size={30} />
      </div>
      <ErrorBox message={error} />
      <section className="card">
        <div className="card-heading">
          <h2>{t("Workspace activity", "खाते की गतिविधि")}</h2>
          <span className="badge">{events.length} events</span>
        </div>
        {loading ? (
          <p className="loading">Loading activity…</p>
        ) : !events.length ? (
          <Empty
            title="Your change history starts here"
            text="New changes will appear here. Older transactions remain available in your ledger."
          />
        ) : (
          events.slice((page - 1) * 20, page * 20).map((event) => (
            <div className="audit-row" key={event.id}>
              <span className="audit-icon">
                <History size={18} />
              </span>
              <div>
                <b>{event.action.replaceAll("_", " ")}</b>
                <p>{event.detail}</p>
                <small>{new Date(event.at).toLocaleString("en-IN")}</small>
              </div>
              <button
                className="button small"
                onClick={() => {
                  setSelected(event);
                  setError("");
                }}
              >
                {undone.has(event.id) ? "Undone · details" : "View details"}
              </button>
            </div>
          ))
        )}
        <div className="pagination">
          <span>
            Page {page} of {pages}
          </span>
          <div>
            <button
              className="button small"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              className="button small"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
      {selected && (
        <Modal
          title={selected.action.replaceAll("_", " ")}
          subtitle={selected.detail}
          onClose={() => setSelected(null)}
          wide
        >
          <p className="fine-print">
            {new Date(selected.at).toLocaleString("en-IN")} · Event{" "}
            {selected.id}
          </p>
          <div className="audit-changes">
            {selected.changes.map((c, i) => (
              <div className="audit-change" key={i}>
                {(["before", "after"] as const).map((side) => (
                  <div key={side}>
                    <span className="eyebrow">{side}</span>
                    {c[side] ? (
                      <>
                        <b>
                          {c[side]!.type} {c[side]!.quantity} {c[side]!.symbol}
                        </b>
                        <p>
                          {c[side]!.trade_date} ·{" "}
                          {currency(Number(c[side]!.price))} per share
                        </p>
                        <small>
                          Fees {currency(Number(c[side]!.fees))} · Portfolio{" "}
                          {c[side]!.portfolio_id || "main"}
                        </small>
                        <p>{c[side]!.notes}</p>
                      </>
                    ) : (
                      <p>No transaction</p>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <ErrorBox message={error} />
          {selected.changes.length > 0 && !undone.has(selected.id) && (
            <>
              <p className="info-box">
                Undo restores the before values and recalculates the full
                ledger. It is rejected if later changes conflict or cause an
                oversell.
              </p>
              <button
                className="button primary full"
                disabled={busy}
                onClick={restore}
              >
                <Undo2 size={17} />
                {busy
                  ? "Checking ledger…"
                  : `Undo ${selected.changes.length} transaction change(s)`}
              </button>
            </>
          )}
          {undone.has(selected.id) && (
            <p className="info-box">
              This event has already been undone. Its original history is
              retained.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
