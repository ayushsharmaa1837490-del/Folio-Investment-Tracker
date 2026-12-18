import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { Account, Transaction } from "../../shared/types";
import { api } from "../api";
import { currency, ErrorBox, isoToday, Modal } from "../ui";
import { useLanguage } from "../language";
export function TransactionForm({
  accounts,
  active,
  tx,
  onClose,
  onSaved,
}: {
  accounts: Account[];
  active: string;
  tx?: Transaction;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    portfolio_id:
      tx?.portfolio_id ||
      (tx ? "main" : active === "all" ? accounts[0].id : active),
    symbol: tx?.symbol || "",
    type: tx?.type || "BUY",
    quantity: tx?.quantity || "",
    price: tx?.price || "",
    fees: tx?.fees || "0",
    trade_date: tx?.trade_date || isoToday(),
    notes: tx?.notes || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof form, value: string) =>
    setForm((v) => ({ ...v, [key]: value }));
  const gross = Number(form.quantity) * Number(form.price);
  const total = gross + (form.type === "BUY" ? 1 : -1) * Number(form.fees);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(tx ? `/transactions/${tx.id}` : "/transactions", {
        method: tx ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      await onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        tx
          ? t("Edit transaction", "लेनदेन बदलें")
          : t("Record a transaction", "लेनदेन दर्ज करें")
      }
      subtitle="Add a completed trade from your broker statement."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <label>
          Portfolio
          <select
            value={form.portfolio_id}
            onChange={(e) => field("portfolio_id", e.target.value)}
          >
            {accounts.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented trade-type">
          <button
            type="button"
            className={form.type === "BUY" ? "active" : ""}
            onClick={() => field("type", "BUY")}
          >
            <ArrowDownLeft size={17} /> {t("Buy", "खरीद")}
          </button>
          <button
            type="button"
            className={form.type === "SELL" ? "active sell" : ""}
            onClick={() => field("type", "SELL")}
          >
            <ArrowUpRight size={17} /> {t("Sell", "बिक्री")}
          </button>
        </div>
        <div className="form-grid">
          <label>
            {t("Stock symbol", "शेयर")}
            <input
              autoFocus
              value={form.symbol}
              onChange={(e) => field("symbol", e.target.value.toUpperCase())}
              placeholder="e.g. TCS.BSE"
              required
              maxLength={20}
            />
          </label>
          <label>
            {t("Trade date", "तारीख")}
            <input
              type="date"
              value={form.trade_date}
              onChange={(e) => field("trade_date", e.target.value)}
              max={isoToday()}
              min="1900-01-01"
              required
            />
          </label>
          <label>
            {t("Quantity", "संख्या")}
            <input
              type="number"
              value={form.quantity}
              onChange={(e) => field("quantity", e.target.value)}
              min="0.000001"
              step="0.000001"
              required
              placeholder="0"
            />
          </label>
          <label>
            {t("Price per share (₹)", "प्रति शेयर कीमत (₹)")}
            <input
              type="number"
              value={form.price}
              onChange={(e) => field("price", e.target.value)}
              min="0.000001"
              step="0.000001"
              required
              placeholder="0.00"
            />
          </label>
          <label>
            {t("Fees (₹)", "शुल्क (₹)")}
            <input
              type="number"
              value={form.fees}
              onChange={(e) => field("fees", e.target.value)}
              min="0"
              step="0.000001"
              required
            />
          </label>
          <label>
            Notes <span className="optional">optional</span>
            <input
              value={form.notes}
              onChange={(e) => field("notes", e.target.value)}
              placeholder="Broker or reference"
              maxLength={500}
            />
          </label>
        </div>
        <div className="trade-total">
          <span>
            {form.type === "BUY"
              ? "Total acquisition cost"
              : "Net sale proceeds"}
          </span>
          <strong>{currency(Number.isFinite(total) ? total : 0)}</strong>
        </div>
        <p className="fine-print">
          Trades on the same date follow their original entry order. Sales use
          the earliest available purchase lots.
        </p>
        <ErrorBox message={error} />
        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose}>
            {t("Cancel", "रद्द करें")}
          </button>
          <button className="button primary" disabled={busy}>
            {busy
              ? "Saving…"
              : tx
                ? t("Save changes", "बदलाव सहेजें")
                : t("Save transaction", "लेनदेन सहेजें")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
