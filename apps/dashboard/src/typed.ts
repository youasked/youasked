/** After a page loads its saved words again: what they typed and haven't saved yet stays, the rest follows what's saved. */
export function keepTyped<T extends Record<string, string>>(typed: T, was: T, saved: T): T {
  return Object.fromEntries(Object.keys(saved).map((k) => [k, typed[k] === was[k] ? saved[k] : typed[k]])) as T;
}
