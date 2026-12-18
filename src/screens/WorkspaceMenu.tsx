import {
  Bell,
  Search,
  MessagesSquare,
  Maximize,
  Minimize,
  Mic,
  Send,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  Holding,
  Portfolio,
  Transaction,
  Workspace,
} from "../../shared/types";
import { ask } from "../../shared/finance";
import { backupStatus, dataQuality, goalProgress } from "../../shared/insights";
import { useLanguage } from "../language";
import { judge } from "../api";
import { usePreferences } from "../preferences";
import {
  currency,
  date,
  Modal,
  stockNames,
  short,
  type Page,
  type UserProfile,
} from "../ui";

type Props = {
  portfolio: Portfolio;
  workspace: Workspace;
  profile: UserProfile;
  transactions: Transaction[];
  active: string;
  navigate: (p: Page, record?: string) => void;
  inspect: (h: Holding) => void;
  openTrade: (t: Transaction) => void;
  presenting: boolean;
  present: () => void;
};
type Popup = "Search" | "Notifications" | "Ask Folio";
export default function WorkspaceMenu(props: Props) {
  const { portfolio: p, workspace: w, profile, navigate } = props;
  const { label, t } = useLanguage();
  const [popup, set] = useState<Popup>();
  const { prefs } = usePreferences(profile);
  const notices: [string, Page, string?][] = [];
  const quality = dataQuality(p.holdings, w.sectors);
  const prices = quality.filter((r) => r.missing || r.review).length;
  if (prices)
    notices.push([
      t("Prices to check", "कीमतें जाँचें") + " · " + prices,
      "Holdings",
    ]);
  const sectors = quality.filter((r) => r.sector).length;
  if (sectors)
    notices.push([
      t("Missing sectors", "बिना सेक्टर") + " · " + sectors,
      "Analytics",
    ]);
  if (
    !judge &&
    (w.transaction_count || w.goal || w.records?.length) &&
    backupStatus(w.revision, prefs.backup).overdue
  )
    notices.push([t("Download a fresh backup", "नया बैकअप लें"), "Settings"]);
  if (
    props.active === "all" &&
    w.goal &&
    goalProgress(p.market_value, w.goal.target)?.remaining === 0
  )
    notices.push([
      t("Portfolio target reached", "पोर्टफोलियो लक्ष्य पूरा हुआ") +
        " · " +
        w.goal.name,
      "Overview",
    ]);
  for (const r of w.records || [])
    if (r.kind === "goal" && +r.saved >= +r.amount)
      notices.push([
        t("Savings target reached", "बचत लक्ष्य पूरा हुआ") + " · " + r.name,
        "Finances",
        r.id,
      ]);
  if (judge)
    notices.push([
      t(
        "Sample edits reset when you reload.",
        "रीलोड करने पर सैंपल फिर से खुलेगा।",
      ),
      "Overview",
    ]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open],.privacy-screen")
      ) {
        e.preventDefault();
        set("Search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const present = props.presenting
    ? t("Exit presentation", "प्रस्तुति बंद करें")
    : t("Presentation mode", "प्रस्तुति मोड");
  return (
    <div className="menu4">
      <button
        className="icon-button"
        title={label("Search") + " (Ctrl+K)"}
        aria-label={label("Search")}
        onClick={() => set("Search")}
      >
        <Search size={18} />
      </button>
      <button
        className="icon-button"
        title={label("Ask Folio")}
        aria-label={label("Ask Folio")}
        onClick={() => set("Ask Folio")}
      >
        <MessagesSquare size={18} />
      </button>
      <button
        className="icon-button"
        aria-label={label("Notifications")}
        title={label("Notifications")}
        onClick={() => set("Notifications")}
      >
        <Bell size={18} />
        {!!notices.length && <i>{notices.length}</i>}
      </button>
      <button
        className="icon-button"
        aria-label={present}
        title={present}
        onClick={props.present}
      >
        {props.presenting ? <Minimize size={18} /> : <Maximize size={18} />}
      </button>
      {popup && (
        <Modal title={label(popup)} onClose={() => set(undefined)}>
          {popup === "Ask Folio" ? (
            <Chat {...props} />
          ) : popup === "Search" ? (
            <Finder {...props} close={() => set(undefined)} />
          ) : (
            <div className="results4">
              {!notices.length ? (
                <p>{t("You’re up to date.", "सब अपडेट है।")}</p>
              ) : (
                notices.map(([msg, page, record], i) => (
                  <button
                    key={i}
                    onClick={() => {
                      set(undefined);
                      navigate(page, record);
                    }}
                  >
                    {msg}
                    <small>{label(page)} →</small>
                  </button>
                ))
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

function Finder({
  portfolio,
  transactions,
  workspace,
  active,
  navigate,
  inspect,
  openTrade,
  close,
}: Props & { close: () => void }) {
  const { t, label } = useLanguage();
  const [query, set] = useState("");
  const pages: Page[] = [
    "Overview",
    "Timeline",
    "Finances",
    "Report card",
    "Market & what-if",
    "Transactions",
    "Holdings",
    "Analytics",
    "Tax reports",
    "Audit history",
    "Settings",
  ];
  const rows: { title: string; info: string; run: () => void }[] = [];
  const matches = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  for (const page of pages)
    if (matches(page + " " + label(page)))
      rows.push({
        title: label(page),
        info: t("Page", "पृष्ठ"),
        run: () => navigate(page),
      });
  if (query.trim()) {
    for (const h of portfolio.holdings)
      if (
        matches(
          h.symbol +
            " " +
            (stockNames[short(h.symbol)] || "") +
            " " +
            (workspace.sectors[h.symbol] || ""),
        )
      )
        rows.push({
          title: h.symbol,
          info: label("Holdings") + " · " + currency(h.market_value),
          run: () => inspect(h),
        });
    for (const r of workspace.records || []) {
      if (
        r.kind === "dividend" &&
        active !== "all" &&
        active !== r.portfolio_id
      )
        continue;
      const name = r.kind === "dividend" ? r.symbol : r.name;
      if (matches(name + " " + r.kind + " " + r.amount))
        rows.push({
          title: name,
          info: label("Finances") + " · " + currency(+r.amount),
          run: () => navigate("Finances", r.id),
        });
    }
    for (const tr of transactions) {
      if (
        matches(
          [tr.symbol, tr.notes, tr.type, tr.trade_date, tr.price].join(" "),
        )
      )
        rows.push({
          title: tr.type + " · " + tr.symbol + " × " + tr.quantity,
          info: date(tr.trade_date) + " · " + t("Open trade", "लेनदेन खोलें"),
          run: () => openTrade(tr),
        });
    }
  }
  const [limit, more] = useState(30);
  return (
    <>
      <input
        autoFocus
        type="search"
        placeholder={t(
          "Pages, stocks, sectors, dates, notes, goals…",
          "पृष्ठ, शेयर, तारीख, नोट्स, लक्ष्य…",
        )}
        value={query}
        onChange={(e) => {
          set(e.target.value);
          more(30);
        }}
      />
      <div className="results4">
        {!rows.length && (
          <p>{t("No results in this view.", "कोई परिणाम नहीं मिला।")}</p>
        )}
        {rows.slice(0, limit).map((row, i) => (
          <button
            key={i}
            onClick={() => {
              close();
              row.run();
            }}
          >
            {row.title}
            <small>{row.info}</small>
          </button>
        ))}
        {rows.length > limit && (
          <button onClick={() => more(limit + 30)}>
            {t("Show more", "और देखें")}
          </button>
        )}
      </div>
    </>
  );
}

function Chat({ portfolio, workspace, active }: Props) {
  const { hi, t } = useLanguage();
  const [input, type] = useState("");
  const [messages, set] = useState<string[][]>([]);
  const [voice, setVoice] = useState("");
  const mic = useRef<{ abort: () => void } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages]);
  useEffect(() => () => mic.current?.abort(), []);
  function send(question: string) {
    if (!question.trim()) return;
    set([
      ...messages.slice(-11),
      [question, ask(question, portfolio, workspace, active, hi)],
    ]);
    type("");
  }
  type Recognition = new () => {
    processLocally: boolean;
    lang: string;
    start: () => void;
    abort: () => void;
    onresult: (e: { results: { transcript: string }[][] }) => void;
    onerror: () => void;
    onend: () => void;
  };
  const speech = window as Window & {
    SpeechRecognition?: Recognition;
    webkitSpeechRecognition?: Recognition;
  };
  const Speech = speech.SpeechRecognition || speech.webkitSpeechRecognition;
  function listen() {
    const unsupported = t(
      "Local speech unavailable. Type your question.",
      "स्थानीय आवाज़ सेवा उपलब्ध नहीं। कृपया लिखें।",
    );
    try {
      if (!Speech || mic.current) return;
      const s = new Speech();
      if (!("processLocally" in s)) return setVoice(unsupported);
      mic.current = s;
      s.lang = hi ? "hi-IN" : "en-IN";
      s.processLocally = true;
      s.onresult = (e: { results: { transcript: string }[][] }) => {
        type(e.results[0][0].transcript);
        setVoice("");
      };
      s.onerror = () => setVoice(unsupported);
      s.onend = () => {
        mic.current = null;
        setVoice((msg) => (msg === unsupported ? msg : ""));
      };
      s.start();
      setVoice(t("Listening…", "सुन रहा हूँ…"));
    } catch {
      mic.current = null;
      setVoice(unsupported);
    }
  }
  return (
    <>
      <p>
        {t(
          "Local rules use the selected portfolio. Try English, Hindi or Hinglish.",
          "उत्तर इसी पोर्टफोलियो और तय नियमों से बनते हैं। हिंदी या English में पूछें।",
        )}
      </p>
      <div className="chips4">
        {[
          t("Best stock", "सबसे अधिक लाभ"),
          t("20% fall", "20% गिरावट"),
          t("Dividends", "लाभांश"),
          t("Goal", "लक्ष्य"),
        ].map((s) => (
          <button className="button small" key={s} onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="chat4" aria-live="polite">
        {messages.map(([q, a], i) => (
          <div key={i}>
            <b>{q}</b>
            <p>{a}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        className="row4"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          autoFocus
          value={input}
          maxLength={250}
          placeholder={t(
            "Ask about a holding or total…",
            "अपने निवेश के बारे में पूछें…",
          )}
          onChange={(e) => type(e.target.value)}
        />
        {Speech && (
          <button
            className="icon-button"
            type="button"
            aria-label="On-device speech"
            onClick={listen}
          >
            <Mic size={18} />
          </button>
        )}
        <button className="button primary" aria-label={t("Send", "भेजें")}>
          <Send size={16} />
        </button>
      </form>
      {voice && <p>{voice}</p>}
    </>
  );
}
