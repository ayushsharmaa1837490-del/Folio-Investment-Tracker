import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Holding } from "../../shared/types";
import { api } from "../api";
import {
  currency,
  date,
  Empty,
  ErrorBox,
  Gain,
  Modal,
  number,
  short,
  sign,
  Status,
  Stock,
} from "../ui";
import { useLanguage } from "../language";
export function HoldingsTable({
  holdings,
  compact = false,
  onSelect,
}: {
  holdings: Holding[];
  compact?: boolean;
  onSelect: (h: Holding) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t("Asset", "शेयर")}</th>
            <th className="numeric">{t("Quantity", "संख्या")}</th>
            <th className="numeric">{t("Avg. cost", "औसत लागत")}</th>
            <th className="numeric">
              {compact
                ? t("Current value", "मौजूदा मूल्य")
                : t("Price / source", "कीमत / स्रोत")}
            </th>
            {!compact && (
              <th className="numeric">{t("Market value", "बाज़ार मूल्य")}</th>
            )}
            <th className="numeric">
              {t("Unrealized P/L", "कागज़ी लाभ/हानि")}
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {holdings.map((h, i) => (
            <tr key={h.symbol}>
              <td>
                <Stock symbol={h.symbol} index={i} />
              </td>
              <td className="numeric">{number(h.quantity)}</td>
              <td className="numeric">{currency(h.average_cost)}</td>
              <td className="numeric">
                {compact ? (
                  currency(h.market_value)
                ) : (
                  <>
                    {currency(h.price ? Number(h.price.price) : null)}
                    <small className="table-sub">
                      <Status text={h.status} />
                    </small>
                  </>
                )}
              </td>
              {!compact && (
                <td className="numeric">{currency(h.market_value)}</td>
              )}
              <td className="numeric">
                <Gain value={h.unrealized} />
                <small className={`table-sub ${sign(h.unrealized)}`}>
                  {h.return_pct != null
                    ? `${h.return_pct > 0 ? "+" : ""}${h.return_pct.toFixed(2)}%`
                    : "Price needed"}
                </small>
              </td>
              <td>
                <button
                  className="icon-button"
                  aria-label={`Inspect ${h.symbol}`}
                  onClick={() => onSelect(h)}
                >
                  <ChevronRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!holdings.length && (
        <Empty
          title="No open holdings"
          text="Add a purchase to start tracking your investments."
        />
      )}
    </div>
  );
}
export function HoldingDetail({
  holding: h,
  onClose,
  saved,
}: {
  holding: Holding;
  onClose: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [price, setPrice] = useState(h.price?.price || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={short(h.symbol)}
      subtitle="Open purchase lots and valuation"
      onClose={onClose}
      wide
    >
      <div className="detail-metrics">
        <div>
          <span>Shares held</span>
          <b>{number(h.quantity)}</b>
        </div>
        <div>
          <span>Remaining cost basis</span>
          <b>{currency(h.cost_basis)}</b>
        </div>
        <div>
          <span>{t("Unrealized P/L", "कागज़ी लाभ/हानि")}</span>
          <b>
            <Gain value={h.unrealized} />
          </b>
        </div>
      </div>
      <h3>{t("Open FIFO lots", "बचे हुए FIFO लॉट")}</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Acquired</th>
              <th className="numeric">Remaining shares</th>
              <th className="numeric">Remaining cost</th>
            </tr>
          </thead>
          <tbody>
            {h.lots.map((l) => (
              <tr key={l.buy_id}>
                <td>{date(l.acquired)}</td>
                <td className="numeric">{number(l.quantity)}</td>
                <td className="numeric">{currency(l.cost_basis)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="manual-price">
        <h3>{t("Set a manual price", "कीमत दर्ज करें")}</h3>
        <p>
          Enter a verified price in INR. This value will be labelled as manual.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api(`/portfolio/prices/${encodeURIComponent(h.symbol)}`, {
                method: "PUT",
                body: JSON.stringify({ price: Number(price) }),
              });
              await saved();
              onClose();
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Price per share (₹)
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              min="0.000001"
              max="999999999"
              step="0.000001"
              required
            />
          </label>
          <button className="button primary" disabled={busy}>
            {t("Save price", "कीमत सहेजें")}
          </button>
        </form>
        {h.price && (
          <p className="fine-print">
            Source: {h.price.source} ·{" "}
            {h.price.source === "ALPHA_VANTAGE"
              ? "End-of-day price date"
              : "Price as of"}{" "}
            {h.price.source === "ALPHA_VANTAGE"
              ? date(h.price.as_of)
              : new Date(h.price.as_of).toLocaleString("en-IN")}
            {h.price.error && ` · ${h.price.error}`}
          </p>
        )}
        <ErrorBox message={error} />
      </div>
    </Modal>
  );
}
