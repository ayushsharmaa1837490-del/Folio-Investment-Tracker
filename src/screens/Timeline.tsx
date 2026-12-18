import { useEffect, useState } from "react";
import type { Portfolio, Transaction, Workspace } from "../../shared/types";
import { dailyGains, sum } from "../../shared/finance";
import { api, scopePath } from "../api";
import { currency, date, number, short, isoToday, Gain, ErrorBox } from "../ui";
import { useLanguage } from "../language";

type Props = {
  portfolio: Portfolio;
  workspace: Workspace;
  transactions: Transaction[];
  active: string;
  saved: () => Promise<void>;
};
export default function Timeline(props: Props) {
  const { t, label } = useLanguage();
  const [tab, setTab] = useState("Time Machine");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">FIFO · INR</div>
          <h1>{label("Timeline")}</h1>
          <p>
            {t(
              "Rebuild a past position or follow realized results day by day.",
              "पुरानी होल्डिंग्स और दिन के हिसाब से बिक्री का परिणाम देखें।",
            )}
          </p>
        </div>
        <div className="heading-actions">
          {["Time Machine", "P/L heatmap"].map((s) => (
            <button
              key={s}
              className={"button " + (tab === s ? "primary" : "")}
              onClick={() => setTab(s)}
            >
              {label(s)}
            </button>
          ))}
        </div>
      </div>
      {tab === "Time Machine" ? <History {...props} /> : <Heatmap {...props} />}
    </>
  );
}
function History({ workspace, active, saved, transactions }: Props) {
  const { t } = useLanguage();
  const [day, setDay] = useState(
    workspace.priceDates?.find((d) => d < isoToday()) || isoToday(),
  );
  const [book, setBook] = useState<Portfolio>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setBook(undefined);
    setError("");
    if (day && day <= isoToday())
      api<Portfolio>(scopePath("/history?date=" + day, active))
        .then((p) => {
          if (alive) setBook(p);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    return () => {
      alive = false;
    };
  }, [day, active, workspace.revision]);
  return (
    <section className="card panel4">
      <div className="row4">
        <h2>{t("End of day", "दिन का अंत")}</h2>
        <input
          type="date"
          aria-label="Historical date"
          min="1900-01-01"
          max={isoToday()}
          value={day}
          disabled={busy}
          onChange={(e) => setDay(e.target.value)}
        />
      </div>
      <div className="chips4">
        {workspace.priceDates?.slice(0, 5).map((d) => (
          <button
            className={"button small " + (day === d ? "primary" : "")}
            disabled={busy}
            key={d}
            onClick={() => setDay(d)}
          >
            {date(d)}
          </button>
        ))}
      </div>
      <p>
        {t(
          "Only prices recorded for the selected day are used. A dash means the price is unavailable.",
          "केवल चुने हुए दिन की कीमतें इस्तेमाल होती हैं। डैश मतलब कीमत उपलब्ध नहीं है।",
        )}
      </p>
      {book && (
        <>
          <div className="stats4">
            <div>
              {t("Invested cost", "निवेश लागत")}
              <b>{currency(book.cost_basis)}</b>
            </div>
            <div>
              {t("Dated value", "उस दिन का मूल्य")}
              <b>{currency(book.market_value)}</b>
            </div>
            <div>
              {t("Realized through date", "तब तक का लाभ/हानि")}
              <b>
                <Gain value={book.realized} />
              </b>
            </div>
          </div>
          {!book.complete_valuation && (
            <p className="warn4">
              {t(
                "Incomplete valuation. Missing prices are excluded from the priced subtotal.",
                "मूल्यांकन अधूरा है। उपलब्ध कीमतों का योग",
              )}{" "}
              {currency(book.priced_market_value)}
            </p>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {[
                    t("Holding", "शेयर"),
                    t("Shares", "संख्या"),
                    t("Cost", "लागत"),
                    t("Saved price", "दर्ज कीमत"),
                    t("Value", "मूल्य"),
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {book.holdings.map((h) => (
                  <tr key={h.symbol}>
                    <td>{h.symbol}</td>
                    <td>{number(h.quantity)}</td>
                    <td>{currency(h.cost_basis)}</td>
                    <td>
                      {h.price
                        ? "₹" + number(+h.price.price) + " · " + h.price.source
                        : "—"}
                    </td>
                    <td>{currency(h.market_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!book.holdings.length ? (
            <p>
              {t(
                "No shares held on this day.",
                "इस दिन कोई खुली होल्डिंग नहीं।",
              )}
            </p>
          ) : (
            day < isoToday() && (
              <form
                key={day}
                className="fields4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = Object.fromEntries(new FormData(form));
                  setBusy(true);
                  setError("");
                  try {
                    await api("/history", {
                      method: "PUT",
                      body: JSON.stringify({
                        ...data,
                        date: day,
                        portfolio_id: active,
                        revision: workspace.revision,
                      }),
                    });
                    form.reset();
                    await saved();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  {t("Holding", "शेयर")}
                  <select name="symbol">
                    {book.holdings.map((h) => (
                      <option key={h.symbol}>{h.symbol}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Historical price (₹)", "पुरानी कीमत (₹)")}
                  <input
                    name="price"
                    required
                    type="number"
                    min="0.000001"
                    step="0.000001"
                  />
                </label>
                <button disabled={busy} className="button primary">
                  {t("Save dated price", "पुरानी कीमत सहेजें")}
                </button>
              </form>
            )
          )}
          <p className="fine-print">
            {t(
              "A dated entry replaces that day’s snapshot across portfolios. Current prices stay unchanged.",
              "दर्ज कीमत सभी पोर्टफोलियो के लिए उस दिन की कीमत बदलती है। मौजूदा कीमत वही रहती है।",
            )}
          </p>
          <h3>{t("Trades on selected day", "उस दिन के लेनदेन")}</h3>
          <Trades rows={transactions.filter((tr) => tr.trade_date === day)} />
        </>
      )}
      <ErrorBox message={error} />
    </section>
  );
}

function Trades({ rows }: { rows: Transaction[] }) {
  const { t } = useLanguage();
  return (
    <>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id} className="line4">
            <b>
              {r.type} · {short(r.symbol)}
            </b>
            <span>
              {r.quantity} × ₹{r.price} · {t("Fees", "शुल्क")}{" "}
              {currency(+r.fees)}
            </span>
          </div>
        ))
      ) : (
        <p>{t("No trades this day.", "इस दिन लेनदेन नहीं हुआ।")}</p>
      )}
    </>
  );
}
function Heatmap({ portfolio: p, transactions }: Props) {
  const { t, hi } = useLanguage();
  const gains = dailyGains(p);
  const latest = p.matches.at(-1)?.sold || isoToday();
  const [selected, pick] = useState(latest);
  const month = selected.slice(0, 7);
  const [year, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const monthly = [...gains].filter(([d]) => d.startsWith(month));
  const shift = (n: number) =>
    pick(new Date(Date.UTC(year, m - 1 + n, 1)).toISOString().slice(0, 10));
  const names = hi
    ? ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <section className="card panel4">
      <div className="row4">
        <h2>
          {t("Monthly realized P/L", "मासिक बिक्री लाभ/हानि")} ·{" "}
          <Gain value={sum(monthly.map(([, v]) => v))} />
        </h2>
        <div className="chips4">
          <button
            className="button small"
            aria-label="Previous month"
            disabled={month <= "1900-01"}
            onClick={() => shift(-1)}
          >
            ‹
          </button>
          <input
            aria-label="Month"
            type="month"
            value={month}
            min="1900-01"
            max={isoToday().slice(0, 7)}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                pick(e.target.value + "-01");
            }}
          />
          <button
            className="button small"
            aria-label="Next month"
            disabled={month >= isoToday().slice(0, 7)}
            onClick={() => shift(1)}
          >
            ›
          </button>
        </div>
      </div>
      <p>
        {t(
          "Green + gain · Red − loss · 0 break-even · Blank means no sale. Select a date for trades.",
          "हरा + लाभ · लाल − हानि · 0 बराबर · खाली यानी कोई बिक्री नहीं। तारीख चुनें।",
        )}
      </p>
      <div className="calendar4">
        {names.map((n) => (
          <b key={n}>{n}</b>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"gap" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = month + "-" + String(i + 1).padStart(2, "0"),
            v = gains.get(d);
          return (
            <button
              key={d}
              disabled={d > isoToday()}
              aria-pressed={selected === d}
              title={d + (v == null ? "" : " · " + currency(v))}
              onClick={() => pick(d)}
              data-result={
                v == null ? "" : v > 0 ? "win" : v < 0 ? "loss" : "flat"
              }
            >
              {i + 1}
              <strong>
                {v == null ? "" : v === 0 ? "0" : v > 0 ? "+" : "−"}
              </strong>
            </button>
          );
        })}
      </div>
      <div className="row4">
        <h3>{date(selected)}</h3>
        <Gain value={gains.get(selected) ?? null} />
      </div>
      <Trades rows={transactions.filter((tr) => tr.trade_date === selected)} />
      {p.matches
        .filter((l) => l.sold === selected)
        .map((l) => (
          <div className="line4" key={l.id}>
            <span>
              FIFO · {l.symbol} · {date(l.acquired)} × {l.quantity}
            </span>
            <Gain value={l.gain} />
          </div>
        ))}
    </section>
  );
}
