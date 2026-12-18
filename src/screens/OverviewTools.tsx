import { useState } from "react";
import { CircleHelp, Pencil, Target } from "lucide-react";
import type {
  Holding,
  InvestmentGoal,
  Portfolio,
  Workspace,
} from "../../shared/types";
import { dataQuality, goalProgress } from "../../shared/insights";
import { api } from "../api";
import { SectorForm } from "./SectorForm";
import { currency, date, ErrorBox, Modal, number, short } from "../ui";

export type Metric = "value" | "cost" | "unrealized" | "realized";
export function ExplainButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className="explain-button"
      title="How is this calculated?"
      aria-label={`Explain ${label}`}
      onClick={onClick}
    >
      <CircleHelp size={16} />
    </button>
  );
}
export function NumberExplanation({
  metric,
  portfolio: p,
  close,
}: {
  metric: Metric;
  portfolio: Portfolio;
  close: () => void;
}) {
  const details = {
    value: [
      "Portfolio value",
      "Remaining shares × saved price, added across open holdings.",
      p.market_value,
    ],
    cost: [
      "Invested capital",
      "Purchase cost and allocated buy fees remaining in your open FIFO lots. This is not your total lifetime deposits.",
      p.cost_basis,
    ],
    unrealized: [
      "Unrealized gain / loss",
      "Portfolio value − remaining purchase cost. This is the gain or loss on shares you still hold.",
      p.unrealized,
    ],
    realized: [
      "Realized gain / loss",
      `Net sale proceeds − matched FIFO purchase cost, for sales from 01 Apr ${p.fy} to 31 Mar ${p.fy + 1}. Fees are included.`,
      p.realized_fy,
    ],
  } as const;
  const [title, formula, value] = details[metric];
  const sales = p.matches.filter(
    (m) => m.sold >= `${p.fy}-04-01` && m.sold < `${p.fy + 1}-04-01`,
  );
  return (
    <Modal
      title={title}
      subtitle="How this number is calculated"
      onClose={close}
      wide
    >
      <p>{formula}</p>
      <strong className="explanation-total">{currency(value)}</strong>
      {metric === "unrealized" && value != null && (
        <p className="calculation-line">
          {currency(p.market_value)} − {currency(p.cost_basis)} ={" "}
          {currency(p.unrealized)}
        </p>
      )}
      {value == null && (
        <p className="info-box">
          A complete total needs a saved price for every holding. Priced
          holdings currently total {currency(p.priced_market_value)}.
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {(metric === "realized"
                ? [
                    "Asset",
                    "Bought",
                    "Sold",
                    "Shares",
                    "FIFO cost",
                    "Net proceeds",
                    "Gain / loss",
                  ]
                : metric === "cost"
                  ? [
                      "Asset",
                      "Lot bought",
                      "Shares remaining",
                      "Cost with fees",
                    ]
                  : [
                      "Asset",
                      "Shares",
                      "Saved price",
                      "Value",
                      ...(metric === "unrealized"
                        ? ["Cost", "Gain / loss"]
                        : []),
                    ]
              ).map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metric === "realized"
              ? sales.map((m) => (
                  <tr key={m.id}>
                    <td>{short(m.symbol)}</td>
                    <td>{date(m.acquired)}</td>
                    <td>{date(m.sold)}</td>
                    <td>{number(Number(m.quantity))}</td>
                    <td>{currency(m.cost_basis)}</td>
                    <td>{currency(m.proceeds)}</td>
                    <td>{currency(m.gain)}</td>
                  </tr>
                ))
              : metric === "cost"
                ? p.holdings.flatMap((h) =>
                    h.lots.map((l) => (
                      <tr key={l.buy_id}>
                        <td>{short(h.symbol)}</td>
                        <td>{date(l.acquired)}</td>
                        <td>{number(l.quantity)}</td>
                        <td>{currency(l.cost_basis)}</td>
                      </tr>
                    )),
                  )
                : p.holdings.map((h) => (
                    <tr key={h.symbol}>
                      <td>{short(h.symbol)}</td>
                      <td>{number(h.quantity)}</td>
                      <td>
                        {h.price ? "₹" + number(Number(h.price.price)) : "—"}
                      </td>
                      <td>{currency(h.market_value)}</td>
                      {metric === "unrealized" && (
                        <>
                          <td>{currency(h.cost_basis)}</td>
                          <td>{currency(h.unrealized)}</td>
                        </>
                      )}
                    </tr>
                  ))}
          </tbody>
        </table>
      </div>
      {metric === "realized" && !sales.length && (
        <p className="muted">No matched sales in this financial year.</p>
      )}
      <p className="fine-print">
        Values come from the same accounting engine as your dashboard.
        Individual rows are rounded to paise. Saved prices can be manual or
        sample prices, not live quotes. All numbers follow the selected
        portfolio filter.
      </p>
    </Modal>
  );
}

import { useLanguage } from "../language";
export function PortfolioTools({
  portfolio,
  workspace,
  active,
  viewAll,
  saved,
  inspect,
}: {
  portfolio: Portfolio;
  workspace: Workspace;
  active: string;
  viewAll: () => void;
  saved: () => Promise<void>;
  inspect: (h: Holding) => void;
}) {
  const rows = dataQuality(portfolio.holdings, workspace.sectors);
  const issues = rows.filter((r) => r.missing || r.review || r.sector);
  const { t } = useLanguage();
  const [review, setReview] = useState(false);
  return (
    <>
      <div className="overview-tools">
        <section className="card overview-tool" id="data-check">
          <div className="card-heading">
            <div>
              <h2>{t("Data quality check", "डेटा की जाँच")}</h2>
              <p>{t("Open holdings in this view", "इस पोर्टफोलियो के शेयर")}</p>
            </div>
            <CircleHelp size={20} />
          </div>
          <div className="quality-counts">
            {[
              [
                t("Missing prices", "कीमत छूटी"),
                rows.filter((r) => r.missing).length,
              ],
              [
                t("Prices to review", "कीमत जाँचें"),
                rows.filter((r) => r.review).length,
              ],
              [
                t("Missing sectors", "सेक्टर छूटा"),
                rows.filter((r) => r.sector).length,
              ],
            ].map(([label, count]) => (
              <div key={label}>
                <b>{count}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <p className="fine-print">
            {t(
              "Review prices over 7 days old, future or invalid dates and saved errors. Sample prices are synthetic.",
              "सात दिन से पुरानी, गलत तारीख या त्रुटि वाली कीमतें जाँचें। सैंपल कीमतें काल्पनिक हैं।",
            )}
          </p>
          {issues.length ? (
            <button className="button small" onClick={() => setReview(true)}>
              {t(
                "Review " +
                  issues.length +
                  " holding" +
                  (issues.length === 1 ? "" : "s"),
                issues.length + " शेयर जाँचें",
              )}
            </button>
          ) : (
            <p className="positive">
              {rows.length
                ? t(
                    "No missing fields or price-date issues found.",
                    "सभी कीमतें और सेक्टर दर्ज हैं।",
                  )
                : "Add a trade to check your data."}
            </p>
          )}
        </section>
        {active === "all" ? (
          <InvestmentGoalCard
            key={JSON.stringify(workspace.goal)}
            goal={workspace.goal ?? null}
            value={portfolio.market_value}
            saved={saved}
          />
        ) : (
          <section className="card overview-tool">
            <h2>{t("Investment goal", "निवेश लक्ष्य")}</h2>
            <p>Your goal tracks the combined value of all portfolios.</p>
            <button className="button small" onClick={viewAll}>
              View all portfolios
            </button>
          </section>
        )}
      </div>
      {review && (
        <Modal
          title="Review your portfolio data"
          subtitle="Fix prices and sectors without leaving this view"
          onClose={() => setReview(false)}
          wide
        >
          {!issues.length ? (
            <p className="positive">All listed issues are resolved.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Holding</th>
                    <th>Price check</th>
                    <th>Sector</th>
                  </tr>
                </thead>
                <tbody>
                  {issues.map((r) => (
                    <tr key={r.holding.symbol}>
                      <td>
                        <b>{short(r.holding.symbol)}</b>
                      </td>
                      <td>
                        {r.missing || r.review ? (
                          <>
                            <span className="table-sub">
                              {r.missing
                                ? "No saved price"
                                : "Check saved price date / source"}
                            </span>
                            <button
                              className="button small"
                              onClick={() => {
                                setReview(false);
                                inspect(r.holding);
                              }}
                            >
                              {r.missing ? "Set price" : "Review price"}
                            </button>
                          </>
                        ) : (
                          "No price-date issue"
                        )}
                      </td>
                      <td>
                        {r.sector ? (
                          <SectorForm symbol={r.holding.symbol} saved={saved} />
                        ) : (
                          workspace.sectors[r.holding.symbol]
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export function InvestmentGoalCard({
  goal,
  value,
  saved,
}: {
  goal: InvestmentGoal | null;
  value: number | null;
  saved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(!goal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const progress = goal ? goalProgress(value, goal.target) : null;
  async function save(next: InvestmentGoal | null) {
    setBusy(true);
    setError("");
    try {
      await api("/goal", {
        method: "PUT",
        body: JSON.stringify({ goal: next }),
      });
      await saved();
      setEditing(!next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card overview-tool">
      <div className="card-heading">
        <div>
          <h2>{t("Investment goal", "निवेश लक्ष्य")}</h2>
          <p>
            {t(
              "Combined saved value of all portfolios",
              "सभी पोर्टफोलियो का कुल मूल्य",
            )}
          </p>
        </div>
        <Target size={21} />
      </div>
      <ErrorBox message={error} />
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void save({
              name: String(data.get("name")).trim(),
              target: String(data.get("target")),
            });
          }}
        >
          <div className="form-grid">
            <label>
              {t("Goal name", "लक्ष्य का नाम")}
              <input
                name="name"
                defaultValue={
                  goal?.name || t("My investment goal", "मेरा निवेश लक्ष्य")
                }
                maxLength={60}
                required
              />
            </label>
            <label>
              {t("Target amount (₹)", "लक्ष्य राशि (₹)")}
              <input
                name="target"
                type="number"
                min="0.01"
                max="999999999999.99"
                step="0.01"
                defaultValue={goal?.target || "500000"}
                required
              />
            </label>
          </div>
          <div className="heading-actions">
            <button className="button primary small" disabled={busy}>
              {t("Save goal", "लक्ष्य सहेजें")}
            </button>
            {goal && (
              <button
                className="button small"
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        goal && (
          <>
            <div className="goal-heading">
              <h3>{goal.name}</h3>
              <button
                className="icon-button"
                aria-label="Edit investment goal"
                onClick={() => setEditing(true)}
              >
                <Pencil size={17} />
              </button>
            </div>
            <p className="goal-values">
              <strong>{currency(value)}</strong> /{" "}
              {currency(Number(goal.target))}
            </p>
            {progress ? (
              <>
                <progress
                  aria-label="Investment goal progress"
                  value={progress.percent}
                  max={100}
                />
                <p>
                  {progress.percent}% {t("reached", "पूरा")} ·{" "}
                  {progress.remaining
                    ? currency(progress.remaining) + t(" remaining", " बाकी")
                    : t(
                        "Target reached at saved prices",
                        "दर्ज कीमतों पर लक्ष्य पूरा हुआ",
                      )}
                </p>
              </>
            ) : (
              <p className="muted">
                Set all missing prices to calculate progress.
              </p>
            )}
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void save(null)}
            >
              {t("Remove goal", "लक्ष्य हटाएँ")}
            </button>
          </>
        )
      )}
      <p className="fine-print">
        {t(
          "Uses saved prices. Your goal is included in JSON backups. Track separate savings in Finances → Goals.",
          "दर्ज कीमतों पर आधारित। लक्ष्य बैकअप में भी रहेगा। अन्य बचत के लिए मेरे वित्त → लक्ष्य खोलें।",
        )}
      </p>
    </section>
  );
}
