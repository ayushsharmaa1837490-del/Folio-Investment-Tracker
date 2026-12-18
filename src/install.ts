type InstallEvent = Event & { prompt: () => Promise<unknown> };
let prompt: InstallEvent | undefined;

export function setupInstall() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event as InstallEvent;
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker
      .register("/sw.js")
      .catch(() => console.warn("Offline demo unavailable."));
}

export async function install() {
  if (window.matchMedia("(display-mode: standalone)").matches)
    return "Folio is already running as an app.";
  if (prompt) {
    const event = prompt;
    prompt = undefined;
    try {
      await event.prompt();
      return "";
    } catch {
      /* Browser menu fallback */
    }
  }
  return "Open the browser menu and choose Install app, or on iPhone use Safari → Share → Add to Home Screen. Visit online first to save the sample demo.";
}
