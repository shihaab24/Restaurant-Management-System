/** Small, non-secret preferences and unsent carts. Never tokens. */
export function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(`ahv.${key}`) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(`ahv.${key}`);
    else localStorage.setItem(`ahv.${key}`, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: the app still works, it just forgets.
  }
}
