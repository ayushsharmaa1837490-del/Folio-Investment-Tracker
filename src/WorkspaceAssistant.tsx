import { useState } from "react";
import { Download, HelpCircle } from "lucide-react";
import type { Workspace } from "../shared/types";
import { backupStatus } from "../shared/insights";
import { api, saveFile } from "./api";
import { usePreferences } from "./preferences";
import { useLanguage } from "./language";
import { ErrorBox, isoToday, type Page, type UserProfile } from "./ui";

const steps: { page: Page; title: string; text: string }[] = [
  {
    page: "Overview",
    title: "Welcome to your guided demo",
    text: "Start with a sample or your own records. Open Portfolio health to see the score, preview a sale or try the SIP calculator. The guide leaves your ledger untouched.",
  },
  {
    page: "Transactions",
    title: "Record a transaction",
    text: "Choose Add transaction for a BUY or SELL. Enter shares, price and date. CSV import previews your rows before saving. Sales above your available shares are rejected.",
  },
  {
    page: "Holdings",
    title: "Review holdings and prices",
    text: "Open a holding to inspect FIFO lots or save a price. Use Bulk prices to preview a CSV and update several holdings together. Prices are manual or sample values.",
  },
  {
    page: "Tax reports",
    title: "Explain a sale with FIFO Replay",
    text: "Choose a financial year with sales, then open FIFO Replay beside a sale. Follow the earliest purchase lots, allocated fees and realized gain. The sample has sales in the current financial year.",
  },
  {
    page: "Market & what-if",
    title: "Try a hypothetical change",
    text: "Open Crash simulator. Select one sector and try −30%. Compare values without saving a transaction or changing any prices.",
  },
  {
    page: "Settings",
    title: "Export and protect your work",
    text: "Download a JSON backup here. You can also export CSV and PDF from Tax reports. Keep the backup file before switching browsers. Replay this guide whenever you need it.",
  },
];

export function GuidedDemo({
  profile,
  navigate,
}: {
  profile: UserProfile;
  navigate: (page: Page) => void;
}) {
  const { prefs, update } = usePreferences(profile);
  const [step, setStep] = useState<number | null>(prefs.tourSeen ? null : 0);
  const { t, label, hi } = useLanguage();
  const notes = [
    "स्कोर देखें, बिक्री का अनुमान लगाएँ या SIP कैलकुलेटर खोलें।",
    "लेनदेन में तारीख, शेयर, मात्रा और कीमत भरें।",
    "शेयर चुनकर FIFO और दर्ज कीमतें देखें। एक से अधिक कीमतें CSV से अपडेट करें।",
    "वित्त वर्ष चुनें और FIFO Replay में हर बिक्री का हिसाब देखें।",
    "बाज़ार में एक शेयर या पूरे सेक्टर की गिरावट का असर देखें।",
    "JSON बैकअप डाउनलोड करें। पोर्टफोलियो की PDF रिपोर्ट कार्ड से मिलेगी।",
  ];
  const [error, setError] = useState("");
  function finish() {
    setStep(null);
    try {
      update({ tourSeen: true });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function go(index: number) {
    setStep(index);
    navigate(steps[index].page);
  }
  return (
    <div className="workspace-help">
      <ErrorBox message={error} />
      {step == null ? (
        <button
          className="text-button"
          onClick={() => {
            setError("");
            go(0);
          }}
        >
          <HelpCircle size={16} /> {t("Guided demo", "डेमो गाइड")}
        </button>
      ) : (
        <section className="guided-demo" aria-label="Guided demo">
          <div aria-live="polite">
            <span className="eyebrow">
              {t("GUIDED DEMO", "डेमो गाइड")} · {step + 1} / {steps.length}
            </span>
            <h2>{hi ? label(steps[step].page) : steps[step].title}</h2>
            <p>{hi ? notes[step] : steps[step].text}</p>
          </div>
          <div className="heading-actions">
            <button className="text-button" onClick={finish}>
              {t("Skip guide", "छोड़ें")}
            </button>
            <button
              className="button small"
              disabled={step === 0}
              onClick={() => go(step - 1)}
            >
              {t("Back", "पीछे")}
            </button>
            <button
              className="button primary small"
              onClick={() =>
                step === steps.length - 1 ? finish() : go(step + 1)
              }
            >
              {step === steps.length - 1
                ? t("Finish guide", "समाप्त करें")
                : t("Next · ", "आगे · ") + label(steps[step + 1].page)}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export function BackupReminder({
  profile,
  workspace,
  saved,
  compact = false,
}: {
  profile: UserProfile;
  workspace: Workspace;
  saved: () => Promise<void>;
  compact?: boolean;
}) {
  const { prefs, update } = usePreferences(profile);
  const status = backupStatus(workspace.revision, prefs.backup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const hasData =
    (workspace.transaction_count || 0) > 0 ||
    !!workspace.records?.length ||
    !!workspace.goal ||
    workspace.accounts.length > 1;
  if (compact && (!hasData || !status.overdue) && !error && !message)
    return null;
  return (
    <section
      className={compact ? "backup-reminder" : "backup-status"}
      aria-label="Backup status"
    >
      <div>
        <b>{compact ? "Keep a copy of your workspace" : "Backup reminder"}</b>
        <p>
          {prefs.backup
            ? `Last export: ${new Date(prefs.backup.at).toLocaleString("en-IN")}. `
            : "No backup export recorded in this browser. "}
          {status.changes == null
            ? "Export a fresh copy."
            : status.changes
              ? `${status.changes} saved change${status.changes === 1 ? "" : "s"} since that export.`
              : status.overdue
                ? "A week has passed; keep a fresh copy."
                : "No saved changes since that export."}
        </p>
        {!compact && (
          <p className="fine-print">
            Counts changes across all portfolios. This browser records when an
            export is requested; check that the file finishes downloading.
            Reminders are per account and device.
          </p>
        )}
      </div>
      <button
        className="button small"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          setMessage("");
          let exported = false;
          try {
            const backup = await api<{ revision: number; exported_at: string }>(
              "/backup",
            );
            saveFile(
              new Blob([JSON.stringify(backup)], {
                type: "application/json",
              }),
              `folio-backup-${isoToday()}.json`,
            );
            exported = true;
            update({
              backup: { revision: backup.revision, at: backup.exported_at },
            });
            await saved();
            setMessage("Backup export requested. Check your Downloads folder.");
          } catch (e) {
            setError(
              `${exported ? "The file export was requested, but the reminder could not be refreshed. " : ""}${(e as Error).message}`,
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <Download size={16} />
        {busy ? "Exporting…" : "Download JSON backup"}
      </button>
      <ErrorBox message={error} />
      {message && (
        <p role="status" className="positive">
          {message}
        </p>
      )}
    </section>
  );
}
