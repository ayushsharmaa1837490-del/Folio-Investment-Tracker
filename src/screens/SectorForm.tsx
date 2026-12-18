import { useState } from "react";
import { api } from "../api";
import { ErrorBox } from "../ui";

export function SectorForm({
  symbol,
  sector,
  saved,
}: {
  symbol: string;
  sector?: string;
  saved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <form
        className="sector-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const value = String(
            new FormData(e.currentTarget).get("sector"),
          ).trim();
          setBusy(true);
          setError("");
          try {
            await api(`/sectors/${encodeURIComponent(symbol)}`, {
              method: "PUT",
              body: JSON.stringify({ sector: value }),
            });
            await saved();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          name="sector"
          aria-label={`Sector for ${symbol}`}
          defaultValue={sector || ""}
          placeholder="e.g. Technology"
          list="sector-options"
          maxLength={50}
          required
        />
        <button className="button small" disabled={busy}>
          Save
        </button>
      </form>
      <ErrorBox message={error} />
    </>
  );
}
