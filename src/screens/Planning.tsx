import { useState, type FormEvent } from "react";
import { Download, Upload } from "lucide-react";
import type { Account, Holding, Transaction } from "../../shared/types";
import type { previewPrices, previewSale } from "../../server/planning";
import { projectSip } from "../../shared/planning";
import { api, saveFile } from "../api";
import { currency, date, ErrorBox, Gain, Modal, number } from "../ui";

import { useLanguage } from "../language";
export type Tool = "Sell simulator" | "SIP calculator" | "Bulk prices";
type Context = {
  active: string;
  accounts: Account[];
  holdings: Holding[];
  transactions: Transaction[];
};
type Save = { done: (message: string) => Promise<void> };
export default function Planning(
  props: Context & Save & { tool: Tool; close: () => void },
) {
  const { label } = useLanguage();
  return (
    <Modal title={label(props.tool)} onClose={props.close} wide>
      {props.tool === "SIP calculator" ? (
        <Sip />
      ) : !props.holdings.length ? (
        <p>Add an open holding in this portfolio to start.</p>
      ) : props.tool === "Sell simulator" ? (
        <Sell {...props} />
      ) : (
        <Prices {...props} />
      )}
    </Modal>
  );
}

function Sip() {
  const { t } = useLanguage();
  const [monthly, setMonthly] = useState("5000");
  const [rate, setRate] = useState("10");
  const [years, setYears] = useState("10");
  let result,
    error = "";
  try {
    if (!rate.trim()) throw new Error("Enter an assumed annual rate.");
    result = projectSip(Number(monthly), Number(rate), Number(years));
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <>
      <p className="muted">
        Explore a monthly savings plan with an assumed return.
      </p>
      <div className="planner-fields">
        <label>
          {t("Monthly SIP (₹)", "मासिक निवेश (₹)")}
          <input
            type="number"
            min="1"
            step="0.01"
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
          />
        </label>
        <label>
          {t("Annual rate (%)", "वार्षिक दर (%)")}
          <input
            type="number"
            min="-50"
            max="50"
            step="0.1"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <label>
          {t("Years", "वर्ष")}
          <input
            type="number"
            min="1"
            max="50"
            value={years}
            onChange={(e) => setYears(e.target.value)}
          />
        </label>
      </div>
      <ErrorBox message={error} />
      {result && (
        <div className="plan-result" aria-live="polite">
          <small>{t("Projected value", "अनुमानित मूल्य")}</small>
          <strong>{currency(result.value)}</strong>
          <div>
            {t("Contributions", "कुल जमा")} <b>{currency(result.invested)}</b>
          </div>
          <div>
            {t("Estimated change", "अनुमानित बदलाव")}{" "}
            <Gain value={result.growth} />
          </div>
        </div>
      )}
      <p className="fine-print">
        Each month, the balance grows by the annual rate divided by 12, then
        your deposit is added. This illustration excludes fees and taxes. Actual
        returns vary.
      </p>
    </>
  );
}

function Sell({ active, accounts, holdings, transactions }: Context) {
  const { t } = useLanguage();
  const owners = new Map(
    transactions.map((t) => [t.id, t.portfolio_id || "main"]),
  );
  const [account, setAccount] = useState(
    active === "all"
      ? (owners.get(holdings[0].lots[0].buy_id) ?? accounts[0].id)
      : active,
  );
  const positions = holdings
    .map((h) => ({
      ...h,
      available: h.lots.reduce(
        (n, l) => n + (owners.get(l.buy_id) === account ? l.quantity : 0),
        0,
      ),
    }))
    .filter((h) => h.available > 0);
  const [symbol, setSymbol] = useState("");
  const selected = positions.find((h) => h.symbol === symbol) || positions[0];
  const [result, setResult] = useState<ReturnType<typeof previewSale>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const clear = () => {
    setError("");
    setResult(undefined);
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(e.currentTarget));
    clear();
    setBusy(true);
    try {
      setResult(
        await api("/planning/sell", {
          method: "POST",
          body: JSON.stringify({
            ...input,
            portfolio_id: account,
            symbol: selected.symbol,
          }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="muted">
        Preview a sale today. Uses FIFO within one portfolio. Your ledger stays
        unchanged.
      </p>
      <form onSubmit={submit} onChange={clear}>
        <fieldset disabled={busy} className="planner-fields">
          {active === "all" && (
            <label>
              {t("Portfolio", "पोर्टफोलियो")}
              <select
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  setSymbol("");
                }}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected ? (
            <>
              <label>
                {t("Holding", "शेयर")}
                <select
                  value={selected.symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                >
                  {positions.map((h) => (
                    <option key={h.symbol}>{h.symbol}</option>
                  ))}
                </select>
              </label>
              <label>
                Shares ({number(selected.available)} available)
                <input
                  name="quantity"
                  type="number"
                  step="any"
                  min="0.000001"
                  defaultValue="1"
                  required
                />
              </label>
              <label>
                {t("Sale price (₹)", "बिक्री भाव (₹)")}
                <input
                  key={selected.symbol}
                  name="price"
                  type="number"
                  step="any"
                  min="0.000001"
                  defaultValue={selected.price?.price}
                  required
                />
              </label>
              <label>
                {t("Sale fees (₹)", "बिक्री शुल्क (₹)")}
                <input
                  name="fees"
                  type="number"
                  step="any"
                  min="0"
                  defaultValue="0"
                  required
                />
              </label>
              <button className="button primary">
                {t("Preview sale", "बिक्री का अनुमान")}
              </button>
            </>
          ) : (
            <p>No open shares in this portfolio.</p>
          )}
        </fieldset>
      </form>
      <ErrorBox message={error} />
      {result && (
        <>
          <div className="plan-result" aria-live="polite">
            <small>{t("Estimated gain / loss", "अनुमानित लाभ / हानि")}</small>
            <strong>
              <Gain value={result.gain} />
            </strong>
            <div>
              {t("Net proceeds", "शुद्ध राशि")}{" "}
              <b>{currency(result.proceeds)}</b>
            </div>
            <div>
              {t("FIFO cost", "FIFO लागत")} <b>{currency(result.cost)}</b>
            </div>
            <div>
              {t("Remaining shares", "बचे शेयर")}{" "}
              <b>{number(result.remaining)}</b>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bought</th>
                  <th>Shares</th>
                  <th>Cost</th>
                  <th>Gain / loss</th>
                </tr>
              </thead>
              <tbody>
                {result.lots.map((l) => (
                  <tr key={l.id}>
                    <td>{date(l.acquired)}</td>
                    <td>{l.quantity}</td>
                    <td>{currency(l.cost_basis)}</td>
                    <td>
                      <Gain value={l.gain} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

type Preview = { rows: ReturnType<typeof previewPrices>; revision: number };
function Prices({
  holdings,
  active,
  done,
}: Pick<Context, "holdings" | "active"> & Save) {
  const { t } = useLanguage();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function template() {
    const rows = holdings
      .slice(0, 1000)
      .map((h) => h.symbol + "," + (h.price?.price || ""));
    saveFile(
      new Blob([["symbol,price", ...rows].join("\r\n")], { type: "text/csv" }),
      "folio-prices.csv",
    );
  }
  async function processFile() {
    setBusy(true);
    setError("");
    try {
      const data = {
        csv,
        portfolio_id: active,
        commit: !!preview,
        revision: preview?.revision,
      };
      const result = await api("/planning/prices", {
        method: "POST",
        body: JSON.stringify(data),
      });
      if (!preview) setPreview(result);
      else await done(result.updated + " manual prices saved.");
    } catch (e) {
      setPreview(undefined);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="muted">
        Prices apply across portfolios. Each included row becomes a manual price
        dated now. Remove unchanged rows before saving. The template lists the
        first 1,000 open holdings.
      </p>
      <button
        className="text-button template-link"
        disabled={busy}
        onClick={template}
      >
        <Download size={16} /> Download CSV template
      </button>
      <label>
        {t(
          "Choose CSV (up to 1,000 holdings)",
          "CSV चुनें (अधिकतम 1,000 शेयर)",
        )}
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setPreview(undefined);
            setCsv("");
            setError("");
            try {
              if (file.size > 80000)
                throw new Error("Select a CSV under 80 KB.");
              setCsv(await file.text());
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      <label>
        {t("Or paste CSV", "या CSV पेस्ट करें")}
        <textarea
          rows={4}
          disabled={busy}
          placeholder={"symbol,price\nTCS.BSE,3900"}
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setPreview(undefined);
            setError("");
          }}
        />
      </label>
      <ErrorBox message={error} />
      {preview && (
        <div className="table-wrap preview-table">
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Saved INR</th>
                <th>New INR</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((r) => (
                <tr key={r.symbol}>
                  <td>{r.symbol}</td>
                  <td>{r.previous ?? "—"}</td>
                  <td>{r.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="modal-actions">
        <button
          disabled={busy || !csv.trim()}
          className="button primary"
          onClick={processFile}
        >
          <Upload size={16} />
          {busy
            ? "Working…"
            : preview
              ? t(
                  "Apply " + preview.rows.length + " prices",
                  preview.rows.length + " कीमतें सहेजें",
                )
              : t("Preview prices", "कीमतें जाँचें")}
        </button>
      </div>
    </>
  );
}
