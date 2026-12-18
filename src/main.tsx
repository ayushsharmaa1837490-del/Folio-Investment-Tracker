import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import "./studio.css";
import "./advanced.css";
import { judge } from "./api";
import { setupInstall } from "./install";
setupInstall();
try {
  if (localStorage.getItem("folio-theme") === "dark")
    document.documentElement.dataset.theme = "dark";
} catch {
  /* The temporary guest workspace works without site storage. */
}
const Root =
  import.meta.env.MODE === "demo" && !judge
    ? React.lazy(() => import("./HostedApp"))
    : React.lazy(() => import("./App"));
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense
      fallback={<div className="app-loading">Opening Folio…</div>}
    >
      <Root />
    </React.Suspense>
  </React.StrictMode>,
);
