import {
  ArrowRight,
  Layers3,
  LoaderCircle,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, isDemo, openJudge } from "../api";
import { DisplayButtons } from "../DisplayButtons";
import { ErrorBox, Logo, Modal } from "../ui";
import { useLanguage } from "../language";
export function Auth({
  onLogin,
  onPending,
}: {
  onLogin: () => void;
  onPending?: (busy: boolean) => void;
}) {
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    "login",
  );
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [recovery, setRecovery] = useState("");
  const [registered, setRegistered] = useState(false);
  const change = (value: typeof mode) => {
    setCode("");
    setMode(value);
    setError("");
    setMessage("");
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    onPending?.(true);
    setError("");
    try {
      const result = await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email, password, name, code }),
      });
      if (mode === "login") onLogin();
      if (mode === "register" || mode === "reset") {
        if (isDemo) onLogin();
        else {
          setRecovery(result.recoveryCode);
          setRegistered(mode === "register");
        }
      }
      if (mode === "forgot") {
        if (!isDemo) change("reset");
        setMessage(result.message);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onPending?.(false);
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-story">
        <Logo />
        <div className="auth-copy">
          <div className="eyebrow">A CLEARER PICTURE OF YOUR WEALTH</div>
          <h1>
            Every investment.
            <br />
            Every gain.
            <br />
            <em>All accounted for.</em>
          </h1>
          <p>
            A thoughtful space to track your portfolio, understand your returns,
            and make tax season a little simpler.
          </p>
          <div className="auth-art">
            <div>
              <span>YOUR PORTFOLIO, CONNECTED</span>
              <div className="art-chart">
                <svg
                  viewBox="0 0 440 120"
                  role="img"
                  aria-label="Decorative portfolio illustration"
                >
                  <defs>
                    <linearGradient id="authFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#b2e97c" stopOpacity=".2" />
                      <stop offset="1" stopColor="#b2e97c" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 110 L35 99 L60 105 L100 76 L125 84 L160 57 L195 64 L225 30 L265 46 L300 25 L330 36 L365 14 L400 22 L440 0 V120 H0Z"
                    fill="url(#authFill)"
                  />
                  <path
                    d="M0 110 L35 99 L60 105 L100 76 L125 84 L160 57 L195 64 L225 30 L265 46 L300 25 L330 36 L365 14 L400 22 L440 0"
                    fill="none"
                    stroke="#b2e97c"
                    strokeWidth="3"
                  />
                </svg>
              </div>
              <div className="art-footer">
                <span>
                  <ShieldCheck size={16} /> Private portfolio
                </span>
                <span>
                  <Layers3 size={16} /> Transparent calculations
                </span>
              </div>
            </div>
          </div>
        </div>
        <small>
          INVESTMENT TRACKING · FIFO ACCOUNTING · GAIN / LOSS REPORTS
        </small>
      </section>
      <section className="auth-form-side">
        <div className="auth-top">
          <DisplayButtons />
          <span className="badge">INR portfolio</span>
        </div>
        <div className="auth-form">
          <div className="auth-icon">
            <Wallet size={24} />
          </div>
          <h2>
            {mode === "login"
              ? t("Welcome to Folio", "फ़ोलियो में आपका स्वागत है")
              : mode === "register"
                ? t("Start your portfolio", "नया पोर्टफोलियो बनाएँ")
                : t("Recover your account", "खाता फिर से खोलें")}
          </h2>
          <p>
            {mode === "login"
              ? t(
                  "Your investments deserve a little clarity. Sign in to get started.",
                  "अपने निवेश देखने के लिए लॉगिन करें।",
                )
              : mode === "register"
                ? "Create your account. Your portfolio starts with a clean slate."
                : "Secure access to your investment records."}
          </p>
          {["login", "register"].includes(mode) && (
            <div className="auth-tabs">
              <button
                className={mode === "login" ? "active" : ""}
                onClick={() => change("login")}
              >
                {t("Sign in", "लॉगिन")}
              </button>
              <button
                className={mode === "register" ? "active" : ""}
                onClick={() => change("register")}
              >
                {t("Create account", "खाता बनाएँ")}
              </button>
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "register" && (
              <label>
                {t("Your name", "आपका नाम")}
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ayush Sharma"
                  autoComplete="name"
                  required
                  maxLength={80}
                />
              </label>
            )}
            <label>
              {t("Email address", "ईमेल पता")}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>
            {mode === "reset" && (
              <label>
                Recovery key
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="one-time-code"
                  required
                />
              </label>
            )}
            {["login", "register", "reset"].includes(mode) && (
              <label>
                {mode === "reset"
                  ? t("New password", "नया पासवर्ड")
                  : t("Password", "पासवर्ड")}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 10 characters"
                  minLength={mode === "login" ? 1 : 10}
                  maxLength={128}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                />
              </label>
            )}
            {mode === "login" && (
              <button
                type="button"
                className="text-button forgot"
                onClick={() => change("forgot")}
              >
                {t("Forgot password?", "पासवर्ड भूल गए?")}
              </button>
            )}
            <ErrorBox message={error} />
            {message && <p className="info-box">{message}</p>}
            <button className="button primary full" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <>
                  {mode === "login"
                    ? t(
                        "Sign in to your portfolio",
                        "पोर्टफोलियो में लॉगिन करें",
                      )
                    : mode === "register"
                      ? t("Create account", "खाता बनाएँ")
                      : mode === "forgot"
                        ? isDemo
                          ? t("Send reset email", "रीसेट ईमेल भेजें")
                          : "Continue recovery"
                        : "Reset password"}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          {mode === "login" && (
            <button
              className="button full judge-entry"
              disabled={busy}
              onClick={openJudge}
            >
              <Layers3 size={17} /> {t("Explore judge demo", "डेमो खोलें")}{" "}
              <ArrowRight size={16} />
            </button>
          )}
          {!["login", "register"].includes(mode) && (
            <button className="text-button" onClick={() => change("login")}>
              Back to sign in
            </button>
          )}
          <div className="local-note">
            <ShieldCheck size={18} />
            <span>
              {isDemo
                ? "Sign in to keep records in this browser. The judge demo uses temporary sample data and needs no account."
                : "Personal records stay on this computer. The judge demo uses temporary sample data and needs no account."}
            </span>
          </div>
        </div>
        <footer>Portfolio accounting, with every calculation explained.</footer>
      </section>
      {recovery && (
        <Modal
          title="Save your recovery key"
          subtitle="Keep this somewhere safe. It is shown only once."
          onClose={() => {}}
          dismissible={false}
        >
          <p className="muted">
            This key lets you reset your local account password. We do not send
            recovery emails in local mode.
          </p>
          <code className="recovery-key">{recovery}</code>
          <button
            className="button primary full"
            onClick={() => {
              setRecovery("");
              if (registered) onLogin();
              else {
                change("login");
                setMessage("Password reset. Sign in with your new password.");
              }
            }}
          >
            I saved my recovery key
          </button>
        </Modal>
      )}
    </div>
  );
}
