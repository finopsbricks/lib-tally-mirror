// @ts-check
// The mirror's API (tally-sync docs/wip/mirror-spec.md, The API): one handler per resource of a company,
// over the readers. Each takes the company's MirrorDb and the request's parameters and gives
// back its data or an error (envelope.js); `answer` adds what the data is as of. Nothing here
// knows where the mirror is kept, so the cloud mirror can mount the same handlers over Postgres.

import { readChart } from '../web/chart.js';
import { readLedgerEntries } from '../web/ledger.js';
import { formatGroup, readCompany, readMasterObjects, withOpeningBills } from '../web/model.js';
import { reportPeriod } from '../web/period.js';
import { readBalanceSheet, readCashFlow, readProfitAndLoss, readTrialBalance } from '../web/reports.js';
import { readVoucherObjects } from '../web/vouchers.js';
import { answerOf, datesOf, fail, listOf, notFound, notReady, pagingOf } from './envelope.js';
import { mergedPage, pendingToShow } from './pending.js';

/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */
/** @typedef {import('./envelope.js').HandlerResult} HandlerResult */

/**
 * What a handler gets from the request.
 * @typedef {Object} ApiRequest
 * @property {URLSearchParams} search - the query string
 * @property {string} [guid] - the object's GUID, on a resource for one object
 * @property {unknown} [health] - the company's health, which each mirror reads its own way
 * @property {import('./pending.js').PendingVoucher[]} [pending] - the mirror's pending vouchers (decision 0013); given,
 *   the voucher reads merge them in and every voucher carries `sync_state`
 */

/** @typedef {(db: MirrorDb, request: ApiRequest) => Promise<HandlerResult>} Handler */

/**
 * Runs a handler and adds `as_of` to its answer.
 * @param {MirrorDb} db
 * @param {Handler} handler
 * @param {ApiRequest} request
 * @returns {Promise<import('./envelope.js').ApiAnswer>}
 */
export async function answer(db, handler, request) {
  const found = await readCompany(db);
  if (!found) return answerOf(notReady(), null);
  return answerOf(await handler(db, request), found.as_of);
}

/** GET company: the company and its health. @type {Handler} */
export async function getCompany(db, { health }) {
  const found = await readCompany(db);
  return { data: { company: found?.company ?? null, health: health ?? null } };
}

/**
 * A list handler for one master kind: its objects by name, a page at a time. `q` (part of the
 * name, a ledger's alias too, in any case) and `parent` (the parent's exact name; not on cost
 * categories, which have none) filter it.
 * @param {import('../web/model.js').MasterKind} kind
 * @returns {Handler}
 */
function listMasters(kind) {
  return async (db, { search }) => {
    const paging = pagingOf(search);
    const { objects, total } = await readMasterObjects(db, kind, { ...paging, q: search.get('q') ?? '', parent: search.get('parent') ?? '' });
    return listOf(objects, { ...paging, total });
  };
}

export const listGroups = listMasters('groups');
export const listLedgers = listMasters('ledgers');
export const listVoucherTypes = listMasters('voucher_types');
export const listCostCategories = listMasters('cost_categories');
export const listCostCentres = listMasters('cost_centres');

/** GET groups/:guid: the group, and the groups and ledgers directly under it, by name. @type {Handler} */
export async function getGroup(db, { guid = '' }) {
  const group = await db.get('SELECT * FROM mst_group WHERE guid = ?', [guid]);
  if (!group) return notFound('Group');
  const [groups, ledgers] = await Promise.all([
    db.query('SELECT * FROM mst_group WHERE parent = ? ORDER BY name, guid', [group.name]),
    db.query('SELECT * FROM mst_ledger WHERE parent = ? ORDER BY name, guid', [group.name]),
  ]);
  return { data: { group: formatGroup(group), groups: groups.map(formatGroup), ledgers: await withOpeningBills(db, ledgers) } };
}

/**
 * GET ledgers/:guid: the ledger, its totals, and its entries oldest first, each with the
 * running balance over vouchers that reach the books.
 * @type {Handler}
 */
export async function getLedger(db, { guid = '' }) {
  const row = await db.get('SELECT * FROM mst_ledger WHERE guid = ?', [guid]);
  if (!row) return notFound('Ledger');
  const [[ledger], { entries, totals }] = await Promise.all([withOpeningBills(db, [row]), readLedgerEntries(db, row)]);
  return { data: { ledger, totals, entries } };
}

/** GET chart: the chart of accounts. @type {Handler} */
export async function getChart(db) {
  return { data: await readChart(db) };
}

/**
 * GET vouchers: vouchers with their entries and allocations inside them, in date order and
 * Tally's order within a day. `date_from`, `date_to` (inclusive), `voucher_type` (a type's
 * name: its own vouchers), `ledger` (a ledger's name: vouchers with an entry on it), `page`, `limit`.
 * @type {Handler}
 */
export async function listVouchers(db, { search, pending }) {
  const range = datesOf(search, ['date_from', 'date_to']);
  if ('error' in range) return range.error;
  const paging = pagingOf(search);
  /** @type {{date_from?: string, date_to?: string, voucher_type: string, ledger: string}} */
  const filters = { ...range.dates, voucher_type: search.get('voucher_type') ?? '', ledger: search.get('ledger') ?? '' };
  if (!pending) {
    const { vouchers, total } = await readVoucherObjects(db, { ...filters, ...paging });
    return listOf(vouchers, { ...paging, total });
  }
  const shown = await pendingToShow(db, pending, filters);
  const tally_total = (await readVoucherObjects(db, { ...filters, page: 1, limit: 0 })).total;
  const { vouchers, total } = await mergedPage({
    shown,
    tally_total,
    ...paging,
    countUpTo: async (date) => (await readVoucherObjects(db, { ...filters, date_to: filters.date_to && filters.date_to < date ? filters.date_to : date, page: 1, limit: 0 })).total,
    readTally: async (offset, limit) => (await readVoucherObjects(db, { ...filters, page: 1, limit, offset })).vouchers,
  });
  return listOf(vouchers, { ...paging, total });
}

/**
 * GET vouchers/:guid: one voucher with its entries and allocations. With pending vouchers, it
 * carries `sync_state`, and our key when a line wrote it.
 * @type {Handler}
 */
export async function getVoucher(db, { guid = '', pending }) {
  const { vouchers } = await readVoucherObjects(db, { page: 1, limit: 1, guid });
  if (!vouchers[0]) return notFound('Voucher');
  if (!pending) return { data: vouchers[0] };
  const ours = pending.find((p) => p.tally_guid === guid);
  return { data: { ...vouchers[0], sync_state: 'synced', remote_id: ours?.remote_id ?? null, pending_voucher: ours?.id ?? null } };
}

/**
 * A report's dates, as the pages take them: `date`, or `date_from` and `date_to`; each defaults
 * as the pages do (today; the financial year to date). A value that isn't a date is refused.
 * `date` is the report's own date, not the envelope's `as_of` (when the data was synced).
 * @param {URLSearchParams} search
 * @param {string[]} keys
 * @returns {{period: ReturnType<typeof reportPeriod>}|{error: ReturnType<typeof fail>}}
 */
function periodOf(search, keys) {
  const given = datesOf(search, keys);
  if ('error' in given) return given;
  const period = reportPeriod(Object.fromEntries(Object.entries(given.dates).filter(([, v]) => v)));
  if (keys.includes('date_from') && period.date_from > period.date_to) return { error: fail(400, 'VALIDATION_ERROR', 'date_from must be on or before date_to') };
  return { period };
}

/** GET reports/trial-balance?date= @type {Handler} */
export async function getTrialBalance(db, { search }) {
  const p = periodOf(search, ['date']);
  return 'error' in p ? p.error : { data: await readTrialBalance(db, { date: p.period.date }) };
}

/** GET reports/balance-sheet?date= @type {Handler} */
export async function getBalanceSheet(db, { search }) {
  const p = periodOf(search, ['date']);
  return 'error' in p ? p.error : { data: await readBalanceSheet(db, { date: p.period.date }) };
}

/** GET reports/profit-loss?date_from=&date_to= @type {Handler} */
export async function getProfitAndLoss(db, { search }) {
  const p = periodOf(search, ['date_from', 'date_to']);
  return 'error' in p ? p.error : { data: await readProfitAndLoss(db, { date_from: p.period.date_from, date_to: p.period.date_to }) };
}

/** GET reports/cash-flow?date_from=&date_to= @type {Handler} */
export async function getCashFlow(db, { search }) {
  const p = periodOf(search, ['date_from', 'date_to']);
  return 'error' in p ? p.error : { data: await readCashFlow(db, { date_from: p.period.date_from, date_to: p.period.date_to }) };
}
