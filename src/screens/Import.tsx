import { CheckCircle2, Download, Upload } from "lucide-react";
import { useState } from "react";
import type { Account, ImportPreview } from "../../shared/types";
import { api, saveFile } from "../api";
import { currency, ErrorBox, Modal } from "../ui";

const fields = [
  "symbol",
  "type",
  "quantity",
  "price",
  "fees",
  "trade_date",
  "notes",
];
const template =
  "symbol,type,quantity,price,fees,trade_date,notes\r\nTCS.BSE,BUY,10,100,2,2025-01-01,Sample purchase\r\nTCS.BSE,SELL,4,130,1,2025-06-01,Sample sale\r\n";

export function ImportTrades({
  accounts,
  active,
  saved,
  close,
}: {
  accounts: Account[];
  active: string;
  saved: () => Promise<void>;
  close: () => void;
}) {
  const [portfolio, setPortfolio] = useState(
    active === "all" ? accounts[0].id : active,
  );
  const [csv, setCsv] = useState("");
  const [filename, setFilename] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [skip, setSkip] = useState(true);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const input = {
    csv,
    portfolio_id: portfolio,
    mapping,
    skip_duplicates: skip,
  };
  async function run(commit: boolean) {
    setBusy(true);
    setError("");
    try {
      if (commit) {
        const result = await api("/import/commit", {
          method: "POST",
          body: JSON.stringify({ ...input, revision: preview?.revision }),
        });
        setDone(result.imported);
        await saved();
      } else
        setPreview(
          await api("/import/preview", {
            method: "POST",
            body: JSON.stringify(input),
          }),
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Import trades"
      subtitle="Preview first. Save the whole batch together."
      onClose={close}
      wide
    >
      {done ? (
        <div className="empty">
          <CheckCircle2 size={40} />
          <h3>{done} trades imported</h3>
          <p>
            Your holdings and reports have been recalculated. You can undo this
            batch in Audit history.
          </p>
          <button className="button primary" onClick={close}>
            Back to portfolio
          </button>
        </div>
      ) : (
        <>
          <div className="import-intro">
            <p>
              Upload a CSV with up to 50 trades. Use YYYY-MM-DD dates and INR
              prices. For a broker CSV, map its column names below; same-day
              rows follow file order.
            </p>
            <button
              className="button small"
              onClick={() =>
                saveFile(
                  new Blob([template], { type: "text/csv" }),
                  "folio-trades-template.csv",
                )
              }
            >
              <Download size={16} /> Sample CSV
            </button>
          </div>
          <label>
            Destination portfolio
            <select
              value={portfolio}
              disabled={busy}
              onChange={(e) => {
                setPortfolio(e.target.value);
                setPreview(null);
              }}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="upload-box">
            <Upload size={28} />
            <b>{filename || "Choose a CSV file"}</b>
            <span>CSV only · maximum 150 KB</span>
            <input
              aria-label="CSV file"
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                setPreview(null);
                setError("");
                setCsv("");
                setFilename("");
                if (!file) return;
                if (file.size > 150000) {
                  setError("Choose a CSV smaller than 150 KB.");
                  return;
                }
                try {
                  setCsv(await file.text());
                  setFilename(file.name);
                } catch {
                  setError("This file could not be read.");
                }
              }}
            />
          </label>
          {csv && (
            <>
              <details className="mapping">
                <summary>Map broker column names (optional)</summary>
                <p className="fine-print">
                  Enter exact header names. Defaults match the sample CSV. Trade
                  type must be BUY or SELL. Convert other broker formats before
                  importing.
                </p>
                <div className="form-grid">
                  {fields.map((field) => (
                    <label key={field}>
                      {field}
                      <input
                        placeholder={field}
                        value={mapping[field] || ""}
                        disabled={busy}
                        onChange={(e) => {
                          setMapping({ ...mapping, [field]: e.target.value });
                          setPreview(null);
                        }}
                      />
                    </label>
                  ))}
                </div>
              </details>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={skip}
                  disabled={busy}
                  onChange={(e) => {
                    setSkip(e.target.checked);
                    setPreview(null);
                  }}
                />
                Skip possible duplicates
              </label>
              <p className="fine-print">
                A duplicate has the same portfolio, date, symbol, side,
                quantity, price and fees. Identical legitimate trades can be
                kept by clearing this option.
              </p>
              <button
                className="button"
                disabled={busy}
                onClick={() => run(false)}
              >
                {busy ? "Checking…" : "Preview import"}
              </button>
            </>
          )}
          <ErrorBox message={error} />
          {preview && (
            <>
              <div className="import-summary">
                <b>{preview.ready} ready</b>
                <span>{preview.duplicates} possible duplicates</span>
                <span>Ledger version {preview.revision}</span>
              </div>
              <ErrorBox message={preview.error || ""} />
              <div className="table-wrap preview-table">
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Trade</th>
                      <th>Quantity</th>
                      <th>Price</th>
                      <th>Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row}>
                        <td>{r.row}</td>
                        <td>
                          {r.trade
                            ? `${r.trade.type} ${r.trade.symbol}`
                            : "Invalid trade"}
                        </td>
                        <td>{r.trade?.quantity}</td>
                        <td>{r.trade && currency(Number(r.trade.price))}</td>
                        <td className={r.error ? "negative" : ""}>
                          {r.error ||
                            (r.duplicate
                              ? skip
                                ? "Duplicate · skipped"
                                : "Duplicate · kept"
                              : "Ready")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="button primary full"
                disabled={
                  busy ||
                  !preview.ready ||
                  Boolean(preview.error) ||
                  preview.rows.some((r) => r.error)
                }
                onClick={() => run(true)}
              >
                Import {preview.ready} trades
              </button>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
