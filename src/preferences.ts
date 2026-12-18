import { useSyncExternalStore } from "react";
import type { BackupReceipt } from "../shared/insights";
import { judge } from "./api";
let guestPrefs = '{"tourSeen":true}';

export type Preferences = { tourSeen?: boolean; backup?: BackupReceipt };
export const preferencesKey = (profile: { uid: string; auth_mode: string }) =>
  `folio-help-v1:${profile.auth_mode}:${profile.uid}`;

export function parsePreferences(raw: string | null): Preferences {
  try {
    const p = JSON.parse(raw || "{}");
    return {
      tourSeen: p?.tourSeen === true,
      ...(Number.isInteger(p?.backup?.revision) &&
      p.backup.revision >= 0 &&
      typeof p.backup.at === "string" &&
      Number.isFinite(Date.parse(p.backup.at))
        ? { backup: p.backup }
        : {}),
    };
  } catch {
    return {};
  }
}
function read(key: string) {
  if (judge) return guestPrefs;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("folio-help-changed", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("folio-help-changed", listener);
  };
}
export function usePreferences(profile: { uid: string; auth_mode: string }) {
  const key = preferencesKey(profile);
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  return {
    prefs: parsePreferences(raw),
    update(patch: Preferences) {
      try {
        const json = JSON.stringify({
          ...parsePreferences(read(key)),
          ...patch,
        });
        if (judge) guestPrefs = json;
        else localStorage.setItem(key, json);
      } catch {
        throw new Error(
          "Browser preferences could not be saved. Allow site storage and try again.",
        );
      }
      window.dispatchEvent(new Event("folio-help-changed"));
    },
  };
}
