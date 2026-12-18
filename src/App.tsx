import {
  ArrowLeftRight,
  CalendarDays,
  Landmark,
  NotebookTabs,
  ChartPie,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronRight,
  Eye,
  FileText,
  History,
  Info,
  Layers3,
  LayoutDashboard,
  Leaf,
  LoaderCircle,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type {
  Holding,
  Portfolio,
  Transaction,
  Workspace,
} from "../shared/types";
import { api, isDemo, judge, scopePath } from "./api";
import { DisplayButtons, PrivacyScreen } from "./DisplayButtons";
import { useLanguage } from "./language";
import WorkspaceMenu from "./screens/WorkspaceMenu";
const Timeline = lazy(() => import("./screens/Timeline"));
const Finances = lazy(() => import("./screens/Finances"));
const ReportCard = lazy(() => import("./screens/ReportCard"));
import { Brief, ToolLinks } from "./screens/Brief";
import type { Tool } from "./screens/Planning";
const Planning = lazy(() => import("./screens/Planning"));
import { Auth } from "./screens/Auth";
import { HoldingDetail, HoldingsTable } from "./screens/Holdings";
import { Overview } from "./screens/Overview";
import { PortfolioTools } from "./screens/OverviewTools";
import { BackupReminder, GuidedDemo } from "./WorkspaceAssistant";
import {
  currency,
  date,
  ErrorBox,
  Logo,
  Modal,
  number,
  short,
  type Page,
  type UserProfile,
} from "./ui";
const Analytics = lazy(() =>
  import("./screens/Analytics").then((m) => ({ default: m.Analytics })),
);
const AuditHistory = lazy(() =>
  import("./screens/Audit").then((m) => ({ default: m.AuditHistory })),
);
const ImportTrades = lazy(() =>
  import("./screens/Import").then((m) => ({ default: m.ImportTrades })),
);
const Ledger = lazy(() =>
  import("./screens/Ledger").then((m) => ({ default: m.Ledger })),
);
const Market = lazy(() =>
  import("./screens/Market").then((m) => ({ default: m.Market })),
);
const TaxReport = lazy(() =>
  import("./screens/Reports").then((m) => ({ default: m.TaxReport })),
);
const SettingsPage = lazy(() =>
  import("./screens/Settings").then((m) => ({ default: m.SettingsPage })),
);
const TransactionForm = lazy(() =>
  import("./screens/Transactions").then((m) => ({
    default: m.TransactionForm,
  })),
);
export default function App() {
  const { t, label } = useLanguage();
  const [presenting, showPresentation] = useState(false);
  function present() {
    showPresentation(!presenting);
    setMobile(false);
    if (presenting) {
      if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => {});
    } else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  useEffect(() => {
    const sync = () => showPresentation(!!document.fullscreenElement);
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        showPresentation(false);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", exit);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", exit);
    };
  }, []);
  const [tool, setTool] = useState<Tool | null>(null);
  const [hidden, setHidden] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [workspace, setWorkspace] = useState<Workspace>({
    accounts: [],
    policies: [],
    sectors: {},
    revision: 0,
  });
  const [active, setActive] = useState("all");
  const [importing, setImporting] = useState(false);
  const loadVersion = useRef(0);
  const [initial, setInitial] = useState(true);
  const [page, setPage] = useState<Page>("Overview");
  const [edit, setEdit] = useState<Transaction | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [holding, setHolding] = useState<Holding | null>(null);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const notify = (m: string) => {
    clearTimeout(toastTimer.current);
    setToast(m);
    toastTimer.current = setTimeout(() => setToast(""), 5500);
  };
  async function load(scope = active) {
    const version = ++loadVersion.current;
    const [u, p, tx, ws] = await Promise.all([
      api<UserProfile>("/profile"),
      api<Portfolio>(scopePath("/portfolio/summary", scope)),
      api<Transaction[]>(scopePath("/transactions", scope)),
      api<Workspace>("/workspace"),
    ]);
    if (version !== loadVersion.current) return;
    setActive(scope);
    setWorkspace(ws);
    setProfile(u);
    setPortfolio(p);
    setTransactions(tx);
    setError("");
  }
  useEffect(() => {
    load()
      .catch((e) => {
        if (isDemo) setError(e.message);
      })
      .finally(() => setInitial(false));
    const expire = () => {
      loadVersion.current++;
      setActive("all");
      setProfile(null);
      setPortfolio(null);
    };
    window.addEventListener("folio-session-expired", expire);
    return () => {
      window.removeEventListener("folio-session-expired", expire);
      clearTimeout(toastTimer.current);
    };
  }, []);
  const saved = async () => {
    await load();
  };
  const [financeItem, focusRecord] = useState("");
  const navigate = (p: Page, record = "") => {
    focusRecord(record);
    setPage(p);
    setMobile(false);
    setError("");
    window.scrollTo({ top: 0 });
  };
  async function selectPortfolio(id: string) {
    setBusy(true);
    try {
      await load(id);
      setHolding(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (initial)
    return (
      <div className="app-loading">
        <Logo />
        <LoaderCircle className="spin" />
        <p>Opening your portfolio…</p>
      </div>
    );
  if (isDemo && (!profile || !portfolio))
    return (
      <div className="app-loading">
        <Logo />
        <ErrorBox message={error || "Browser storage could not be opened."} />
        <p>
          Allow site storage and retry. Existing records have not been reset.
        </p>
        <button className="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  if (!profile || !portfolio)
    return (
      <Auth
        onLogin={() => {
          setInitial(true);
          load()
            .catch((e) => setError(e.message))
            .finally(() => setInitial(false));
        }}
      />
    );
  const nav = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Holdings", icon: Wallet },
    { name: "Market & what-if", icon: ChartNoAxesCombined },
    { name: "Transactions", icon: ArrowLeftRight },
    { name: "Tax reports", icon: FileText },
    { name: "Analytics", icon: ChartPie },
    { name: "Timeline", icon: CalendarDays },
    { name: "Finances", icon: Landmark },
    { name: "Report card", icon: NotebookTabs },
    { name: "Audit history", icon: History },
  ] as const;
  const overviewTools = (
    <PortfolioTools
      portfolio={portfolio}
      workspace={workspace}
      active={active}
      viewAll={() => void selectPortfolio("all")}
      saved={saved}
      inspect={setHolding}
    />
  );
  return (
    <>
      {hidden && <PrivacyScreen show={() => setHidden(false)} />}
      <div
        className={"app-shell" + (presenting ? " presenting" : "")}
        style={hidden ? { display: "none" } : undefined}
        aria-hidden={hidden}
      >
        <aside className={`sidebar ${mobile ? "open" : ""}`}>
          <Logo />
          <div className="workspace-label">
            {judge
              ? "JUDGE DEMO"
              : isDemo
                ? "BROWSER WORKSPACE"
                : "PERSONAL WORKSPACE"}
          </div>
          <nav>
            {nav.map((n) => (
              <button
                key={n.name}
                className={page === n.name ? "active" : ""}
                onClick={() => navigate(n.name)}
              >
                <n.icon size={19} />
                {label(n.name)}
                {page === n.name && <span className="nav-active-dot" />}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-note">
              <span className="sidebar-leaf">
                <Leaf size={21} />
              </span>
              <h3>
                Small steps.
                <br />
                Clearer picture.
              </h3>
              <p>
                Keep your ledger up to date. Let the numbers tell the story.
              </p>
              <span className="sidebar-note-line" />
            </div>
            <button
              className={`settings-link ${page === "Settings" ? "active" : ""}`}
              onClick={() => navigate("Settings")}
            >
              <Settings size={19} /> {label("Settings")}
            </button>
            <div className="user-box">
              <span className="avatar">
                {profile.display_name
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </span>
              <div>
                <b>{profile.display_name}</b>
                <small>
                  {judge
                    ? "Temporary session"
                    : isDemo
                      ? "Browser workspace"
                      : "Personal investor"}
                </small>
              </div>
              <button
                className="icon-button"
                aria-label={judge ? "Exit demo" : "Sign out"}
                title={judge ? "Exit demo" : "Sign out"}
                onClick={async () => {
                  if (judge) return window.location.replace("/");
                  try {
                    await api("/auth/logout", { method: "POST" });
                    setProfile(null);
                    setPortfolio(null);
                    setPage("Overview");
                    setActive("all");
                    loadVersion.current++;
                  } catch (e: any) {
                    notify(e.message);
                  }
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </aside>
        {mobile && (
          <button
            className="mobile-backdrop"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          />
        )}
        <div className="main-shell">
          <header className="topbar">
            <div>
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={22} />
              </button>
              <span className="breadcrumb">
                <b>{label(page)}</b>
              </span>
            </div>
            <div className="topbar-right">
              <WorkspaceMenu
                key={profile.uid + active}
                profile={profile}
                workspace={workspace}
                portfolio={portfolio}
                transactions={transactions}
                active={active}
                navigate={navigate}
                inspect={setHolding}
                openTrade={setEdit}
                presenting={presenting}
                present={present}
              />
              <DisplayButtons hidden={hidden} toggle={() => setHidden(true)} />
              <select
                className="portfolio-select"
                aria-label="Active portfolio"
                value={active}
                disabled={busy}
                onChange={(e) => void selectPortfolio(e.target.value)}
              >
                <option value="all">{label("All portfolios")}</option>
                {workspace.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {label(a.name)}
                  </option>
                ))}
              </select>
            </div>
          </header>
          <main>
            {judge && (
              <div className="demo-banner judge-banner">
                <span>
                  <span className="demo-pill">{t("JUDGE DEMO", "डेमो")}</span>
                  {t(
                    "Sample prices · edits reset on reload",
                    "नमूना कीमतें · रीलोड पर बदलाव हटेंगे",
                  )}
                </span>
                <button
                  className="text-button"
                  onClick={() => window.location.replace("/")}
                >
                  {t("Exit demo", "डेमो बंद करें")} <LogOut size={14} />
                </button>
              </div>
            )}
            {isDemo && !judge && (
              <div className="demo-banner">
                <span>
                  <span className="demo-pill">FOLIO</span>
                  {t(
                    "Signed in · saved in this browser only · no cloud sync.",
                    "लॉगिन हो गया · डेटा सिर्फ़ इस ब्राउज़र में सेव है।",
                  )}
                </span>
                <button
                  className="text-button"
                  onClick={() => navigate("Settings")}
                >
                  {t("Back up your data", "बैकअप लें")} <Info size={14} />
                </button>
              </div>
            )}
            {profile.demo && !judge && (
              <div className="demo-banner">
                <span>
                  <span className="demo-pill">DEMO PORTFOLIO</span>Synthetic
                  trades and sample prices for exploration.
                </span>
                <span>
                  Values are not live market data <Info size={14} />
                </span>
              </div>
            )}
            <ErrorBox message={error} />
            <GuidedDemo
              key={`${profile.auth_mode}:${profile.uid}`}
              profile={profile}
              navigate={navigate}
            />
            {page === "Overview" && !judge && (
              <BackupReminder
                profile={profile}
                workspace={workspace}
                saved={saved}
                compact
              />
            )}
            <Suspense
              fallback={
                <p className="screen-loading" role="status">
                  Opening {page.toLowerCase()}…
                </p>
              }
            >
              {!transactions.length && page === "Overview" ? (
                <>
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">A FRESH START</div>
                      <h1>
                        {t("Your portfolio starts here", "पहला निवेश जोड़ें")}
                        <span className="heading-dot">.</span>
                      </h1>
                      <p>
                        Welcome, {profile.display_name.split(" ")[0]}. Make your
                        first investment record count.
                      </p>
                    </div>
                  </div>
                  <section className="welcome-card">
                    <div className="welcome-icon">
                      <Layers3 size={38} />
                    </div>
                    <h2>A little clarity for every investment.</h2>
                    <p>
                      Record a buy to start your own portfolio, or explore a
                      sample portfolio with gains, losses, and multi-lot FIFO
                      calculations.
                    </p>
                    <div>
                      <button
                        className="button primary"
                        onClick={() => setEdit(null)}
                      >
                        <Plus size={18} />{" "}
                        {t("Record your first trade", "पहला लेनदेन जोड़ें")}
                      </button>
                      {workspace.transaction_count === 0 && (
                        <button
                          className="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await api("/demo/seed", { method: "POST" });
                              await load("all");
                              notify(
                                "Sample portfolio loaded. Explore your tax report to see FIFO in action.",
                              );
                            } catch (e: any) {
                              setError(e.message);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <Eye size={18} />{" "}
                          {t(
                            "Explore sample portfolio",
                            "सैंपल पोर्टफोलियो खोलें",
                          )}
                        </button>
                      )}
                    </div>
                    <div className="welcome-features">
                      <span>
                        <CheckCircle2 size={18} />
                        {judge
                          ? t("Temporary records", "अस्थायी रिकॉर्ड")
                          : t("Persistent records", "सहेजे गए रिकॉर्ड")}
                      </span>
                      <span>
                        <Layers3 size={18} />
                        Explainable FIFO
                      </span>
                      <span>
                        <FileText size={18} />
                        Exportable reports
                      </span>
                    </div>
                  </section>
                  <ToolLinks open={setTool} empty />
                  {overviewTools}
                </>
              ) : page === "Overview" ? (
                <Overview
                  portfolio={portfolio}
                  profile={profile}
                  transactions={transactions}
                  navigate={navigate}
                  add={() => setEdit(null)}
                  tools={
                    <Brief
                      portfolio={portfolio}
                      workspace={workspace}
                      goal={active === "all" ? workspace.goal : null}
                      navigate={navigate}
                      open={setTool}
                    />
                  }
                  details={overviewTools}
                />
              ) : null}
              {page === "Holdings" && (
                <>
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">THE BIGGER PICTURE</div>
                      <h1>
                        {label("Holdings")}
                        <span className="heading-dot">.</span>
                      </h1>
                      <p>
                        Open positions, purchase lots, and transparent price
                        sources.
                      </p>
                    </div>
                    <button
                      className="button primary"
                      onClick={() => setEdit(null)}
                    >
                      <Plus size={18} /> {label("Add transaction")}
                    </button>
                  </div>
                  <ToolLinks
                    open={setTool}
                    empty={!portfolio.holdings.length}
                  />
                  <div className="holdings-summary">
                    <span>
                      <b>{portfolio.holdings.length}</b> open holdings
                    </span>
                    <span>
                      Cost basis <b>{currency(portfolio.cost_basis)}</b>
                    </span>
                    <span>
                      Market value <b>{currency(portfolio.market_value)}</b>
                    </span>
                  </div>
                  <section className="card">
                    <HoldingsTable
                      holdings={portfolio.holdings}
                      onSelect={setHolding}
                    />
                  </section>
                  <div className="footnote">
                    <Info size={17} />
                    Open a holding to inspect its purchase lots, price
                    timestamp, or set a manual INR price.
                  </div>
                </>
              )}
              {page === "Transactions" && (
                <Ledger
                  accounts={workspace.accounts}
                  importTrades={() => setImporting(true)}
                  transactions={transactions}
                  add={() => setEdit(null)}
                  edit={setEdit}
                  remove={(t) => {
                    setError("");
                    setDeleting(t);
                  }}
                />
              )}
              {page === "Market & what-if" && (
                <Market
                  sectors={workspace.sectors}
                  key={active}
                  portfolio={portfolio}
                  inspect={(symbol) =>
                    setHolding(
                      portfolio.holdings.find((h) => h.symbol === symbol) ||
                        null,
                    )
                  }
                />
              )}
              {page === "Timeline" && (
                <Timeline
                  key={active}
                  portfolio={portfolio}
                  transactions={transactions}
                  workspace={workspace}
                  active={active}
                  saved={saved}
                />
              )}
              {page === "Finances" && (
                <Finances
                  key={financeItem}
                  focus={financeItem}
                  portfolio={portfolio}
                  workspace={workspace}
                  active={active}
                  saved={saved}
                  viewAll={() => void selectPortfolio("all")}
                />
              )}
              {page === "Report card" && (
                <ReportCard
                  profile={profile}
                  portfolio={portfolio}
                  workspace={workspace}
                  active={active}
                />
              )}
              {page === "Tax reports" && (
                <TaxReport
                  transactions={transactions}
                  notify={notify}
                  active={active}
                />
              )}
              {page === "Analytics" && (
                <Analytics
                  portfolio={portfolio}
                  workspace={workspace}
                  saved={saved}
                />
              )}
              {page === "Audit history" && (
                <AuditHistory revision={workspace.revision} saved={saved} />
              )}
              {page === "Settings" && (
                <SettingsPage
                  profile={profile}
                  workspace={workspace}
                  saved={saved}
                  notify={notify}
                />
              )}
            </Suspense>
            <footer className="app-footer">
              <span>
                <ShieldCheck size={14} />
                Your records. Your perspective.
              </span>
              <span>
                As of {new Date(portfolio.as_of).toLocaleString("en-IN")} ·
                Informational estimates. Verify before filing.
              </span>
            </footer>
          </main>
        </div>
        <Suspense
          fallback={
            <div className="toast" role="status">
              Opening editor…
            </div>
          }
        >
          {tool && (
            <Planning
              tool={tool}
              accounts={workspace.accounts}
              active={active}
              transactions={transactions}
              holdings={portfolio.holdings}
              close={() => setTool(null)}
              done={async (message) => {
                setTool(null);
                notify(message);
                await saved().catch((e) => setError(e.message));
              }}
            />
          )}
          {importing && (
            <ImportTrades
              accounts={workspace.accounts}
              active={active}
              saved={saved}
              close={() => setImporting(false)}
            />
          )}
          {edit !== undefined && (
            <TransactionForm
              accounts={workspace.accounts}
              active={active}
              tx={edit || undefined}
              onClose={() => setEdit(undefined)}
              onSaved={async () => {
                await saved();
                notify("Transaction saved. Your portfolio is up to date.");
              }}
            />
          )}
        </Suspense>
        {holding && (
          <HoldingDetail
            holding={holding}
            onClose={() => setHolding(null)}
            saved={saved}
          />
        )}
        {deleting && (
          <Modal
            title="Delete this transaction?"
            subtitle={`${deleting.type} · ${number(Number(deleting.quantity))} ${short(deleting.symbol)} · ${date(deleting.trade_date)}`}
            onClose={() => {
              setDeleting(null);
              setError("");
            }}
          >
            <p className="muted">
              This removes the trade and recalculates your holdings and reports.
              If a later sale depends on these shares, the deletion will be
              rejected.
            </p>
            <ErrorBox message={error} />
            <div className="modal-actions">
              <button
                className="button"
                onClick={() => {
                  setDeleting(null);
                  setError("");
                }}
              >
                Keep transaction
              </button>
              <button
                className="button destructive"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api(`/transactions/${deleting.id}`, {
                      method: "DELETE",
                    });
                    await saved();
                    setDeleting(null);
                    notify("Transaction deleted. Calculations updated.");
                  } catch (e: any) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Trash2 size={16} /> Delete transaction
              </button>
            </div>
          </Modal>
        )}
        {toast && (
          <div className="toast" role="status">
            <CheckCircle2 size={18} />
            {toast}
            <button
              aria-label="Dismiss notification"
              onClick={() => setToast("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
