import { AlertCircle, Layers3, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Profile } from "../shared/types";

export type Page =
  | "Timeline"
  | "Finances"
  | "Report card"
  | "Overview"
  | "Holdings"
  | "Market & what-if"
  | "Transactions"
  | "Tax reports"
  | "Analytics"
  | "Audit history"
  | "Settings";
export type UserProfile = Profile & {
  demo: boolean;
  auth_mode: string;
  uid: string;
};
export const colors = [
  "#83ca46",
  "#526cbb",
  "#3db6a2",
  "#ecad54",
  "#9973ca",
  "#7793a6",
];
export const stockNames: Record<string, string> = {
  RELIANCE: "Reliance Industries",
  TCS: "Tata Consultancy Services",
  HDFCBANK: "HDFC Bank",
  INFY: "Infosys",
  ITC: "ITC Limited",
  TATAMOTORS: "Tata Motors",
};
export const short = (s: string) => s.replace(/\.BSE$/, "");
export const currency = (n: number | null | undefined, decimals = 2) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals,
      }).format(n);
export const number = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(n);
export const date = (s: string) =>
  new Date(s).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const fyNow = () =>
  new Date().getUTCFullYear() - (new Date().getUTCMonth() < 3 ? 1 : 0);
export const isoToday = () => new Date().toISOString().slice(0, 10);
export const sign = (n: number | null) =>
  n == null ? "" : n >= 0 ? "positive" : "negative";
export function Logo() {
  return (
    <div className="logo">
      <span className="logo-icon">
        f<span>•</span>
      </span>
      <span>
        folio<span className="logo-period">.</span>
      </span>
    </div>
  );
}
export function Gain({ value }: { value: number | null }) {
  return (
    <span className={sign(value)}>
      {value != null && value > 0 ? "+" : ""}
      {currency(value)}
    </span>
  );
}
export function Status({ text }: { text: string }) {
  return (
    <span className={`badge ${text.toLowerCase()}`}>
      {text === "DEMO"
        ? "Sample price"
        : text === "MANUAL"
          ? "Manual price"
          : text === "STALE"
            ? "Stale price"
            : text === "UNAVAILABLE"
              ? "No price"
              : text === "DELAYED"
                ? "End-of-day quote"
                : text}
    </span>
  );
}
export function Stock({
  symbol,
  index = 0,
}: {
  symbol: string;
  index?: number;
}) {
  return (
    <div className="stock">
      <span className={`stock-logo stock-${index % 6}`}>
        {short(symbol).slice(0, 2)}
      </span>
      <span>
        <b>{short(symbol)}</b>
        <small>{stockNames[short(symbol)] || symbol}</small>
      </span>
    </div>
  );
}
export function Modal({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
  dismissible = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`modal ${wide ? "wide" : ""}`}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {dismissible && (
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
export function ErrorBox({ message }: { message: string }) {
  return message ? (
    <div className="error-box" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  ) : null;
}
export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Layers3 size={36} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
