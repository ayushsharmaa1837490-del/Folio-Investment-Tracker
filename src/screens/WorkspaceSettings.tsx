import { Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "../../shared/types";
import { api, isDemo, judge } from "../api";
import { ErrorBox, isoToday, Modal, type UserProfile } from "../ui";
import { BackupReminder } from "../WorkspaceAssistant";

export function WorkspaceSettings({
  profile,
  workspace,
  saved,
  notify,
}: {
  profile: UserProfile;
  workspace: Workspace;
  saved: () => Promise<void>;
  notify: (s: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState({ name: "", broker: "" });
  const [policy, setPolicy] = useState({
    name: "",
    effective_from: isoToday(),
    long_term_days: 365,
    notes: "",
  });
  const [backup, setBackup] = useState<any>(null);
  async function save(path: string, body: unknown, message: string) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
      await saved();
      notify(message);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <ErrorBox message={error} />
      <div className="settings-grid workspace-settings">
        <section className="card settings-card">
          <h2>Portfolios & broker accounts</h2>
          <p className="muted">
            Each portfolio has its own FIFO queue. Use All portfolios for a
            consolidated view.
          </p>
          {workspace.accounts.map((a) => (
            <div className="setting-row" key={a.id}>
              <b>{a.name}</b>
              <span>{a.broker || "Personal portfolio"}</span>
            </div>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await save(
                  "/accounts",
                  account,
                  "Portfolio created. Select it from the top bar.",
                )
              )
                setAccount({ name: "", broker: "" });
            }}
          >
            <label>
              Portfolio name
              <input
                value={account.name}
                maxLength={60}
                required
                onChange={(e) =>
                  setAccount({ ...account, name: e.target.value })
                }
              />
            </label>
            <label>
              Broker label (optional)
              <input
                value={account.broker}
                maxLength={60}
                onChange={(e) =>
                  setAccount({ ...account, broker: e.target.value })
                }
              />
            </label>
            <button className="button primary" disabled={busy}>
              <Plus size={16} />
              Create portfolio
            </button>
          </form>
        </section>
        <section className="card settings-card">
          <h2>Portable backup</h2>
          <p className="muted">
            Download your trades, portfolios, prices, sectors, policy versions
            and goals, historical prices, dividends, assets and debts. The file
            excludes passwords, login tokens and recovery keys.
          </p>
          <BackupReminder
            profile={profile}
            workspace={workspace}
            saved={saved}
          />
          {!judge && (
            <label className="backup-upload">
              Restore to an empty workspace
              <input
                type="file"
                accept=".json,application/json"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 5000000)
                      throw new Error("Backup must be below 5 MB.");
                    const body = JSON.parse(await file.text());
                    if (
                      body.format !== "folio-v2" ||
                      !Array.isArray(body.transactions)
                    )
                      throw new Error("Choose a Folio v2 backup.");
                    setBackup(body);
                    setError("");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
            </label>
          )}
          {!judge && (
            <p className="fine-print">
              Restore never merges with existing trades. Historical audit events
              stay in the original workspace.{" "}
              {isDemo
                ? "Restore into an empty browser workspace."
                : "Your backup can be restored into a new local account."}
            </p>
          )}
          <div className="info-box">
            <ShieldCheck size={18} />
            {judge
              ? "Temporary demo. Use sample data here. Exit or reload to discard edits."
              : isDemo
                ? "Firebase verifies your login; these records stay on this device and are not encrypted in browser storage. There is no cloud sync. Clearing site data removes them. Download a backup before switching devices."
                : "Keep this financial-data file somewhere private. Records are saved on this computer; download a backup before moving to another computer."}
          </div>
        </section>
      </div>
      <section className="card settings-card">
        <h2>Versioned holding policies</h2>
        <p className="muted">
          The sale date chooses the policy. A new version preserves earlier
          versions; a backdated effective date recalculates affected past sales.
          These thresholds are your accounting assumptions, not verified tax
          law.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Version</th>
                <th>Effective from</th>
                <th>LTCG threshold</th>
                <th>Assumptions</th>
              </tr>
            </thead>
            <tbody>
              {workspace.policies.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <b>
                      {i + 1}. {p.name}
                    </b>
                    <small className="table-sub">{p.id}</small>
                  </td>
                  <td>{p.effective_from}</td>
                  <td>More than {p.long_term_days} days</td>
                  <td>{p.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save(
                "/policies",
                policy,
                "Policy version added. Reports use the effective sale date.",
              )
            )
              setPolicy({ ...policy, name: "", notes: "" });
          }}
        >
          <div className="form-grid">
            <label>
              Version name
              <input
                value={policy.name}
                onChange={(e) => setPolicy({ ...policy, name: e.target.value })}
                maxLength={60}
                required
              />
            </label>
            <label>
              Effective date
              <input
                type="date"
                value={policy.effective_from}
                min="1900-01-01"
                onChange={(e) =>
                  setPolicy({ ...policy, effective_from: e.target.value })
                }
                required
              />
            </label>
            <label>
              Long-term threshold (days)
              <input
                type="number"
                min={1}
                max={3650}
                value={policy.long_term_days}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    long_term_days: Number(e.target.value),
                  })
                }
                required
              />
            </label>
            <label>
              Assumptions / source note
              <input
                value={policy.notes}
                maxLength={500}
                onChange={(e) =>
                  setPolicy({ ...policy, notes: e.target.value })
                }
                placeholder="Explain why this policy applies"
                required
              />
            </label>
          </div>
          <button className="button primary" disabled={busy}>
            Add policy version
          </button>
        </form>
      </section>
      {backup && (
        <Modal
          title="Restore this backup?"
          subtitle={`${backup.transactions.length} trades · ${backup.accounts?.length || 0} portfolios`}
          onClose={() => setBackup(null)}
        >
          <p>
            Folio will validate every trade and replace the portfolios, prices,
            sectors, policies, price history and financial records in this
            workspace. A backup without a main goal clears it. Restore requires
            an empty ledger and no financial records.
          </p>
          <ErrorBox message={error} />
          <button
            className="button primary full"
            disabled={busy}
            onClick={async () => {
              if (
                await save(
                  "/backup/restore",
                  backup,
                  "Backup restored and calculations verified.",
                )
              )
                setBackup(null);
            }}
          >
            Validate and restore
          </button>
        </Modal>
      )}
    </>
  );
}
