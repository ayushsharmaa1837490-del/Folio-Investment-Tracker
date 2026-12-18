import {
  CalendarDays,
  CheckCircle2,
  Download,
  Info,
  Layers3,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { GainsReport, Transaction } from "../../shared/types";
import { api, downloadReport, isDemo, scopePath } from "../api";
import {
  currency,
  date,
  Empty,
  ErrorBox,
  fyNow,
  Gain,
  number,
  sign,
  Stock,
} from "../ui";
import { FifoReplay } from "./Replay";
import { useLanguage } from "../language";
export function TaxReport({
  active,
  transactions,
  notify,
}: {
  active: string;
  transactions: Transaction[];
  notify: (m: string) => void;
}) {
  const { t } = useLanguage();
  const [fy, setFy] = useState(fyNow());
  const [report, setReport] = useState<GainsReport | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const years = [
    ...new Set([
      fyNow(),
      fyNow() - 1,
      ...transactions.map(
        (t) =>
          Number(t.trade_date.slice(0, 4)) -
          (Number(t.trade_date.slice(5, 7)) < 4 ? 1 : 0),
      ),
    ]),
  ].sort((a, b) => b - a);
  useEffect(() => {
    let alive = true;
    setReport(null);
    setError("");
    api<GainsReport>(scopePath(`/reports/gains?fy=${fy}`, active))
      .then((r) => {
        if (alive) setReport(r);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [fy, transactions, active]);
  const sales = report
    ? [...new Set(report.matches.map((m) => m.sell_id))].map((id) => {
        const matches = report.matches.filter((m) => m.sell_id === id);
        return {
          id,
          matches,
          symbol: matches[0].symbol,
          sold: matches[0].sold,
          quantity: matches.reduce((s, m) => s + Number(m.quantity), 0),
          gain: matches.reduce((s, m) => s + m.gain, 0),
          cost: matches.reduce((s, m) => s + m.cost_basis, 0),
          proceeds: matches.reduce((s, m) => s + m.proceeds, 0),
        };
      })
    : [];
  const selectedSale = sales.find((s) => s.id === selected);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">EVERY NUMBER, EXPLAINED</div>
          <h1>
            {t("Tax gain / loss report", "कर लाभ / हानि रिपोर्ट")}
            <span className="heading-dot">.</span>
          </h1>
          <p>A transparent view of realized gains, from purchase to sale.</p>
        </div>
        <div className="heading-actions">
          {" "}
          <button
            className="button primary"
            disabled={!report}
            onClick={() =>
              isDemo
                ? window.print()
                : downloadReport(fy, "pdf", active)
                    .then(() => notify("Report downloaded."))
                    .catch((e) => notify(e.message))
            }
          >
            <Download size={17} />{" "}
            {isDemo
              ? t("Print / Save PDF", "प्रिंट / PDF सेव करें")
              : t("Download PDF", "PDF डाउनलोड करें")}
          </button>{" "}
          <button
            className="button"
            disabled={!report}
            onClick={() =>
              downloadReport(fy, "csv", active)
                .then(() => notify("Report downloaded."))
                .catch((e) => notify(e.message))
            }
          >
            <Download size={17} /> {t("Export CSV", "CSV डाउनलोड करें")}
          </button>
        </div>
      </div>
      <div className="report-toolbar">
        <div>
          <CalendarDays size={19} />
          <label htmlFor="financial-year">
            {t("Financial year", "वित्त वर्ष")}
          </label>
          <select
            id="financial-year"
            value={fy}
            onChange={(e) => setFy(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}–{y + 1}
              </option>
            ))}
          </select>
          <span>
            {date(`${fy}-04-01`)} — {date(`${fy + 1}-03-31`)}
          </span>
        </div>
        <span className="badge fifo">FIFO accounting</span>
      </div>
      <ErrorBox message={error} />
      {!report && !error && (
        <div className="loading">
          <LoaderCircle className="spin" /> Calculating your report…
        </div>
      )}
      {report && (
        <>
          <div className="report-metrics">
            <div className="metric">
              <div className="metric-label">
                Short-term gain / loss<span className="badge">STCG</span>
              </div>
              <strong className={sign(report.short_term)}>
                {currency(report.short_term)}
              </strong>
              <p>Classified using the policy effective on each sale date</p>
            </div>
            <div className="metric">
              <div className="metric-label">
                Long-term gain / loss<span className="badge">LTCG</span>
              </div>
              <strong className={sign(report.long_term)}>
                {currency(report.long_term)}
              </strong>
              <p>Holding days exceed the applicable policy threshold</p>
            </div>
            <div className="metric main-metric">
              <div className="metric-label">
                Total realized gain / loss
                <CheckCircle2 size={18} />
              </div>
              <strong>{currency(report.total)}</strong>
              <p>
                {sales.length} sales · {report.matches.length} matched purchase
                lots
              </p>
            </div>
          </div>
          <div className="report-explanation">
            <Info size={19} />
            <p>
              Classification follows your configured{" "}
              <b>versioned holding policies</b>. This is a gain/loss statement,
              not a tax payable calculation. Verify the applicable rules before
              filing.
            </p>
          </div>
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>{t("Realized disposals", "बिक्री का विवरण")}</h2>
                <p>Open a sale to follow its FIFO calculation.</p>
              </div>
              <span className="subtle-label">INR · FEES INCLUDED</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Sale date</th>
                    <th className="numeric">Shares sold</th>
                    <th className="numeric">Cost basis</th>
                    <th className="numeric">Net proceeds</th>
                    <th className="numeric">Realized P/L</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s, i) => (
                    <tr key={s.id}>
                      <td>
                        <Stock symbol={s.symbol} index={i} />
                      </td>
                      <td>{date(s.sold)}</td>
                      <td className="numeric">{number(s.quantity)}</td>
                      <td className="numeric">{currency(s.cost)}</td>
                      <td className="numeric">{currency(s.proceeds)}</td>
                      <td className="numeric">
                        <Gain value={s.gain} />
                      </td>
                      <td>
                        <button
                          className="button small"
                          onClick={() => setSelected(s.id)}
                        >
                          <Layers3 size={14} /> FIFO Replay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!sales.length && (
                <Empty
                  title="No realized gains this year"
                  text="Sales recorded within this financial year will appear here."
                />
              )}
            </div>
            <div className="report-totals">
              <span>Report totals</span>
              <span>
                Cost basis <b>{currency(report.cost_basis)}</b>
              </span>
              <span>
                Net proceeds <b>{currency(report.proceeds)}</b>
              </span>
              <span>
                Gain / loss{" "}
                <b>
                  <Gain value={report.total} />
                </b>
              </span>
            </div>
          </section>
          {isDemo && (
            <section className="print-only">
              <h2>
                FIFO matched lots ·{" "}
                {report.accounts.map((a) => a.name).join(", ")}
              </h2>
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Acquired / sold</th>
                    <th>Shares</th>
                    <th>Cost</th>
                    <th>Proceeds</th>
                    <th>Gain</th>
                    <th>Term</th>
                  </tr>
                </thead>
                <tbody>
                  {report.matches.map((m) => (
                    <tr key={m.id}>
                      <td>{m.symbol}</td>
                      <td>
                        {m.acquired}
                        <br />
                        {m.sold}
                      </td>
                      <td>{m.quantity}</td>
                      <td>{currency(m.cost_basis)}</td>
                      <td>{currency(m.proceeds)}</td>
                      <td>{currency(m.gain)}</td>
                      <td>
                        {m.term}
                        <br />
                        {m.holding_days} days
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h3>Holding policy assumptions</h3>
              {report.policies.map((p) => (
                <p key={p.id}>
                  {p.name}: effective {p.effective_from}; long-term after{" "}
                  {p.long_term_days} days. {p.notes}
                </p>
              ))}
            </section>
          )}
          <p className="fine-print">
            Calculated {new Date(report.as_of).toLocaleString("en-IN")}.
            Individual lot amounts are rounded to paise for reporting; totals
            sum displayed rows.
          </p>
        </>
      )}
      {selectedSale && (
        <FifoReplay
          key={selectedSale.id}
          matches={selectedSale.matches}
          close={() => setSelected(null)}
        />
      )}
    </>
  );
}
