import { isISODate } from './dates';
import { tidyPerson } from './setup';
import { TIP_GROUPS } from './taxTips';
import { DEFAULT_SETTINGS, TABLES, type Data, type Settings, type TableName } from './types';

export const BACKUP_APP = 'penny-pig';
export const BACKUP_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exported_at: string;
  data: Data;
}

export const makeBackup = (data: Data, now: Date): Backup => ({ app: BACKUP_APP, version: BACKUP_VERSION, exported_at: now.toISOString(), data });
export const backupFileName = (today: string) => `penny-pig-backup-${today}.json`;

type Rec = Record<string, unknown>;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isCents = (v: unknown): v is number => Number.isSafeInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strOrNull = (v: unknown) => v === null || isStr(v);
const oneOf = (v: unknown, set: string[]) => isStr(v) && set.includes(v);
/** The text entries of a list, each once. Anything that isn't a list gives an empty one. */
const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter(isStr))] : []);

const isMonth = (v: unknown) => isStr(v) && isISODate(`${v}-01`);
const isAmount = (v: unknown) => isCents(v) && v >= 0;
/** Credit card details on an account. Only credit cards have them. */
function isCard(v: unknown): boolean {
  const c = v as Rec | null;
  if (!c || typeof c !== 'object' || !oneOf(c.kind, ['csp', 'rhg', 'custom']) || !(c.opened === null || isMonth(c.opened)) || !isMonth(c.since) || !Array.isArray(c.uses)) return false;
  if (!(c.uses as Rec[]).every((u) => u && isStr(u.perk) && isISODate(u.date) && isAmount(u.amount_cents))) return false;
  if (c.kind === 'custom' && !(isAmount(c.rate_bp) && isAmount(c.fee_cents))) return false;
  const b = c.bonus as Rec | undefined;
  if (b !== undefined && !(b && isAmount(b.spend_cents) && isISODate(b.by) && isAmount(b.worth_cents))) return false;
  return c.kept === undefined || isMonth(c.kept);
}

/** Per-table field checks: each returns the name of the first bad field, or null. */
const CHECKS: Record<TableName, (r: Rec) => string | null> = {
  accounts: (r) =>
    !isStr(r.name) ? 'name' : !oneOf(r.kind, ['checking', 'savings', 'cash', 'credit']) ? 'kind' : !isCents(r.opening_cents) ? 'opening_cents' : !isNum(r.order) ? 'order'
      : r.card !== undefined && !isCard(r.card) ? 'card' : null,
  categories: (r) =>
    !isStr(r.name) ? 'name' : !oneOf(r.kind, ['flex', 'income']) ? 'kind' : !isStr(r.icon) ? 'icon' : !isStr(r.color) ? 'color'
      : !isCents(r.budget_cents) || (r.budget_cents as number) < 0 ? 'budget_cents' : !isNum(r.order) ? 'order' : null,
  transactions: (r) =>
    !isISODate(r.date) ? 'date' : !isCents(r.amount_cents) ? 'amount_cents' : !isStr(r.merchant) ? 'merchant'
      : !strOrNull(r.category_id) ? 'category_id' : !strOrNull(r.account_id) ? 'account_id'
      : !oneOf(r.kind, ['spend', 'income', 'bill', 'jar']) ? 'kind' : !isNum(r.created_at) ? 'created_at' : null,
  bills: (r) =>
    !isStr(r.name) ? 'name' : !isCents(r.amount_cents) || (r.amount_cents as number) <= 0 ? 'amount_cents' : !isISODate(r.next_due) ? 'next_due'
      : !Number.isInteger(r.due_day) || (r.due_day as number) < 1 || (r.due_day as number) > 31 ? 'due_day'
      : !oneOf(r.freq, ['weekly', 'monthly', 'yearly']) ? 'freq' : !strOrNull(r.account_id) ? 'account_id' : null,
  jars: (r) => (!isStr(r.name) ? 'name' : !isCents(r.goal_cents) || (r.goal_cents as number) < 0 ? 'goal_cents' : !isNum(r.order) ? 'order' : null),
  rules: (r) => (!isStr(r.key) ? 'key' : !isStr(r.category_id) ? 'category_id' : null),
};

function cleanSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Rec;
  if (oneOf(r.mode, ['system', 'light', 'dark'])) s.mode = r.mode as Settings['mode'];
  if (r.reduce_motion === null || typeof r.reduce_motion === 'boolean') s.reduce_motion = r.reduce_motion;
  if (typeof r.sounds === 'boolean') s.sounds = r.sounds;
  if (strOrNull(r.default_account_id)) s.default_account_id = r.default_account_id as string | null;
  if (typeof r.setup_done === 'boolean') s.setup_done = r.setup_done;
  if (typeof r.demo === 'boolean') s.demo = r.demo;
  if (isStr(r.name)) s.name = tidyPerson(r.name);
  if (isISODate(r.started_on)) s.started_on = r.started_on;
  if (r.last_backup_at === null || isNum(r.last_backup_at)) s.last_backup_at = r.last_backup_at as number | null;
  if (strOrNull(r.featured_jar_id)) s.featured_jar_id = r.featured_jar_id as string | null;
  if (typeof r.show_tip === 'boolean') s.show_tip = r.show_tip;
  const groups = strings(r.tip_for);
  s.tip_for = TIP_GROUPS.map((g) => g.id).filter((id) => groups.includes(id));
  s.tips_saved = strings(r.tips_saved);
  s.tips_done = strings(r.tips_done);
  if (typeof r.show_cards === 'boolean') s.show_cards = r.show_cards;
  if (typeof r.pick_card === 'boolean') s.pick_card = r.pick_card;
  s.cards_once = strings(r.cards_once);
  if (typeof r.cards_added === 'boolean') s.cards_added = r.cards_added;
  return s;
}

/** Reads a backup file. Rejects anything that isn't a Penny-Pig backup or has money that isn't whole cents. */
export function parseBackup(text: string): { ok: true; data: Data } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not JSON.' };
  }
  const b = raw as Rec;
  if (!b || b.app !== BACKUP_APP) return { ok: false, error: 'This is not a Penny-Pig backup.' };
  if (b.version !== BACKUP_VERSION) return { ok: false, error: `Backup version ${String(b.version)} is not supported.` };
  const d = b.data as Rec;
  if (!d || typeof d !== 'object') return { ok: false, error: 'The backup has no data.' };
  const out = { settings: cleanSettings(d.settings) } as Data;
  for (const table of TABLES) {
    const rows = d[table];
    if (!Array.isArray(rows)) return { ok: false, error: `The backup is missing "${table}".` };
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] as Rec;
      if (!r || !isStr(r.id) || !isStr(r.workspace_id)) return { ok: false, error: `${table}[${i}] has no id.` };
      const bad = CHECKS[table](r);
      if (bad) return { ok: false, error: `${table}[${i}].${bad} is not valid.` };
    }
    (out as unknown as Record<string, unknown>)[table] = rows;
  }
  return { ok: true, data: out };
}
