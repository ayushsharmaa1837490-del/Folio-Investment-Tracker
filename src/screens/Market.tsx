import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Info,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import { priceScenario } from "../../shared/scenario";
import { marketChartUrl } from "../../shared/market-chart";
import { isDemo } from "../api";
import { useLanguage } from "../language";
import type { Portfolio } from "../../shared/types";
import {
  currency,
  date,
  Empty,
  Gain,
  number,
  short,
  Status,
  Stock,
} from "../ui";

export function Market({
  sectors,
  portfolio,
  inspect,
}: {
  sectors: Record<string, string>;
  portfolio: Portfolio;
  inspect: (symbol: string) => void;
}) {
  const [symbol, setSymbol] = useState("BSE:SENSEX");
  const [chart, setChart] = useState(false);
  const [reload, setReload] = useState(0);
  const [change, setChange] = useState(0);
  const [target, setTarget] = useState("all");
  const holdings = portfolio.holdings;
  const { t, label } = useLanguage();
  const sectorNames = [
    ...new Set(holdings.map((h) => sectors[h.symbol]).filter(Boolean)),
  ];
  const validSector =
    target.startsWith("sector:") && sectorNames.includes(target.slice(7));
  const chosenTarget =
    validSector || holdings.some((h) => h.symbol === target) ? target : "all";
  const sector = chosenTarget.startsWith("sector:")
    ? chosenTarget.slice(7)
    : "";
  const group = sector
    ? new Set(
        holdings
          .filter((h) => sectors[h.symbol] === sector)
          .map((h) => h.symbol),
      )
    : chosenTarget;
  const scenario = priceScenario(holdings, change, group);
  const available = holdings.filter((h) => h.price).length;
  const issues = holdings.filter((h) => !h.price || h.status === "STALE");
  const chartSymbols = [
    ...new Set([
      "BSE:SENSEX",
      ...holdings
        .filter((h) => h.symbol.endsWith(".BSE"))
        .map((h) => `BSE:${short(h.symbol)}`),
      "BSE:RELIANCE",
      "BSE:TCS",
      "BSE:INFY",
    ]),
  ];
  const apiBase = import.meta.env.VITE_API_URL || "";
  const chartSymbol = chartSymbols.includes(symbol) ? symbol : "BSE:SENSEX";
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MARKET CONTEXT, PERSONAL CLARITY</div>
          <h1>
            {label("Market & what-if")}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Explore market charts. See what a price move would mean for your
            holdings.
          </p>
        </div>
        <button
          className="button primary"
          onClick={() =>
            document
              .getElementById("crash")
              ?.scrollIntoView?.({ block: "start" })
          }
        >
          <ChartNoAxesCombined size={18} />{" "}
          {t("Crash simulator", "गिरावट का असर")}
        </button>
      </div>
      <div className="market-status-grid">
        <div className="market-status">
          <span className="market-dot" />
          <div>
            <b>BSE charts · end-of-day</b>
            <p>TradingView display · no broker login</p>
          </div>
        </div>
        <div className="market-status">
          <Info size={18} />
          <div>
            <b>Manual portfolio prices</b>
            <p>Saved manual and sample prices remain labelled</p>
          </div>
        </div>
        <div className="market-status">
          <SlidersHorizontal size={18} />
          <div>
            <b>
              {available} / {holdings.length} holdings have prices
            </b>
            <p>
              {issues.length
                ? `${issues.length} missing or stale · review below`
                : "Inspect each source and date below"}
            </p>
          </div>
        </div>
      </div>
      <section className="card market-chart-card">
        <div className="card-heading">
          <div>
            <h2>The market, in context</h2>
            <p>
              BSE data in this widget is end-of-day. It does not update your
              portfolio prices.
            </p>
          </div>
          <select
            aria-label="Market chart symbol"
            value={chartSymbol}
            onChange={(e) => setSymbol(e.target.value)}
          >
            {chartSymbols.map((s) => (
              <option key={s} value={s}>
                {s.replace("BSE:", "")} · BSE
              </option>
            ))}
          </select>
        </div>
        {chart ? (
          <iframe
            key={`${chartSymbol}-${reload}`}
            title="TradingView BSE end-of-day chart"
            className="market-frame"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            src={
              isDemo
                ? marketChartUrl(chartSymbol)
                : `${apiBase}/market-chart?symbol=${encodeURIComponent(chartSymbol)}`
            }
          />
        ) : (
          <div className="market-chart-placeholder">
            <ChartNoAxesCombined size={48} />
            <h3>A wider view of the market.</h3>
            <p>
              Load a real market chart from TradingView. Only the selected
              public symbol is sent; your quantities and transaction history
              stay in Folio.
            </p>
            <button className="button primary" onClick={() => setChart(true)}>
              Load market chart <ArrowUpRight size={17} />
            </button>
          </div>
        )}
        <div className="market-chart-footer">
          <span>
            Internet required. Availability and data dates are shown inside the
            chart.
          </span>
          <div>
            {chart && (
              <button
                className="text-button"
                onClick={() => setReload((n) => n + 1)}
              >
                Reload chart
              </button>
            )}
            <a
              href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(chartSymbol)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open on TradingView <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </section>
      <section className="card scenario-card" id="crash">
        <div className="card-heading">
          <div>
            <div className="eyebrow">YOUR OWN SCENARIO</div>
            <h2>{t("Market crash simulator", "बाज़ार गिरावट सिम्युलेटर")}</h2>
            <p>
              {t(
                "Model a change across your entire portfolio, one sector or one stock.",
                "पूरे पोर्टफोलियो, एक सेक्टर या एक शेयर पर असर देखें।",
              )}
            </p>
          </div>
          <span className="badge">
            {t("Simulation · never saved", "सिर्फ अनुमान")}
          </span>
        </div>
        {!holdings.length ? (
          <Empty
            title="Add a purchase to explore a scenario"
            text="Your own holdings and saved prices will appear here."
          />
        ) : (
          <>
            <div className="scenario-controls">
              <label>
                {t("Apply price change to", "कीमतों में बदलाव")}
                <select
                  value={chosenTarget}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="all">
                    {t("All open holdings", "सभी शेयर")}
                  </option>
                  {sectorNames.map((n) => (
                    <option key={n} value={"sector:" + n}>
                      {t("Sector", "सेक्टर")} · {n}
                    </option>
                  ))}
                  {holdings.map((h) => (
                    <option key={h.symbol} value={h.symbol}>
                      {short(h.symbol)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="scenario-range">
                <label htmlFor="price-change">
                  Hypothetical price change{" "}
                  <b>
                    {change > 0 ? "+" : ""}
                    {change}%
                  </b>
                </label>
                <input
                  id="price-change"
                  type="range"
                  min="-50"
                  max="50"
                  step="0.5"
                  value={change}
                  onChange={(e) => setChange(Number(e.target.value))}
                />
                <div>
                  <span>−50%</span>
                  <span>Unchanged</span>
                  <span>+50%</span>
                </div>
              </div>
              <button
                className="button"
                onClick={() => {
                  setChange(0);
                  setTarget("all");
                }}
              >
                <RotateCcw size={15} /> Reset
              </button>
            </div>
            <div className="scenario-presets">
              {[-50, -30, -20, -10, 0, 10, 20].map((v) => (
                <button
                  className={`button small ${change === v ? "primary" : ""}`}
                  key={v}
                  onClick={() => setChange(v)}
                >
                  {v > 0 ? "+" : ""}
                  {v}%
                </button>
              ))}
            </div>
            {scenario.value !== null && portfolio.market_value !== null && (
              <div className="plot4">
                {(
                  [
                    [t("Saved", "दर्ज"), portfolio.market_value],
                    [t("Scenario", "अनुमान"), scenario.value],
                  ] as const
                ).map(([name, value]) => (
                  <div key={name}>
                    <span>{name}</span>
                    <i
                      style={{
                        width:
                          (100 * value) /
                            Math.max(
                              1,
                              portfolio.market_value!,
                              scenario.value!,
                            ) +
                          "%",
                      }}
                    />
                    <b>{currency(value)}</b>
                  </div>
                ))}
              </div>
            )}
            <div className="scenario-metrics" aria-live="polite">
              <div>
                <span>{t("Saved portfolio value", "दर्ज मूल्य")}</span>
                <strong>{currency(portfolio.market_value)}</strong>
              </div>
              <div className="scenario-result">
                <span>{t("Scenario value", "अनुमानित मूल्य")}</span>
                <strong>{currency(scenario.value)}</strong>
              </div>
              <div>
                <span>{t("Change from saved value", "मूल्य में बदलाव")}</span>
                <strong>
                  <Gain value={scenario.change} />
                </strong>
              </div>
              <div>
                <span>
                  {t("Scenario unrealized P/L", "अनुमानित लाभ / हानि")}
                </span>
                <strong>
                  <Gain value={scenario.gain} />
                </strong>
              </div>
            </div>
            <p className="scenario-explainer">
              {scenario.value === null
                ? "A complete scenario needs a saved price for every holding. Missing prices are not treated as zero."
                : (sector ||
                    (chosenTarget === "all"
                      ? t("All holdings", "सभी शेयर")
                      : short(chosenTarget))) +
                  " · " +
                  change +
                  "% · " +
                  t("Realized P/L stays at ", "बिक्री का लाभ/हानि वही रहेगा ") +
                  currency(portfolio.realized)}
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("Asset", "शेयर")}</th>
                    <th className="numeric">{t("Shares", "संख्या")}</th>
                    <th className="numeric">
                      {t("Saved value", "दर्ज मूल्य")}
                    </th>
                    <th className="numeric">
                      {t("Scenario value", "अनुमानित मूल्य")}
                    </th>
                    <th className="numeric">{t("Impact", "असर")}</th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map((h, i) => (
                    <tr key={h.symbol}>
                      <td>
                        <Stock symbol={h.symbol} index={i} />
                      </td>
                      <td className="numeric">{number(h.quantity)}</td>
                      <td className="numeric">{currency(h.market_value)}</td>
                      <td className="numeric">
                        {currency(scenario.rows[i].value)}
                      </td>
                      <td className="numeric">
                        <Gain value={scenario.rows[i].change} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="fine-print scenario-note">
              Illustrative sensitivity, based on saved prices which may be
              manual, sample or stale. This is not a market forecast. No sale,
              fee or tax is simulated.
            </p>
          </>
        )}
      </section>
      <section className="card">
        <div className="card-heading">
          <div>
            <h2>Know the price behind every number</h2>
            <p>
              Changing a saved price recalculates open holdings. Purchase and
              sale history stays intact.
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Holding</th>
                <th className="numeric">Saved price</th>
                <th>Source</th>
                <th>Price date</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h) => (
                <tr key={h.symbol}>
                  <td>
                    <Stock symbol={h.symbol} />
                  </td>
                  <td className="numeric">
                    {currency(h.price ? Number(h.price.price) : null)}
                  </td>
                  <td>
                    <Status text={h.status} />
                    <small className="table-sub">
                      {h.price?.source === "ALPHA_VANTAGE"
                        ? "Alpha Vantage · EOD"
                        : h.price?.source || "No source"}
                    </small>
                  </td>
                  <td>
                    {h.price ? date(h.price.as_of) : "—"}
                    {h.price?.error && (
                      <small className="table-sub negative">
                        Last refresh failed
                      </small>
                    )}
                  </td>
                  <td>
                    <button
                      className="button small"
                      onClick={() => inspect(h.symbol)}
                    >
                      Inspect / update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!holdings.length && (
          <Empty
            title="No open holdings"
            text="Record a buy to begin tracking prices."
          />
        )}
      </section>
      <details className="market-guide">
        <summary>How do prices work?</summary>
        <p>
          Set an INR valuation price from Holdings. The BSE chart shows
          end-of-day market context separately; it does not update your
          portfolio. Demo prices are synthetic, and what-if results are
          simulations. No API key is required.
        </p>
        <a
          href="https://www.tradingview.com/widget-docs/markets/asia-pacific/"
          target="_blank"
          rel="noopener noreferrer"
        >
          TradingView market coverage <ArrowUpRight size={14} />
        </a>
      </details>
    </>
  );
}
