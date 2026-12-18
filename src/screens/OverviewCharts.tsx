import { ArrowUpRight } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Portfolio } from "../../shared/types";
import { colors, currency, date, short, type Page } from "../ui";
import { useLanguage } from "../language";
export default function OverviewCharts({
  portfolio: p,
  navigate,
}: {
  portfolio: Portfolio;
  navigate: (p: Page) => void;
}) {
  const { t } = useLanguage();
  const allocation = p.holdings.map((h) => ({
    name: short(h.symbol),
    value: h.cost_basis,
  }));
  return (
    <div className="chart-row">
      <section className="card growth-card">
        <div className="card-heading">
          <div>
            <h2>{t("Capital over time", "समय के साथ निवेश")}</h2>
            <p>Remaining cost basis from your transaction history</p>
          </div>
          <span className="subtle-label">ALL TIME</span>
        </div>
        <div className="chart-legend">
          <span>
            <i className="legend-dot" style={{ background: "#85c84a" }} />
            Invested capital
          </span>
          <span className="muted">
            Recorded trades · not a market-price chart
          </span>
        </div>
        <div className="area-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={p.history}
              margin={{ top: 15, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#94cd63" stopOpacity={0.28} />
                  <stop offset="1" stopColor="#94cd63" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 5"
                vertical={false}
                stroke="#e9edf0"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                minTickGap={55}
                tick={{ fontSize: 12, fill: "#8b939e" }}
                tickFormatter={(v) =>
                  new Date(v).toLocaleDateString("en-IN", {
                    month: "short",
                    year: "2-digit",
                  })
                }
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={62}
                tick={{ fontSize: 12, fill: "#8b939e" }}
                tickFormatter={(v) =>
                  `₹${v >= 100000 ? (v / 100000).toFixed(1) + "L" : (v / 1000).toFixed(0) + "k"}`
                }
              />
              <Tooltip
                formatter={(value) => [currency(Number(value)), "Cost basis"]}
                labelFormatter={(v) => date(String(v))}
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid #e5e9ee",
                  fontSize: 13,
                }}
              />
              <Area
                type="stepAfter"
                dataKey="cost_basis"
                stroke="#80b94c"
                strokeWidth={2.5}
                fill="url(#chartFill)"
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="card allocation-card">
        <div className="card-heading">
          <div>
            <h2>{t("Asset allocation", "निवेश वितरण")}</h2>
            <p>{t("By invested capital", "निवेश लागत के अनुसार")}</p>
          </div>
          <button
            className="icon-button"
            title="View holdings"
            aria-label="View holdings"
            onClick={() => navigate("Holdings")}
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
        <div className="donut">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={allocation}
                dataKey="value"
                innerRadius={62}
                outerRadius={83}
                paddingAngle={4}
                stroke="none"
              >
                {allocation.map((a, i) => (
                  <Cell key={a.name} fill={colors[i % colors.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => currency(Number(v))} />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-center">
            <strong>{p.holdings.length}</strong>
            <span>holdings</span>
          </div>
        </div>
        <div className="allocation-legend">
          {allocation.slice(0, 6).map((a, i) => (
            <div key={a.name}>
              <span>
                <i className="legend-dot" style={{ background: colors[i] }} />
                {a.name}
              </span>
              <b>
                {p.cost_basis
                  ? ((a.value / p.cost_basis) * 100).toFixed(1)
                  : "0"}
                %
              </b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
