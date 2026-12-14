import { parseMoney } from './money';
import type { Cents } from './types';

export interface QuickParse {
  /** Always positive; `income` says which way the money goes. */
  amount_cents: Cents;
  merchant: string;
  income: boolean;
}

/** Capitalizes all-lowercase words ("trader joe's" -> "Trader Joe's") and leaves typed caps alone ("iPhone"). */
export function tidyName(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/**
 * Reads one line like "coffee 5.50", "5.50 coffee", "$42.15 trader joe's" or "paycheck +612.40".
 * The amount is the token that looks most like money (has "." or "$"); ties go to the last one,
 * so "2 tacos 6" is $6 at "2 Tacos". A leading "+" marks income.
 */
export function parseQuickAdd(text: string): QuickParse | null {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  let best = -1;
  let bestScore = -1;
  tokens.forEach((t, i) => {
    if (parseMoney(t) === null) return;
    const score = /[.$]/.test(t) ? 2 : 0;
    if (score >= bestScore) {
      best = i;
      bestScore = score;
    }
  });
  if (best < 0) return null;
  const token = tokens[best];
  const amount = Math.abs(parseMoney(token)!);
  if (amount === 0) return null;
  return {
    amount_cents: amount,
    merchant: tidyName(tokens.filter((_, i) => i !== best).join(' ')),
    income: token.startsWith('+'),
  };
}
