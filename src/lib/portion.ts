/**
 * Portion parsing for quantity strings. A quantity with exactly ONE numeric
 * token ("200 g", "2 rotis", "0.5 medium avocado") can be scaled by editing
 * that number; anything else ("1 bowl + 1 cup") gets a multiplier fallback.
 */

export interface ParsedPortion {
  value: number;
  prefix: string;
  suffix: string;
}

export function parsePortion(quantity: string): ParsedPortion | null {
  const matches = [...quantity.matchAll(/\d+(?:\.\d+)?/g)];
  if (matches.length !== 1) return null;
  const m = matches[0];
  const value = parseFloat(m[0]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return {
    value,
    prefix: quantity.slice(0, m.index),
    suffix: quantity.slice(m.index! + m[0].length),
  };
}

export function formatPortion(p: ParsedPortion, value: number): string {
  const v = Math.round(value * 100) / 100;
  return `${p.prefix}${v}${p.suffix}`;
}

/** Scale a macro value from its baseline; kcal rounds to 1, grams to 0.1. */
export function scaleMacro(baseline: number, ratio: number, isCalories = false): number {
  const scaled = baseline * ratio;
  return isCalories ? Math.round(scaled) : Math.round(scaled * 10) / 10;
}
