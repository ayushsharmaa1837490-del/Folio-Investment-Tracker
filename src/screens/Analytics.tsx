import { ChartPie, ShieldCheck } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Portfolio, Workspace } from "../../shared/types";
import { SectorForm } from "./SectorForm";
import { colors, currency, Empty, Gain, Stock } from "../ui";

import { useLanguage } from "../language";
export function Analytics({
  portfolio,
  workspace,
  saved,
}: {
  portfolio: Portfolio;
  workspace: Workspace;
  saved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const sectors = new Map<string, number>();
  for (const h of portfolio.holdings) {
    const sector = workspace.sectors[h.symbol] || "Unclassified";
    sectors.set(sector, (sectors.get(sector) || 0) + h.cost_basis);
  }
  const allocation = [...sectors]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const symbols = [
    ...new Set([
      ...portfolio.holdings.map((h) => h.symbol),
      ...portfolio.matches.map((m) => m.symbol),
    ]),
  ];
  const contributions = symbols.map((symbol) => ({
    symbol,
    realized: portfolio.matches
      .filter((m) => m.symbol === symbol)
      .reduce((sum, m) => sum + m.gain, 0),
    holding: portfolio.holdings.find((h) => h.symbol === symbol),
  }));
  const share = (cost: number) =>
    portfolio.cost_basis ? (cost / portfolio.cost_basis) * 100 : 0;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">UNDERSTAND YOUR EXPOSURE</div>
          <h1>
            {t("Portfolio insights", "पोर्टफोलियो विश्लेषण")}
            <span className="heading-dot">.</span>
          </h1>
          <p>Sector allocation, concentration and the sources of your gains.</p>
        </div>
        <ChartPie size={30} />
      </div>
      {!symbols.length ? (
        <Empty
          title="Your insights start with a trade"
          text="Record transactions to see your allocation and gain contributions."
        />
      ) : (
        <>
          <div className="report-metrics">
            <div className="metric main-metric">
              <div className="metric-label">Largest holding</div>
              <strong>
                {share(portfolio.holdings[0]?.cost_basis || 0).toFixed(1)}%
              </strong>
              <p>
                {portfolio.holdings[0]?.symbol || "No open holdings"} · by open
                cost basis
              </p>
            </div>
            <div className="metric">
              <div className="metric-label">Top three holdings</div>
              <strong>
                {share(
                  portfolio.holdings
                    .slice(0, 3)
                    .reduce((s, h) => s + h.cost_basis, 0),
                ).toFixed(1)}
                %
              </strong>
              <p>Concentration of invested capital</p>
            </div>
            <div className="metric">
              <div className="metric-label">Unclassified exposure</div>
              <strong>
                {share(sectors.get("Unclassified") || 0).toFixed(1)}%
              </strong>
              <p>Assign sectors below for a complete breakdown</p>
            </div>
          </div>
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>{t("Sector allocation", "सेक्टर का वितरण")}</h2>
                <p>Based on remaining purchase cost, including fees</p>
              </div>
              <span className="badge">User-assigned sectors</span>
            </div>
            <div className="sector-layout">
              <div className="sector-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={allocation}
                      dataKey="value"
                      innerRadius={65}
                      outerRadius={95}
                      paddingAngle={3}
                    >
                      {allocation.map((a, i) => (
                        <Cell key={a.name} fill={colors[i % colors.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => currency(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sector-bars">
                {allocation.map((a, i) => (
                  <div key={a.name}>
                    <div>
                      <span>{a.name}</span>
                      <b>{share(a.value).toFixed(1)}%</b>
                    </div>
                    <div className="exposure-track">
                      <span
                        style={{
                          width: `${share(a.value)}%`,
                          background: colors[i % colors.length],
                        }}
                      />
                    </div>
                    <small>{currency(a.value)}</small>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="card">
            <div className="card-heading">
              <div>
                <h2>
                  {t("Gain / loss contributions", "लाभ और हानि का योगदान")}
                </h2>
                <p>All recorded sales and current open holdings in this view</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Sector</th>
                    <th className="numeric">Realized</th>
                    <th className="numeric">Unrealized</th>
                    <th className="numeric">Open cost share</th>
                  </tr>
                </thead>
                <tbody>
                  {contributions.map((c) => (
                    <tr key={c.symbol}>
                      <td>
                        <Stock symbol={c.symbol} />
                      </td>
                      <td>
                        <SectorForm
                          symbol={c.symbol}
                          sector={workspace.sectors[c.symbol]}
                          saved={saved}
                        />
                      </td>
                      <td className="numeric">
                        <Gain value={c.realized} />
                      </td>
                      <td className="numeric">
                        <Gain value={c.holding ? c.holding.unrealized : 0} />
                      </td>
                      <td className="numeric">
                        {share(c.holding?.cost_basis || 0).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <datalist id="sector-options">
            {[
              "Technology",
              "Financial services",
              "Energy",
              "Consumer goods",
              "Automotive",
              "Healthcare",
              "Industrials",
              "Utilities",
              "Unclassified",
            ].map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <div className="footnote">
            <ShieldCheck size={16} />
            Exposure is descriptive. Price source and freshness are shown under
            Holdings; missing prices leave unrealized gains unavailable.
          </div>
        </>
      )}
    </>
  );
}
