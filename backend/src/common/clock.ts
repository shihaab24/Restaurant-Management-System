/** One source of "now", so tests can move time. */
let source = (): Date => new Date();
export const now = (): Date => source();
export const setClock = (fn: (() => Date) | null): void => void (source = fn ?? (() => new Date()));
