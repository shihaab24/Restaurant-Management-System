/** Small, non-secret preferences and unsent carts. Never tokens. */
export function load<T>(key: string, visit = false): T | null {
  try {
    return JSON.parse((visit ? sessionStorage : localStorage).getItem(`ahv.${key}`) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown, visit = false): void {
  try {
    if (value === null) (visit ? sessionStorage : localStorage).removeItem(`ahv.${key}`);
    else (visit ? sessionStorage : localStorage).setItem(`ahv.${key}`, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: the app still works, it just forgets.
  }
}
