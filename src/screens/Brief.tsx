import {
  Calculator,
  ChartNoAxesCombined,
  ChevronRight,
  Sparkles,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../language";
import { health } from "../../shared/planning";
import { goalProgress } from "../../shared/insights";
import type { InvestmentGoal, Portfolio, Workspace } from "../../shared/types";
import { currency, Modal, short, type Page } from "../ui";
import type { Tool } from "./Planning";

export function ToolLinks({
  open,
  empty = false,
}: {
  open: (name: Tool) => void;
  empty?: boolean;
}) {
  const { label } = useLanguage();
  return (
    <div className="tool-links">
      <button onClick={() => open("Sell simulator")} disabled={empty}>
        <ChartNoAxesCombined size={16} />
        {label("Sell simulator")}
      </button>
      <button onClick={() => open("SIP calculator")}>
        <Calculator size={16} />
        {label("SIP calculator")}
      </button>
      <button onClick={() => open("Bulk prices")} disabled={empty}>
        <Upload size={16} />
        {label("Bulk prices")}
      </button>
    </div>
  );
}

export function Brief({
  portfolio: p,
  workspace,
  goal,
  navigate,
  open,
}: {
  portfolio: Portfolio;
  workspace: Workspace;
  goal?: InvestmentGoal | null;
  navigate: (page: Page) => void;
  open: (tool: Tool) => void;
}) {
  const [show, setShow] = useState(false);
  const { t, hi } = useLanguage();
  const h = health(p.holdings, workspace.sectors);
  const progress = goal && goalProgress(p.market_value, goal.target);
  if (!h) return <ToolLinks open={open} empty={!p.holdings.length} />;
  const parts = [
    [
      "Holding spread",
      h.spread,
      40,
      "Share of invested cost outside your largest holding.",
    ],
    [
      "Sector balance",
      h.balance,
      30,
      "Share of total cost in known sectors outside the largest sector.",
    ],
    [
      "Data quality",
      h.quality,
      30,
      "Two checks per holding, a current saved price and a known sector.",
    ],
  ] as const;
  return (
    <section className="card brief">
      <div className="brief-main">
        <div className="brief-title">
          <Sparkles size={18} />
          <h2>{t("Folio Assistant", "फ़ोलियो सहायक")}</h2>
          <span>{t("Rule-based", "नियम आधारित")}</span>
        </div>
        <p>
          {hi ? (
            <>
              {short(h.largest)} में निवेश का {h.share.toFixed(1)}% है।{" "}
              {p.unrealized == null
                ? "छूटी कीमतें जोड़ें।"
                : "खुले शेयरों का लाभ/हानि " +
                  currency(p.unrealized) +
                  "।"}{" "}
              {progress &&
                "लक्ष्य " +
                  progress.percent +
                  "% पूरा। शेष " +
                  currency(progress.remaining)}
            </>
          ) : (
            <>
              <b>{short(h.largest)}</b> accounts for{" "}
              <b>{h.share.toFixed(1)}%</b> of invested capital.
              {p.unrealized == null
                ? " Add missing prices to see the full gain or loss."
                : " Open positions show " +
                  (p.unrealized >= 0 ? "a gain of " : "a loss of ") +
                  currency(Math.abs(p.unrealized)) +
                  "."}
              {progress &&
                (progress.remaining === 0
                  ? " Your goal is reached."
                  : " You’re " +
                    progress.percent +
                    "% of the way to your goal, with " +
                    currency(progress.remaining) +
                    " left.")}
            </>
          )}
        </p>
        <button
          className="text-button"
          onClick={() =>
            h.review
              ? document
                  .getElementById("data-check")
                  ?.scrollIntoView({ block: "center" })
              : navigate("Analytics")
          }
        >
          {hi
            ? h.review
              ? h.review + " होल्डिंग्स जाँचें"
              : h.sectors + " सेक्टर देखें"
            : h.review
              ? "Check " +
                h.review +
                (h.review === 1 ? " holding" : " holdings")
              : "Explore " +
                h.sectors +
                (h.sectors === 1 ? " sector" : " sectors")}{" "}
          <ChevronRight size={15} />
        </button>
      </div>
      <button
        className="score"
        title="See the scoring formula"
        onClick={() => setShow(true)}
      >
        <span
          className="score-ring"
          style={{
            background:
              "conic-gradient(var(--accent) " + h.score + "%, var(--line) 0)",
          }}
        >
          <span>
            {h.score}
            <small>/100</small>
          </span>
        </span>
        <span>
          <b>{t("Portfolio health", "पोर्टफोलियो स्कोर")}</b>
          <small>{t("Educational score", "शैक्षिक अंक")}</small>
          <span className="text-button">
            {t("How it works", "गणना देखें")} <ChevronRight size={14} />
          </span>
        </span>
      </button>
      <ToolLinks open={open} />
      {show && (
        <Modal
          title="Portfolio health score"
          subtitle="Educational breakdown for this view"
          onClose={() => setShow(false)}
        >
          <strong className="explanation-total">{h.score} / 100</strong>
          {parts.map(([name, points, max, why]) => (
            <div className="rubric" key={name}>
              <div>
                <b>{name}</b>
                <b>
                  {points} / {max}
                </b>
              </div>
              <progress max={max} value={points} />
              <p>{why}</p>
            </div>
          ))}
          <p className="fine-print">
            Each fraction is multiplied by its maximum and rounded. Prices older
            than seven days or flagged for review fail the price check. This
            custom score does not predict returns or safety.
          </p>
        </Modal>
      )}
    </section>
  );
}
