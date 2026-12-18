import {
  ArrowUpDown,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Account, Transaction } from "../../shared/types";
import { currency, date, Empty, number, Stock } from "../ui";
import { useLanguage } from "../language";
export function Ledger({
  accounts,
  importTrades,
  transactions,
  add,
  edit,
  remove,
}: {
  accounts: Account[];
  importTrades: () => void;
  transactions: Transaction[];
  add: () => void;
  edit: (t: Transaction) => void;
  remove: (t: Transaction) => void;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [ascending, setAscending] = useState(false);
  const [page, setPage] = useState(1);
  const filtered = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            (!query || t.symbol.toLowerCase().includes(query.toLowerCase())) &&
            (type === "ALL" || t.type === type) &&
            (!from || t.trade_date >= from) &&
            (!to || t.trade_date <= to),
        )
        .sort(
          (a, b) =>
            (a.trade_date.localeCompare(b.trade_date) ||
              a.sequence - b.sequence) * (ascending ? 1 : -1),
        ),
    [transactions, query, type, from, to, ascending],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 15));
  const current = Math.min(page, pages);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR SOURCE OF TRUTH</div>
          <h1>
            {t("Transaction ledger", "लेनदेन का बहीखाता")}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Every trade, in one place. Changes automatically update your
            portfolio.
          </p>
        </div>
        <div className="heading-actions">
          <button className="button" onClick={importTrades}>
            <Upload size={17} />
            {t("Import CSV", "CSV आयात करें")}
          </button>
          <button className="button primary" onClick={add}>
            <Plus size={18} /> {t("Add transaction", "लेनदेन जोड़ें")}
          </button>
        </div>
      </div>
      <section className="card">
        <div className="filters">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search symbol"
              placeholder={t("Search a symbol…", "शेयर खोजें…")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Transaction type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All transactions</option>
            <option>BUY</option>
            <option>SELL</option>
          </select>
          <label className="inline-label">
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="inline-label">
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            className="button small"
            onClick={() => {
              setQuery("");
              setType("ALL");
              setFrom("");
              setTo("");
              setPage(1);
            }}
          >
            <RotateCcw size={15} /> Clear filters
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <button
                    className="sort-button"
                    onClick={() => setAscending(!ascending)}
                  >
                    {t("Trade date", "लेनदेन की तारीख")}{" "}
                    <ArrowUpDown size={13} />
                  </button>
                </th>
                <th>{t("Asset", "शेयर")}</th>
                <th>{t("Type", "प्रकार")}</th>
                <th className="numeric">{t("Quantity", "संख्या")}</th>
                <th className="numeric">{t("Price", "कीमत")}</th>
                <th className="numeric">{t("Fees", "शुल्क")}</th>
                <th className="numeric">{t("Net amount", "कुल राशि")}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice((current - 1) * 15, current * 15).map((t, i) => (
                <tr key={t.id}>
                  <td className="nowrap">{date(t.trade_date)}</td>
                  <td>
                    <Stock symbol={t.symbol} index={i} />
                    <small className="table-sub">
                      {
                        accounts.find(
                          (a) => a.id === (t.portfolio_id || "main"),
                        )?.name
                      }
                    </small>
                    {t.notes && (
                      <small className="transaction-note" title={t.notes}>
                        {t.notes}
                      </small>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${t.type.toLowerCase()}`}>
                      {t.type}
                    </span>
                  </td>
                  <td className="numeric">{number(Number(t.quantity))}</td>
                  <td className="numeric">{currency(Number(t.price))}</td>
                  <td className="numeric muted">{currency(Number(t.fees))}</td>
                  <td className="numeric">
                    <b>
                      {currency(
                        Number(t.quantity) * Number(t.price) +
                          Number(t.fees) * (t.type === "BUY" ? 1 : -1),
                      )}
                    </b>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-button"
                        title="Edit transaction"
                        aria-label={`Edit ${t.symbol} ${t.type}`}
                        onClick={() => edit(t)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button danger"
                        title="Delete transaction"
                        aria-label={`Delete ${t.symbol} ${t.type}`}
                        onClick={() => remove(t)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <Empty
              title="No transactions found"
              text="Try another filter, or record your first trade."
              action={
                <button className="button" onClick={add}>
                  <Plus size={16} /> {t("Add transaction", "लेनदेन जोड़ें")}
                </button>
              }
            />
          )}
        </div>
        <div className="pagination">
          <span>
            {filtered.length} transactions · Page {current} of {pages}
          </span>
          <div>
            <button
              className="button small"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </button>
            <button
              className="button small"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
      <div className="footnote">
        <ShieldCheck size={17} />
        Historical edits are validated against your entire ledger. Changes that
        cause an oversell are rejected.
      </div>
    </>
  );
}
