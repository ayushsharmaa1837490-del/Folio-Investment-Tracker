// Browser equivalents used only by shared, JSON-based ledger helpers.
export const randomUUID = () => globalThis.crypto.randomUUID();
export function isDeepStrictEqual(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(b, key) && isDeepStrictEqual(a[key], b[key]),
    )
  );
}
