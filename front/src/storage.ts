/**
 * What the phone keeps to work without network.
 * shortcut: web only, nothing is kept in a native build; add a native storage when there is one.
 */
const storage = () => (globalThis as { localStorage?: Storage }).localStorage;

export function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(storage()?.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** null forgets it. Without room or permission, the app still works online. */
export function writeStored(key: string, value: unknown): void {
  try {
    if (value === null) storage()?.removeItem(key);
    else storage()?.setItem(key, JSON.stringify(value));
  } catch {}
}
