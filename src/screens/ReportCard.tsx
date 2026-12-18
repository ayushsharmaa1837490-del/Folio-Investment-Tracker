import { useState } from "react";
import { Download } from "lucide-react";
import type { Portfolio, Workspace } from "../../shared/types";
import { balances, ranking } from "../../shared/finance";
import { health } from "../../shared/planning";
import { goalProgress } from "../../shared/insights";
import {
  currency,
  date,
  ErrorBox,
  Gain,
  isoToday,
  type UserProfile,
} from "../ui";
import { saveFile } from "../api";
import { useLanguage } from "../language";

export function reportData(
  p: Portfolio,
  w: Workspace,
  active: string,
  profile: UserProfile,
) {
  const score = health(p.holdings, w.sectors);
  const sorted = ranking(p);
  const groups = new Map<string, number>();
  for (const h of p.holdings) {
    const name = w.sectors[h.symbol] || "Unclassified";
    groups.set(name, (groups.get(name) || 0) + h.cost_basis);
  }
  const sectors = [...groups]
    .sort((a, b) => b[1] - a[1])
    .map(([name, cost]) => ({
      name,
      percent: p.cost_basis ? (100 * cost) / p.cost_basis : 0,
    }));
  const goals =
    active === "all"
      ? (w.records || []).flatMap((r) =>
          r.kind === "goal"
            ? [
                {
                  name: r.name,
                  percent: goalProgress(+r.saved, r.amount)?.percent ?? null,
                },
              ]
            : [],
        )
      : [];
  if (w.goal && active === "all")
    goals.unshift({
      name: w.goal.name,
      percent: goalProgress(p.market_value, w.goal.target)?.percent ?? null,
    });
  const totals = balances(w.records || [], p.market_value, active);
  return {
    p,
    score,
    goals,
    totals,
    sectors,
    best: sorted[0],
    worst: sorted.at(-1),
    name: profile.display_name,
    sample: profile.demo,
    account: w.accounts.find((a) => a.id === active)?.name || "All portfolios",
  };
}
export type CardData = ReturnType<typeof reportData>;
export default function ReportCard({
  portfolio: p,
  workspace: w,
  active,
  profile,
}: {
  portfolio: Portfolio;
  workspace: Workspace;
  active: string;
  profile: UserProfile;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { t, label } = useLanguage();
  const data = reportData(p, w, active, profile);
  const { score, goals, sectors, totals, best, worst } = data;
  async function download() {
    setBusy(true);
    setError("");
    try {
      const { makeCard } = await import("../reportPdf");
      saveFile(await makeCard(data), "Folio-" + isoToday() + ".pdf");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {date(p.as_of)} · {data.account}
          </div>
          <h1>{label("Report card")}</h1>
        </div>
        <button className="button primary" disabled={busy} onClick={download}>
          <Download size={17} />
          {busy ? "…" : t("Download PDF", "PDF डाउनलोड करें")}
        </button>
      </div>
      <ErrorBox message={error} />
      <section className="card panel4">
        <div className="row4">
          <h2>{profile.display_name}</h2>
          <b>
            {t("Educational score", "शैक्षिक स्कोर")} ·{" "}
            {score ? score.score + "/100" : "—"}
          </b>
        </div>
        <div className="stats4">
          <div>
            {t("Portfolio value", "कुल मूल्य")}
            <b>{currency(p.market_value)}</b>
          </div>
          <div>
            {t("Invested", "लागत")}
            <b>{currency(p.cost_basis)}</b>
          </div>
          <div>
            {label("Dividends")}
            <b>{currency(totals.income)}</b>
          </div>
        </div>
        <div className="line4">
          {t("Unrealized P/L", "कागज़ी लाभ/हानि")}
          <Gain value={p.unrealized} />
        </div>
        <div className="line4">
          {t("Realized this FY", "वित्त वर्ष की बिक्री का लाभ/हानि")}
          <Gain value={p.realized_fy} />
        </div>
        {active === "all" && (
          <div className="line4">
            {label("Net worth")}
            <b>{currency(totals.worth)}</b>
          </div>
        )}
        <h3>
          {t(
            "Open gains and losses · priced holdings",
            "उपलब्ध कीमतों पर लाभ और हानि",
          )}
        </h3>
        {[best, worst].map(
          (h, i) =>
            h && (
              <div className="line4" key={i}>
                {i ? t("Lowest", "न्यूनतम") : t("Highest", "अधिकतम")} ·{" "}
                {h.symbol}
                <Gain value={h.unrealized} />
              </div>
            ),
        )}
        <h3>{t("Sectors by invested cost", "लागत के अनुसार सेक्टर")}</h3>
        {[...sectors, ...goals].map((r, i) => (
          <div className="line4" key={i}>
            <span>
              {i >= sectors.length ? t("Goal · ", "लक्ष्य · ") : ""}
              {r.name}
            </span>
            <progress max="100" value={r.percent ?? 0} />
            <b>{r.percent == null ? "—" : r.percent.toFixed(1) + "%"}</b>
          </div>
        ))}
        <p>
          {t(
            "Based on saved prices. A missing price leaves the total unavailable. PDF captions are in English.",
            "दर्ज कीमतों पर आधारित। कीमत छूटने पर कुल मूल्य उपलब्ध नहीं होगा। PDF के शीर्षक अंग्रेजी में हैं।",
          )}
        </p>
      </section>
    </>
  );
}
