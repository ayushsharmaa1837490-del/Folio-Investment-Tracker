const base = import.meta.env.VITE_API_URL || "";
export const judge =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("demo") === "1";
export const isDemo = import.meta.env.MODE === "demo" || judge;
export function openJudge() {
  window.location.assign("/?demo=1");
}
async function request(path: string, options: RequestInit = {}) {
  if (judge) return (await import("./demo")).judgeRequest(path, options);
  if (isDemo && path.startsWith("/auth/"))
    return (await import("./firebase-auth")).hostedAuthRequest(path, options);
  if (isDemo) return (await import("./demo")).demoRequest(path, options);
  const response = await fetch(`${base}/api${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401)
      window.dispatchEvent(new Event("folio-session-expired"));
    throw new Error(
      body.error?.message || "The request failed. Please try again.",
    );
  }
  return response;
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await request(path, options);
  return response.status === 204 ? (undefined as T) : response.json();
}
export function scopePath(path: string, portfolioId = "all") {
  return `${path}${path.includes("?") ? "&" : "?"}portfolio_id=${encodeURIComponent(portfolioId)}`;
}
export function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function download(path: string, filename: string) {
  saveFile(await (await request(path)).blob(), filename);
}
export function downloadReport(
  fy: number,
  format: "csv" | "pdf" = "csv",
  portfolioId = "all",
) {
  return download(
    scopePath(`/reports/gains/export?fy=${fy}&format=${format}`, portfolioId),
    `folio-gains-${fy}-${fy + 1}.${format}`,
  );
}
