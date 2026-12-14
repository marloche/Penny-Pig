import type { Account, AccountKind, Category, Cents, ColorName, IconName, StarterKey } from './types';

export type NewId = () => string;

interface CategoryTemplate {
  name: string;
  kind: Category['kind'];
  icon: IconName;
  color: ColorName;
  starter: StarterKey;
}

/** The five flexible categories offered at setup, plus Income. */
export const CATEGORY_TEMPLATES: CategoryTemplate[] = [
  { name: 'Groceries', kind: 'flex', icon: 'basket', color: 'mint', starter: 'groc' },
  { name: 'Dining Out', kind: 'flex', icon: 'cup', color: 'pink', starter: 'dine' },
  { name: 'Fun', kind: 'flex', icon: 'star', color: 'gold', starter: 'fun' },
  { name: 'Transport', kind: 'flex', icon: 'car', color: 'blue', starter: 'trans' },
  { name: 'Shopping', kind: 'flex', icon: 'bag', color: 'purple', starter: 'shop' },
  { name: 'Income', kind: 'income', icon: 'income', color: 'mint', starter: 'income' },
];

export function makeCategories(workspace_id: string, newId: NewId, budgets: Partial<Record<StarterKey, Cents>> = {}): Category[] {
  return CATEGORY_TEMPLATES.map((t, i) => ({
    id: newId(),
    workspace_id,
    name: t.name,
    kind: t.kind,
    icon: t.icon,
    color: t.color,
    budget_cents: t.kind === 'flex' ? budgets[t.starter] ?? 0 : 0,
    order: t.kind === 'income' ? 99 : i,
    starter: t.starter,
  }));
}

export const ACCOUNT_TEMPLATES: { name: string; kind: AccountKind }[] = [
  { name: 'Checking', kind: 'checking' },
  { name: 'Cash', kind: 'cash' },
  { name: 'Credit card', kind: 'credit' },
  { name: 'Savings', kind: 'savings' },
];

export const makeAccount = (workspace_id: string, id: string, name: string, kind: AccountKind, opening_cents: Cents, order: number): Account => ({
  id,
  workspace_id,
  name,
  kind,
  opening_cents,
  order,
});

export const ICONS: IconName[] = ['basket', 'cup', 'star', 'car', 'bag', 'home', 'phone', 'gym', 'tv', 'shield', 'bolt', 'wifi', 'heart', 'gift', 'book', 'game', 'paw', 'music', 'plane', 'tag'];
export const COLORS: ColorName[] = ['pink', 'mint', 'gold', 'blue', 'purple', 'orange', 'red'];
