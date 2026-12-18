import { Check } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "../../shared/types";
import { api, isDemo, judge, saveFile } from "../api";
import { ErrorBox, Status, type UserProfile } from "../ui";
import { WorkspaceSettings } from "./WorkspaceSettings";

import { useLanguage } from "../language";
export function SettingsPage({
  profile,
  workspace,
  saved,
  notify,
}: {
  profile: UserProfile;
  workspace: Workspace;
  saved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(profile.display_name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE IT YOURS</div>
          <h1>
            {t("Workspace settings", "खाते की सेटिंग्स")}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Your portfolios, security and the assumptions behind your
            calculations.
          </p>
        </div>
      </div>
      <div className="settings-grid">
        <section className="card settings-card">
          <h2>{t("Profile", "प्रोफ़ाइल")}</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await api("/profile", {
                  method: "PUT",
                  body: JSON.stringify({
                    display_name: name,
                    long_term_days: profile.long_term_days,
                  }),
                });
                await saved();
                notify("Profile saved.");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              {t("Display name", "आपका नाम")}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
              />
            </label>
            <label>
              {t("Email", "ईमेल")}
              <input value={profile.email} readOnly />
            </label>
            <label>
              {t("Base currency", "मुद्रा")}
              <input value="Indian rupee (INR)" readOnly />
            </label>
            <ErrorBox message={error} />
            <button className="button primary" disabled={busy}>
              <Check size={17} />
              {t("Save profile", "प्रोफ़ाइल सहेजें")}
            </button>
          </form>
        </section>
        <section className="card settings-card">
          <h2>{t("Connection details", "कनेक्शन का विवरण")}</h2>
          <div className="setting-row">
            <span>Security</span>
            <b>
              {judge
                ? "Judge demo · no account"
                : isDemo
                  ? "Firebase email/password"
                  : "Local account"}
            </b>
          </div>
          <div className="setting-row">
            <span>Storage</span>
            <b>
              {judge
                ? "Temporary · resets on reload"
                : isDemo
                  ? "This browser · local storage"
                  : "This computer · SQLite"}
            </b>
          </div>
          <div className="setting-row">
            <span>Market data</span>
            <Status text="MANUAL" />
          </div>
          <p className="muted">
            Open a holding to set a manual INR price. Sample prices are clearly
            labelled. The optional BSE chart is display-only; no provider key or
            broker account is needed.
          </p>
          <p className="fine-print">
            This app records completed equity trades. It does not execute
            orders, recommend investments or file tax returns. Corporate
            actions, derivatives and other currencies are outside this edition.
          </p>
        </section>
      </div>
      <WorkspaceSettings
        profile={profile}
        workspace={workspace}
        saved={saved}
        notify={notify}
      />
      {isDemo && !judge && (
        <section className="card settings-card">
          <h2>{t("Demo workspace", "डेमो खाता")}</h2>
          <p>
            Each browser has its own records. Download a JSON backup above
            before clearing data, changing devices or starting again.
          </p>
          <div className="heading-actions">
            <button
              className="button"
              onClick={async () => {
                try {
                  if (!localStorage.getItem("folio-browser-demo-v1"))
                    throw new Error(
                      "No previous guest-demo data was found in this browser.",
                    );
                  const { createDemoApi } = await import("../demo");
                  const backup = await createDemoApi(localStorage)("/backup");
                  saveFile(await backup.blob(), "folio-previous-demo.json");
                } catch (e) {
                  notify((e as Error).message);
                }
              }}
            >
              Export previous guest demo
            </button>
            {[true, false].map((sample) => (
              <button
                className="button"
                disabled={busy}
                key={String(sample)}
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Replace all records in this browser? Download a JSON backup first. This cannot be undone.",
                    )
                  )
                    return;
                  setBusy(true);
                  try {
                    await api("/demo/reset", {
                      method: "POST",
                      body: JSON.stringify({ sample }),
                    });
                    window.location.reload();
                  } catch (e) {
                    setError((e as Error).message);
                    setBusy(false);
                  }
                }}
              >
                {sample ? "Reset sample portfolio" : "Start empty workspace"}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
