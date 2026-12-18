import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  FileText,
  Plus,
} from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import type { Portfolio, Transaction } from "../../shared/types";
import {
  currency,
  date,
  number,
  short,
  sign,
  type Page,
  type UserProfile,
} from "../ui";
import { HoldingsTable } from "./Holdings";
import { useLanguage } from "../language";
import { ExplainButton, NumberExplanation, type Metric } from "./OverviewTools";
const OverviewCharts = lazy(() => import("./OverviewCharts"));
export function Overview({
  portfolio: p,
  profile,
  transactions,
  navigate,
  add,
  tools,
  details,
}: {
  portfolio: Portfolio;
  profile: UserProfile;
  transactions: Transaction[];
  navigate: (p: Page) => void;
  add: () => void;
  tools: ReactNode;
  details: ReactNode;
}) {
  const [explain, setExplain] = useState<Metric | null>(null);
  const { t, label } = useLanguage();
  return (
    <>
      {explain && (
        <NumberExplanation
          metric={explain}
          portfolio={p}
          close={() => setExplain(null)}
        />
      )}
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {t("INVESTMENT DASHBOARD", "निवेश डैशबोर्ड")}
          </div>
          <h1>
            {t("Portfolio overview", "पोर्टफोलियो सारांश")}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            {t("Welcome back, ", "स्वागत है, ")}
            {profile.display_name.split(" ")[0]}.{" "}
            {t(
              "Here’s where your investments stand.",
              "अपने निवेश की स्थिति देखें।",
            )}
          </p>
        </div>
        <button className="button primary" onClick={add}>
          <Plus size={18} /> {label("Add transaction")}
        </button>
      </div>
      <div className="metrics">
        <div className="metric main-metric">
          <div className="metric-label">
            {t("Portfolio value", "कुल मूल्य")}{" "}
            <ExplainButton
              label="Portfolio value"
              onClick={() => setExplain("value")}
            />
          </div>
          <strong>{currency(p.market_value)}</strong>
          <div className="metric-bottom">
            <span className="metric-pill">
              {p.holdings.length} {t("holdings", "होल्डिंग्स")}
            </span>
            <span>
              {p.complete_valuation
                ? t("Based on saved prices", "दर्ज कीमतों पर आधारित")
                : t("Some prices are missing", "कुछ कीमतें उपलब्ध नहीं")}
            </span>
          </div>
          <span className="metric-orbit" />
        </div>
        <div className="metric">
          <div className="metric-label">
            {t("Invested capital", "निवेश लागत")}{" "}
            <ExplainButton
              label="Invested capital"
              onClick={() => setExplain("cost")}
            />
          </div>
          <strong>{currency(p.cost_basis)}</strong>
          <div className="metric-bottom">
            {t("Cost basis of open positions", "बचे हुए शेयरों की लागत")}
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">
            {t("Unrealized gain / loss", "कागज़ी लाभ / हानि")}{" "}
            <ExplainButton
              label="Unrealized gain / loss"
              onClick={() => setExplain("unrealized")}
            />
          </div>
          <strong className={sign(p.unrealized)}>
            {p.unrealized != null && p.unrealized > 0 ? "+" : ""}
            {currency(p.unrealized)}
          </strong>
          <div className="metric-bottom">
            {p.unrealized != null && p.cost_basis > 0 && (
              <span className={`return-tag ${sign(p.unrealized)}`}>
                {p.unrealized >= 0 ? "+" : ""}
                {((p.unrealized / p.cost_basis) * 100).toFixed(2)}%
              </span>
            )}{" "}
            {t("on open holdings", "खुले शेयरों पर")}
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">
            {t("Realized gain / loss", "बिक्री का लाभ / हानि")}{" "}
            <ExplainButton
              label="Realized gain / loss"
              onClick={() => setExplain("realized")}
            />
          </div>
          <strong className={sign(p.realized_fy)}>
            {p.realized_fy > 0 ? "+" : ""}
            {currency(p.realized_fy)}
          </strong>
          <div className="metric-bottom">
            <span className="small-dot" /> FY {p.fy}–{String(p.fy + 1).slice(2)}{" "}
            · FIFO method
          </div>
        </div>
      </div>
      {tools}
      <Suspense
        fallback={
          <div className="card chart-loading" role="status">
            Loading charts…
          </div>
        }
      >
        <OverviewCharts portfolio={p} navigate={navigate} />
      </Suspense>
      {details}
      <section className="card">
        <div className="card-heading">
          <div className="inline-heading">
            <h2>{label("Holdings")}</h2>
            <span className="count-badge">{p.holdings.length}</span>
          </div>
          <button className="text-button" onClick={() => navigate("Holdings")}>
            {t("View all holdings", "सभी शेयर देखें")}{" "}
            <ChevronRight size={16} />
          </button>
        </div>
        <HoldingsTable
          holdings={p.holdings.slice(0, 5)}
          compact
          onSelect={() => navigate("Holdings")}
        />
      </section>
      <div className="bottom-row">
        <section className="card">
          <div className="card-heading">
            <h2>{t("Recent activity", "हाल के लेनदेन")}</h2>
            <button
              className="text-button"
              onClick={() => navigate("Transactions")}
            >
              {t("View ledger", "बहीखाता देखें")} <ChevronRight size={16} />
            </button>
          </div>
          {transactions.slice(0, 3).map((t) => (
            <div className="activity" key={t.id}>
              <span className={`activity-icon ${t.type.toLowerCase()}`}>
                {t.type === "BUY" ? (
                  <ArrowDownLeft size={18} />
                ) : (
                  <ArrowUpRight size={18} />
                )}
              </span>
              <div>
                <b>
                  {t.type === "BUY" ? "Bought" : "Sold"} {short(t.symbol)}
                </b>
                <small>
                  {number(Number(t.quantity))} shares · {date(t.trade_date)}
                </small>
              </div>
              <strong>{currency(Number(t.quantity) * Number(t.price))}</strong>
            </div>
          ))}
        </section>
        <section className="tax-callout">
          <div className="tax-icon">
            <FileText size={23} />
          </div>
          <div className="eyebrow">{t("FIFO ACCOUNTING", "FIFO गणना")}</div>
          <h2>
            {t("How did each sale work out?", "हर बिक्री का हिसाब देखें")}
          </h2>
          <p>
            {t(
              "Trace each sale to its purchase lots, fees and gain or loss.",
              "हर बिक्री से जुड़ी खरीद, शुल्क और लाभ या हानि को समझें।",
            )}
          </p>
          <button
            className="text-button"
            onClick={() => navigate("Tax reports")}
          >
            {t("Explore tax reports", "कर रिपोर्ट खोलें")}{" "}
            <ChevronRight size={16} />
          </button>
        </section>
      </div>
    </>
  );
}
