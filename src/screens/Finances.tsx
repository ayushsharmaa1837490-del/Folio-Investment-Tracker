import { useState, useEffect } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { MoneyRecord, Workspace, Portfolio } from "../../shared/types";
import { balances, sum } from "../../shared/finance";
import { goalProgress } from "../../shared/insights";
import { api } from "../api";
import { currency, date, ErrorBox, isoToday } from "../ui";
import { useLanguage } from "../language";

export default function Finances({
  portfolio: p,
  workspace: w,
  active,
  saved,
  viewAll,
  focus,
}: {
  focus: string;
  portfolio: Portfolio;
  workspace: Workspace;
  active: string;
  saved: () => Promise<void>;
  viewAll: () => void;
}) {
  const { t, label } = useLanguage();
  const all = w.records || [];
  const kind = all.find((r) => r.id === focus)?.kind;
  const [tab, choose] = useState(
    !kind || kind === "dividend"
      ? "Dividends"
      : kind === "goal"
        ? "Goals"
        : "Net worth",
  );
  useEffect(() => {
    if (focus)
      document
        .getElementById("entry-" + focus)
        ?.scrollIntoView?.({ block: "center" });
  }, [focus, active]);
  const [editing, edit] = useState<MoneyRecord>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    edit(undefined);
    setError("");
  }, [active]);
  const payments = tab === "Dividends",
    goals = tab === "Goals";
  const rows = all.filter((r) =>
    payments
      ? r.kind === "dividend" && (active === "all" || r.portfolio_id === active)
      : goals
        ? r.kind === "goal"
        : r.kind === "asset" || r.kind === "debt",
  );
  const { assets, debts, worth, income } = balances(
    all,
    p.market_value,
    active,
  );
  const groups = new Map<string, string[]>();
  if (payments)
    for (const row of rows)
      if (row.kind === "dividend") {
        const y = row.date.slice(0, 4);
        if (!groups.has(y)) groups.set(y, []);
        groups.get(y)!.push(row.amount);
      }
  async function store(records: MoneyRecord[]) {
    setError("");
    setBusy(true);
    try {
      await api("/records", {
        method: "PUT",
        body: JSON.stringify({ revision: w.revision, records }),
      });
      edit(undefined);
      await saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const total = (name: string, value: number | null) => (
    <div>
      {name}
      <b>{currency(value)}</b>
    </div>
  );
  const money = {
    type: "number",
    required: true,
    min: "0.01",
    max: "999999999999.99",
    step: "0.01",
  };
  const heading = payments
    ? t("Dividends received", "प्राप्त लाभांश")
    : goals
      ? t("Savings goals", "बचत के लक्ष्य")
      : t("Personal net worth", "शुद्ध संपत्ति");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{label("Finances")}</div>
          <h1>{heading}</h1>
        </div>
        <div className="heading-actions">
          {["Dividends", "Goals", "Net worth"].map((s) => (
            <button
              key={s}
              disabled={busy}
              className={"button " + (tab === s ? "primary" : "")}
              onClick={() => {
                choose(s);
                edit(undefined);
                setError("");
              }}
            >
              {label(s)}
            </button>
          ))}
        </div>
      </div>
      {!payments && active !== "all" ? (
        <div className="card panel4">
          <p>
            {t(
              "This section covers all portfolios.",
              "यह अनुभाग सभी पोर्टफोलियो के लिए है।",
            )}
          </p>
          <button className="button primary" onClick={viewAll}>
            {label("All portfolios")}
          </button>
        </div>
      ) : (
        <section className="card panel4">
          {payments ? (
            <>
              <h2>
                {t("All recorded dividends", "कुल लाभांश")} · {currency(income)}
              </h2>
              <div className="chips4">
                {[...groups]
                  .sort(([a], [b]) => b.localeCompare(a))
                  .map(([y, amounts]) => (
                    <b key={y}>
                      {y} · {currency(sum(amounts))}
                    </b>
                  ))}
              </div>
              <p>
                {t(
                  "Record cash received. Dividend income is separate from FIFO sales and cash balances.",
                  "प्राप्त रकम दर्ज करें। यह FIFO की बिक्री और नकद शेष से अलग है।",
                )}
              </p>
            </>
          ) : goals ? (
            <>
              <h2>
                {t("Track each target separately", "हर लक्ष्य की प्रगति देखें")}
              </h2>
              <p>
                {t(
                  "Enter the amount already saved. The main portfolio goal stays on Overview. Goals do not add to net worth.",
                  "अभी तक बचाई गई रकम भरें। मुख्य लक्ष्य डैशबोर्ड पर है। लक्ष्य शुद्ध संपत्ति में दोबारा नहीं जुड़ते।",
                )}
              </p>
            </>
          ) : (
            <>
              <h2>
                {label("Net worth")} · {currency(worth)}
              </h2>
              <div className="stats4">
                {total(t("Investments", "निवेश"), p.market_value)}
                {total(t("Other assets", "अन्य संपत्ति"), assets)}
                {total(t("Liabilities", "देनदारी"), debts)}
              </div>
              <p>
                {worth === null
                  ? t(
                      "Enter missing share prices to calculate net worth.",
                      "शुद्ध संपत्ति के लिए छूटी कीमतें जोड़ें।",
                    )
                  : t(
                      "Investments plus other assets minus liabilities. Enter only balances outside Folio holdings.",
                      "निवेश और अन्य संपत्ति का योग, घटा देनदारी। जो पहले से शेयर में दर्ज है उसे दोबारा न जोड़ें।",
                    )}
              </p>
            </>
          )}
          <form
            className="fields4"
            key={tab + (editing?.id || "") + w.revision}
            onSubmit={(e) => {
              e.preventDefault();
              const fields = Object.fromEntries(
                new FormData(e.currentTarget),
              ) as Record<string, string>;
              const row = {
                id: editing?.id || crypto.randomUUID(),
                kind: payments ? "dividend" : "goal",
                ...fields,
              } as MoneyRecord;
              void store(
                editing
                  ? all.map((r) => (r.id === editing.id ? row : r))
                  : [...all, row],
              );
            }}
          >
            {payments ? (
              <>
                <label>
                  {t("Portfolio", "पोर्टफोलियो")}
                  <select
                    name="portfolio_id"
                    defaultValue={
                      editing?.kind === "dividend"
                        ? editing.portfolio_id
                        : active === "all"
                          ? w.accounts[0].id
                          : active
                    }
                  >
                    {w.accounts
                      .filter((a) => active === "all" || a.id === active)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {t("Symbol", "शेयर")}
                  <input
                    name="symbol"
                    required
                    maxLength={20}
                    placeholder="TCS.BSE"
                    defaultValue={
                      editing?.kind === "dividend" ? editing.symbol : ""
                    }
                    list="income-symbols"
                  />
                </label>
                <datalist id="income-symbols">
                  {p.holdings.map((h) => (
                    <option key={h.symbol}>{h.symbol}</option>
                  ))}
                </datalist>
                <label>
                  {t("Payment date", "प्राप्ति की तारीख")}
                  <input
                    name="date"
                    type="date"
                    required
                    max={isoToday()}
                    defaultValue={
                      editing?.kind === "dividend" ? editing.date : isoToday()
                    }
                  />
                </label>
              </>
            ) : (
              <>
                {!goals && (
                  <label>
                    {t("Type", "प्रकार")}
                    <select name="kind" defaultValue={editing?.kind || "asset"}>
                      <option value="asset">{t("Asset", "संपत्ति")}</option>
                      <option value="debt">{t("Liability", "देनदारी")}</option>
                    </select>
                  </label>
                )}
                <label>
                  {t("Name", "नाम")}
                  <input
                    name="name"
                    maxLength={60}
                    required
                    defaultValue={
                      editing && "name" in editing ? editing.name : ""
                    }
                  />
                </label>
              </>
            )}
            <label>
              {goals
                ? t("Target (₹)", "लक्ष्य (₹)")
                : t("Amount (₹)", "राशि (₹)")}
              <input {...money} name="amount" defaultValue={editing?.amount} />
            </label>
            {goals && (
              <label>
                {t("Already saved (₹)", "अब तक बचत (₹)")}
                <input
                  {...money}
                  min={0}
                  name="saved"
                  defaultValue={editing?.kind === "goal" ? editing.saved : "0"}
                />
              </label>
            )}
            <button className="button primary" disabled={busy}>
              {editing
                ? t("Save changes", "सहेजें")
                : t("Add record", "जोड़ें")}
            </button>
            {editing && (
              <button
                type="button"
                className="button"
                onClick={() => edit(undefined)}
              >
                {t("Cancel", "रद्द करें")}
              </button>
            )}
          </form>
          <ErrorBox message={error} />
          {!rows.length && (
            <p>
              {t(
                "Add your first record above.",
                "अपना पहला रिकॉर्ड ऊपर जोड़ें।",
              )}
            </p>
          )}
          {rows.map((r) => {
            const goal =
              r.kind === "goal" ? goalProgress(+r.saved, r.amount) : null;
            const title = r.kind === "dividend" ? r.symbol : r.name;
            return (
              <article
                id={"entry-" + r.id}
                className={"line4" + (focus === r.id ? " highlight4" : "")}
                key={r.id}
              >
                <div>
                  <b>{title}</b>
                  <p>
                    {r.kind === "dividend"
                      ? date(r.date) +
                        " · " +
                        w.accounts.find((a) => a.id === r.portfolio_id)?.name
                      : r.kind === "goal"
                        ? currency(+r.saved) + " · " + goal?.percent + "%"
                        : r.kind === "debt"
                          ? t("Liability", "देनदारी")
                          : t("Asset", "संपत्ति")}
                  </p>
                  {goal && (
                    <progress
                      value={goal.percent}
                      max="100"
                      aria-label={title}
                    />
                  )}
                </div>
                <strong>{currency(+r.amount)}</strong>
                <div className="chips4">
                  <button
                    className="icon-button"
                    disabled={busy}
                    aria-label={t("Edit ", "बदलें ") + title}
                    onClick={() => {
                      edit(r);
                      setError("");
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="icon-button danger"
                    disabled={busy}
                    aria-label={t("Remove ", "हटाएँ ") + title}
                    onClick={() => {
                      if (
                        confirm(
                          t("Remove this record? ", "यह रिकॉर्ड हटाएँ? ") +
                            title,
                        )
                      )
                        void store(all.filter((x) => x.id !== r.id));
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
