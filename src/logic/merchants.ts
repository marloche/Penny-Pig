import type { Category, MerchantRule, StarterKey } from './types';

/** "Trader Joe's #123" -> "trader joes". Lowercase, letters and digits only, trailing store numbers dropped. */
export function merchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/( \d+)+$/, '');
}

/** Starter guesses so day one already works. Two-word keys are checked before single words. */
export const STARTER: Record<string, StarterKey> = {
  // dining out
  coffee: 'dine', cafe: 'dine', starbucks: 'dine', dunkin: 'dine', pizza: 'dine', burger: 'dine', burgers: 'dine',
  taco: 'dine', tacos: 'dine', burrito: 'dine', sushi: 'dine', ramen: 'dine', restaurant: 'dine', diner: 'dine',
  mcdonalds: 'dine', chipotle: 'dine', subway: 'dine', wendys: 'dine', lunch: 'dine', dinner: 'dine',
  breakfast: 'dine', boba: 'dine', bakery: 'dine', doordash: 'dine', 'uber eats': 'dine', grubhub: 'dine',
  // groceries
  groceries: 'groc', grocery: 'groc', supermarket: 'groc', 'trader joes': 'groc', aldi: 'groc', publix: 'groc',
  kroger: 'groc', safeway: 'groc', costco: 'groc', 'whole foods': 'groc', wholefoods: 'groc', heb: 'groc',
  instacart: 'groc',
  // transport
  gas: 'trans', fuel: 'trans', shell: 'trans', chevron: 'trans', exxon: 'trans', uber: 'trans', lyft: 'trans',
  parking: 'trans', bus: 'trans', train: 'trans', metro: 'trans', toll: 'trans', transit: 'trans',
  // fun
  movie: 'fun', movies: 'fun', cinema: 'fun', concert: 'fun', bowling: 'fun', arcade: 'fun', steam: 'fun',
  game: 'fun', games: 'fun', tickets: 'fun', bar: 'fun', drinks: 'fun',
  // shopping
  amazon: 'shop', target: 'shop', clothes: 'shop', shoes: 'shop', mall: 'shop', ikea: 'shop', 'best buy': 'shop',
  etsy: 'shop',
};

export interface Suggestion {
  category_id: string | null;
  source: 'learned' | 'guess' | null;
}

const NONE: Suggestion = { category_id: null, source: null };

/**
 * Picks a category for a merchant: a learned rule first (exact, then word-prefix match),
 * then the starter list. Archived categories are never suggested.
 */
export function suggestCategory(merchant: string, rules: MerchantRule[], categories: Category[]): Suggestion {
  const key = merchantKey(merchant);
  if (!key) return NONE;
  const live = new Map(categories.filter((c) => !c.archived).map((c) => [c.id, c]));
  const exact = rules.find((r) => r.key === key && live.has(r.category_id));
  if (exact) return { category_id: exact.category_id, source: 'learned' };
  const near = rules
    .filter((r) => live.has(r.category_id) && (key.startsWith(r.key + ' ') || r.key.startsWith(key + ' ')))
    .sort((a, b) => b.updated_at - a.updated_at)[0];
  if (near) return { category_id: near.category_id, source: 'learned' };
  const words = key.split(' ');
  const grams = [...words.slice(0, -1).map((w, i) => `${w} ${words[i + 1]}`), ...words];
  for (const g of grams) {
    const starter = STARTER[g];
    if (!starter) continue;
    const cat = [...live.values()].find((c) => c.starter === starter);
    if (cat) return { category_id: cat.id, source: 'guess' };
  }
  return NONE;
}

/** The rule to save after the user files a merchant under a category, or null if there is nothing to learn. */
export function learnRule(workspace_id: string, merchant: string, category_id: string | null, now: number): MerchantRule | null {
  const key = merchantKey(merchant);
  if (!key || !category_id) return null;
  return { id: `${workspace_id}|${key}`, workspace_id, key, category_id, updated_at: now };
}
