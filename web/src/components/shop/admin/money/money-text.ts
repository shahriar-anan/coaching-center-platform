/** Rounds to two decimals (taka and paisa). */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * A taka amount as typed: empty counts as 0, otherwise digits with at most one dot and two decimals. Null when the text is not an
 * amount. The number input has already turned Bangla digits into 0–9.
 */
export function moneyOf(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) return null;
  return round2(Number(trimmed));
}

/** A whole number of copies as typed: empty counts as 0. Null when the text is not a whole number. */
export function countOf(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}
