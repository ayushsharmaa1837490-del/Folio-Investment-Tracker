import { useSyncExternalStore } from "react";

let hindi = false;
try {
  hindi = localStorage.getItem("folio-lang") === "hi";
} catch {}
if (typeof document !== "undefined")
  document.documentElement.lang = hindi ? "hi" : "en";
export function switchLanguage() {
  hindi = !hindi;
  document.documentElement.lang = hindi ? "hi" : "en";
  try {
    localStorage.setItem("folio-lang", document.documentElement.lang);
  } catch {}
  window.dispatchEvent(new Event("folio-language"));
}
function listen(refresh: () => void) {
  window.addEventListener("folio-language", refresh);
  return () => window.removeEventListener("folio-language", refresh);
}
export function useLanguage() {
  const hi = useSyncExternalStore(
    listen,
    () => hindi,
    () => false,
  );
  return {
    hi,
    t: (en: string, translation: string) => (hi ? translation : en),
    label: (key: string) => (hi ? (names[key] ?? key) : key),
  };
}
const names: Record<string, string> = {
  Overview: "डैशबोर्ड",
  Holdings: "होल्डिंग्स",
  Transactions: "लेनदेन",
  Analytics: "विश्लेषण",
  Settings: "सेटिंग्स",
  "Audit history": "बदलाव का इतिहास",
  "Tax reports": "कर रिपोर्ट",
  "Market & what-if": "बाज़ार और अनुमान",
  Timeline: "समयरेखा",
  Finances: "मेरे वित्त",
  "Report card": "रिपोर्ट कार्ड",
  "Ask Folio": "फ़ोलियो से पूछें",
  "Sell simulator": "बिक्री अनुमान",
  "SIP calculator": "SIP गणना",
  "Bulk prices": "कीमतें अपडेट करें",
  Dividends: "लाभांश",
  Goals: "लक्ष्य",
  "Net worth": "शुद्ध संपत्ति",
  "Time Machine": "टाइम मशीन",
  "P/L heatmap": "लाभ/हानि कैलेंडर",
  Search: "खोजें",
  Notifications: "सूचनाएँ",
  "Main portfolio": "मुख्य पोर्टफोलियो",
  "All portfolios": "सभी पोर्टफोलियो",
  "Add transaction": "लेनदेन जोड़ें",
  "Import CSV": "CSV आयात करें",
};
