import { Eye, EyeOff, Moon, Sun, Download, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { install } from "./install";
import { Modal } from "./ui";
import { switchLanguage, useLanguage } from "./language";

export function DisplayButtons({
  hidden,
  toggle,
}: {
  hidden?: boolean;
  toggle?: () => void;
}) {
  const [dark, setDark] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "dark",
  );
  const [help, setHelp] = useState("");
  const { hi } = useLanguage();
  const theme = dark ? "Use light mode" : "Use dark mode";
  const privacy = hidden ? "Show amounts" : "Hide amounts";
  function switchTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("folio-theme", next);
    } catch {
      /* Per-tab only */
    }
  }
  return (
    <div className="display-buttons">
      <button
        className="language4"
        aria-label={hi ? "Use English" : "हिन्दी चुनें"}
        onClick={switchLanguage}
      >
        {hi ? "EN" : "हिं"}
      </button>
      {toggle && (
        <button
          className="icon-button"
          aria-pressed={hidden}
          aria-label={privacy}
          title={privacy}
          onClick={toggle}
        >
          {hidden ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
      )}
      <button
        className="icon-button"
        aria-label={theme}
        title={theme}
        onClick={switchTheme}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <button
        className="icon-button install-folio"
        aria-label="Install Folio"
        title="Install Folio"
        onClick={async () => setHelp(await install())}
      >
        <Download size={18} />
      </button>
      {help && (
        <Modal title="Install Folio" onClose={() => setHelp("")}>
          <p>{help}</p>
        </Modal>
      )}
    </div>
  );
}

export function PrivacyScreen({ show }: { show: () => void }) {
  return (
    <section className="card privacy-screen">
      <ShieldCheck size={35} />
      <h1>Privacy mode</h1>
      <p>
        Amounts and records are hidden on this screen. Anyone here can reveal
        them.
      </p>
      <button className="button primary" onClick={show}>
        <Eye size={17} /> Show portfolio
      </button>
    </section>
  );
}
