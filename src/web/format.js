// @ts-check
// How the pages write money, dates and sync runs. Plain functions, so pages and tests
// share them. Times are shown in the PC's own time zone: the UI runs on that PC.

const RUPEES = new Intl.NumberFormat('en-IN');
const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
// en-IN's short months, written out: the browser's Intl isn't the server's (Safari writes
// September as "Sep", Node and Chrome "Sept"), and a date a client component formats must
// match the server's text or the page fails to hydrate (React #418).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const TIME = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

/**
 * Paise as Indian-format rupees with Dr or Cr. Tally's sign: negative is a debit.
 * @param {number|null|undefined} paise
 * @returns {string} e.g. "12,34,567.00 Dr"; "0.00" for zero; "" for no value
 */
export function formatMoney(paise) {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) return '';
  const amount = Number(paise);
  const abs = Math.abs(amount);
  const text = `${RUPEES.format(Math.floor(abs / 100))}.${String(abs % 100).padStart(2, '0')}`;
  if (amount < 0) return `${text} Dr`;
  if (amount > 0) return `${text} Cr`;
  return text;
}

/**
 * Paise as Indian-format rupees with no Dr or Cr, for a statement whose column says which
 * side its figures are on; a figure against that side gets a minus.
 * @param {number|null|undefined} paise
 * @returns {string} e.g. "12,34,567.00", "-2,800.05"; "" for no value
 */
export function formatAmount(paise) {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) return '';
  const text = formatMoney(Math.abs(Number(paise))).replace(/ Cr$/, '');
  return Number(paise) < 0 ? `-${text}` : text;
}

/**
 * Paise split into a debit and a credit column, as the chart of accounts shows them: the
 * amount without its sign in the side it's on, the other side blank. Tally's sign: negative is a debit.
 * @param {number|null|undefined} paise
 * @returns {{dr: string, cr: string}} both "" for zero or no value
 */
export function drCr(paise) {
  const amount = Number(paise ?? 0);
  if (!amount || Number.isNaN(amount)) return { dr: '', cr: '' };
  const text = formatMoney(Math.abs(amount)).replace(/ Cr$/, '');
  return amount < 0 ? { dr: text, cr: '' } : { dr: '', cr: text };
}

/**
 * A Tally date (YYYY-MM-DD) as "1 Apr 2025".
 * @param {string|null|undefined} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return '';
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(date);
  return `${parsed.getUTCDate()} ${MONTHS[parsed.getUTCMonth()]} ${parsed.getUTCFullYear()}`;
}

/**
 * A timestamp as "27 Nov 2026, 1:08 pm", in the PC's time zone.
 * @param {string|null|undefined} iso
 * @returns {string}
 */
export function formatDateTime(iso) {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  return `${DATE.format(parsed)}, ${TIME.format(parsed)}`;
}

/**
 * How long ago a timestamp was: "just now", "5 min ago", "3 h ago", else the date and time.
 * @param {string|null|undefined} iso
 * @param {Date} [now]
 * @returns {string}
 */
export function formatAgo(iso, now = new Date()) {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  const minutes = Math.floor((now.getTime() - parsed.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return formatDateTime(iso);
}

/**
 * How long a run took: "under 1 s", "42 s", "3 min 5 s".
 * @param {string|null|undefined} started_at
 * @param {string|null|undefined} finished_at
 * @returns {string} "" while it hasn't finished
 */
export function formatDuration(started_at, finished_at) {
  if (!started_at || !finished_at) return '';
  const seconds = Math.round((new Date(finished_at).getTime() - new Date(started_at).getTime()) / 1000);
  if (Number.isNaN(seconds)) return '';
  if (seconds < 1) return 'under 1 s';
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} s` : ''}`;
}

/** @typedef {'success'|'destructive'|'warning'|'default'|'secondary'} BadgeVariant */

/**
 * A sync run's status in words, and the badge it gets (design-standards StateLabel).
 * @param {string|null|undefined} status
 * @returns {{label: string, variant: BadgeVariant}}
 */
export function runStatus(status) {
  if (status === 'succeeded') return { label: 'Synced', variant: 'success' };
  if (status === 'failed') return { label: 'Failed', variant: 'destructive' };
  if (status === 'running') return { label: 'Syncing', variant: 'default' };
  if (status === 'abandoned') return { label: 'Interrupted', variant: 'secondary' };
  return { label: 'Not synced yet', variant: 'secondary' };
}

const CHECK_NAMES = {
  voucher_total: 'Voucher count differs from Tally',
  window_count: 'Vouchers missing in a date range',
  duplicate_vouchers: 'Vouchers pulled twice',
  unbalanced_vouchers: "Vouchers that don't balance",
  shrunk: 'Fewer vouchers than the last sync',
  misplaced_allocations: 'Allocations not on a line of their voucher',
};

/**
 * @typedef {Object} RunDetail
 * @property {Record<string, number>|null} counts
 * @property {string[]} problems - each in plain words
 * @property {import('../books.js').TieOut|null} tie_out
 */

/**
 * A sync_runs row's JSON columns, parsed, with each problem in plain words.
 * @param {Record<string, any>|null|undefined} run
 * @returns {RunDetail}
 */
export function runDetail(run) {
  const parse = (/** @type {unknown} */ text) => (text ? JSON.parse(String(text)) : null);
  /** @type {{check: string, message: string}[]} */
  const problems = parse(run?.problems_json) ?? [];
  return {
    counts: parse(run?.counts_json),
    problems: problems.map((p) => `${CHECK_NAMES[p.check] ?? p.check}: ${p.message}`),
    tie_out: parse(run?.tie_out_json),
  };
}

/**
 * The tie-out in a few words, and the badge it gets.
 * @param {import('../books.js').TieOut|null|undefined} tie_out
 * @returns {{label: string, variant: BadgeVariant}|null} null when there's no tie-out yet
 */
export function tieOutVerdict(tie_out) {
  if (!tie_out) return null;
  if (tie_out.matched) return { label: 'Matches Tally', variant: 'success' };
  const n = tie_out.differences.length;
  return { label: `${n} ${n === 1 ? 'ledger differs' : 'ledgers differ'}`, variant: 'warning' };
}

/**
 * An account type in words: "Liability"; a dash for none (Profit & Loss A/c, Ungrouped).
 * @param {string|null|undefined} type
 * @returns {string}
 */
export function accountTypeLabel(type) {
  return type ? type.charAt(0).toUpperCase() + type.slice(1) : '—';
}
