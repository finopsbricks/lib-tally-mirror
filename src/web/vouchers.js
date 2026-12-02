// @ts-check
// Vouchers and voucher types: one voucher as the spec's object, a page of them for the API, the
// day book, the voucher types with what each is built on, and one voucher type.

import { NON_POSTING_BASE_TYPES } from '../books.js';
import { readChart } from './chart.js';
import { formatVoucherType, withLedgerEntries } from './model.js';
import { matches, needleOf, pageOf, postsTest, refsOf, sortRows, textOf } from './query.js';

/** @typedef {import('./query.js').Ref} Ref */
/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/**
 * @typedef {Object} VoucherDerived - what the voucher page adds to the voucher, kept out of the object
 * @property {boolean} posts - whether it reaches the books (`postsTest`)
 * @property {Record<string, import('./chart.js').AccountType|null>} account_types - each entry's ledger's type, by ledger name
 * @property {{voucher_types: Record<string, string>, ledgers: Record<string, string>, cost_centres: Record<string, string>}} guids
 *   the GUIDs of the masters it names, by name, for links; a name not in the mirror's masters is left out
 */

/**
 * @typedef {Object} VoucherDetail
 * @property {import('./model.js').Voucher} voucher - the spec's object
 * @property {VoucherDerived} derived
 */

/**
 * One voucher by GUID, with what its page derives beside it.
 * @param {MirrorDb} db
 * @param {string} voucher_guid
 * @returns {Promise<VoucherDetail|null>}
 */
export async function readVoucher(db, voucher_guid) {
  const row = await db.get('SELECT * FROM trn_voucher WHERE guid = ?', [voucher_guid]);
  if (!row) return null;
  const [voucher] = await withLedgerEntries(db, [row]);
  const chart_ledgers = new Map((await readChart(db)).rows.filter((r) => r.kind === 'ledger').map((r) => [r.name, r]));
  const ledger_names = [voucher.party_ledger, ...voucher.ledger_entries.map((e) => e.ledger)].filter((n) => n !== null);
  const centre_names = voucher.ledger_entries.flatMap((e) => e.cost_centre_allocations.map((c) => c.cost_centre)).filter((n) => n !== null);
  const [type_ref, centre_ref] = await Promise.all([refsOf(db, 'mst_vouchertype'), refsOf(db, 'mst_cost_centre')]);
  /** @param {(name: string) => string} guid_of @param {string[]} names */
  const guids = (guid_of, names) => Object.fromEntries(names.map((n) => [n, guid_of(n)]).filter(([, guid]) => guid));
  return {
    voucher,
    derived: {
      posts: (await postsTest(db))(row),
      account_types: Object.fromEntries(voucher.ledger_entries.filter((e) => e.ledger !== null).map((e) => [e.ledger, chart_ledgers.get(String(e.ledger))?.type ?? null])),
      guids: {
        voucher_types: guids((n) => type_ref(n)?.guid ?? '', voucher.voucher_type === null ? [] : [voucher.voucher_type]),
        ledgers: guids((n) => chart_ledgers.get(n)?.guid ?? '', ledger_names),
        cost_centres: guids((n) => centre_ref(n)?.guid ?? '', centre_names),
      },
    },
  };
}

/**
 * @typedef {Object} VoucherFilter
 * @property {string} [date_from] - ISO date, inclusive
 * @property {string} [date_to] - ISO date, inclusive
 * @property {string} [voucher_type] - a voucher type's name: its vouchers only
 * @property {string} [ledger] - a ledger's name: vouchers with an entry on it
 * @property {string} [guid] - one voucher
 */

/**
 * A page of vouchers as the spec's objects, in date order and Tally's order within a day.
 * @param {MirrorDb} db
 * @param {VoucherFilter & {page: number, limit: number, offset?: number}} options - offset, when given, replaces the page's
 * @returns {Promise<{vouchers: import('./model.js').Voucher[], total: number}>}
 */
export async function readVoucherObjects(db, { date_from, date_to, voucher_type, ledger, guid, page, limit, offset }) {
  const conditions = /** @type {[string, unknown][]} */ ([
    ['guid = ?', guid],
    ['date >= ?', date_from],
    ['date <= ?', date_to],
    ['voucher_type = ?', voucher_type],
    ['guid IN (SELECT guid FROM trn_accounting WHERE ledger = ?)', ledger],
  ]).filter(([, value]) => value);
  const filter = conditions.length ? `WHERE ${conditions.map(([sql]) => sql).join(' AND ')}` : '';
  const params = conditions.map(([, value]) => value);
  const total = Number((await db.get(`SELECT count(*) AS n FROM trn_voucher ${filter}`, params))?.n ?? 0);
  const rows = limit > 0 ? await db.query(`SELECT * FROM trn_voucher ${filter} ORDER BY date, ${db.pull_order} LIMIT ? OFFSET ?`, [...params, limit, offset ?? (page - 1) * limit]) : [];
  return { vouchers: await withLedgerEntries(db, rows), total };
}

/**
 * Each voucher type's chain of types it's built on, ending at its base type (a built-in type
 * is its own parent).
 * @param {Record<string, unknown>[]} types - mst_vouchertype rows
 * @returns {Map<string, string[]>} name → [itself, what it's built on, …, base]
 */
function chains(types) {
  const parent_of = new Map(types.map((t) => [String(t.name), String(t.parent ?? '')]));
  return new Map(
    [...parent_of.keys()].map((name) => {
      const chain = [name];
      for (let p = parent_of.get(name); p && p !== chain.at(-1) && parent_of.has(p) && !chain.includes(p); p = parent_of.get(p)) chain.push(p);
      return [name, chain];
    }),
  );
}

/**
 * @typedef {Object} VoucherRow - one voucher in the day book
 * @property {string} guid
 * @property {string|null} date
 * @property {Ref|null} voucher_type
 * @property {string|null} voucher_number
 * @property {Ref|null} party - the party ledger, when Tally names one
 * @property {string|null} narration
 * @property {number} amount_paise - the voucher's total: its debit lines, unsigned
 * @property {boolean} posts - false when it doesn't reach the books
 */

/** Columns the day book sorts by. */
export const VOUCHER_SORTS = /** @type {const} */ (['date', 'type', 'number', 'party', 'amount']);

/**
 * @typedef {Object} VoucherListOptions
 * @property {string} [from] - ISO date, inclusive
 * @property {string} [to] - ISO date, inclusive
 * @property {string} [type] - a voucher type's GUID: its vouchers and those of every type built on it
 * @property {string} [party] - a ledger's GUID
 * @property {string} [q] - part of the number, the narration or the party's name
 * @property {string} [sort]
 * @property {string} [dir]
 * @property {number} [page]
 */

/**
 * The day book: the company's vouchers, filtered, sorted (by date, newest first, by default) and paged.
 * @param {MirrorDb} db
 * @param {VoucherListOptions} [options]
 * @returns {Promise<{rows: VoucherRow[], total: number, page: number, page_size: number, voucher_types: Ref[]}>}
 */
export async function readVouchers(db, { from = '', to = '', type = '', party = '', q = '', sort = 'date', dir = 'desc', page = 1 } = {}) {
  const types = await db.query('SELECT guid, name, parent FROM mst_vouchertype');
  const chain_of = chains(types);
  const type_name = types.find((t) => t.guid === type)?.name;
  const party_ledger_name = party ? (await db.get('SELECT name FROM mst_ledger WHERE guid = ?', [party]))?.name ?? '\u0000' : '';
  const posts = await postsTest(db);
  const type_ref = await refsOf(db, 'mst_vouchertype');
  const ledger_ref = await refsOf(db, 'mst_ledger');
  const debits = new Map((await db.query('SELECT guid, sum(amount_paise) AS dr FROM trn_accounting WHERE amount_paise < 0 GROUP BY guid')).map((r) => [String(r.guid), -Number(r.dr)]));
  const needle = needleOf(q);

  /** @type {(VoucherRow & {pull_order: number})[]} */
  const rows = (await db.query(`SELECT ${db.pull_order} AS pull_order, guid, date, voucher_type, voucher_number, party_ledger, narration, is_accounting_voucher FROM trn_voucher`))
    .filter((v) => !from || String(v.date) >= from)
    .filter((v) => !to || String(v.date) <= to)
    .filter((v) => !type || (type_name !== undefined && (chain_of.get(String(v.voucher_type)) ?? []).includes(String(type_name))))
    .filter((v) => !party || v.party_ledger === party_ledger_name)
    .filter((v) => matches(needle, v.voucher_number, v.narration, v.party_ledger))
    .map((v) => ({
      pull_order: Number(v.pull_order),
      guid: String(v.guid),
      date: textOf(v.date),
      voucher_type: type_ref(v.voucher_type),
      voucher_number: textOf(v.voucher_number),
      party: ledger_ref(v.party_ledger),
      narration: textOf(v.narration),
      amount_paise: debits.get(String(v.guid)) ?? 0,
      posts: posts(v),
    }));
  // The pull's order is Tally's within a day (tally-sync docs/architecture/mirror-tables.md#order).
  const in_order = (/** @type {typeof rows[number]} */ a, /** @type {typeof rows[number]} */ b) => (a.date ?? '').localeCompare(b.date ?? '') || a.pull_order - b.pull_order;
  sortRows(
    rows,
    {
      date: in_order,
      type: (a, b) => (a.voucher_type?.name ?? '').localeCompare(b.voucher_type?.name ?? ''),
      number: (a, b) => (a.voucher_number ?? '').localeCompare(b.voucher_number ?? '', undefined, { numeric: true }),
      party: (a, b) => (a.party?.name ?? '').localeCompare(b.party?.name ?? ''),
      amount: (a, b) => a.amount_paise - b.amount_paise,
    },
    sort,
    dir,
    (a, b) => (dir === 'desc' ? -1 : 1) * in_order(a, b),
  );
  const listed = pageOf(rows, page);
  return {
    ...listed,
    rows: listed.rows.map(({ pull_order, ...row }) => row),
    voucher_types: types.map((t) => ({ guid: String(t.guid), name: String(t.name) })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * @typedef {Object} VoucherTypeRow
 * @property {string} guid
 * @property {string} name
 * @property {Ref|null} built_on - the type it's built on; null for a built-in type
 * @property {string} base - the built-in type at the end of the chain
 * @property {boolean} posts - false when its base type keeps it out of the books (Memorandum, Reversing Journal)
 * @property {string|null} numbering_method - null for none
 * @property {number} vouchers - vouchers of this type itself
 */

/** Columns the voucher type list sorts by. */
export const VOUCHER_TYPE_SORTS = /** @type {const} */ (['name', 'base', 'vouchers']);

/**
 * Builds the voucher type rows.
 * @param {MirrorDb} db
 * @returns {Promise<{rows: VoucherTypeRow[], chain_of: Map<string, string[]>, ref: (name: unknown) => Ref|null}>}
 */
async function voucherTypeRows(db) {
  const types = await db.query('SELECT guid, name, parent, numbering_method FROM mst_vouchertype');
  const chain_of = chains(types);
  const ref = await refsOf(db, 'mst_vouchertype');
  const counts = new Map((await db.query('SELECT voucher_type, count(*) AS n FROM trn_voucher GROUP BY voucher_type')).map((r) => [String(r.voucher_type), Number(r.n)]));
  const rows = types.map((t) => {
    const chain = chain_of.get(String(t.name)) ?? [String(t.name)];
    const base = /** @type {string} */ (chain.at(-1));
    return {
      guid: String(t.guid),
      name: String(t.name),
      built_on: chain.length > 1 ? ref(chain[1]) : null,
      base,
      posts: !NON_POSTING_BASE_TYPES.includes(base),
      numbering_method: textOf(t.numbering_method),
      vouchers: counts.get(String(t.name)) ?? 0,
    };
  });
  return { rows, chain_of, ref };
}

/**
 * The company's voucher types, sorted. There are a few dozen, so no paging.
 * @param {MirrorDb} db
 * @param {{q?: string, sort?: string, dir?: string}} [options]
 * @returns {Promise<{rows: VoucherTypeRow[]}>}
 */
export async function readVoucherTypes(db, { q = '', sort = 'name', dir = 'asc' } = {}) {
  const needle = needleOf(q);
  const rows = (await voucherTypeRows(db)).rows.filter((t) => matches(needle, t.name, t.base));
  sortRows(
    rows,
    { name: (a, b) => a.name.localeCompare(b.name), base: (a, b) => a.base.localeCompare(b.base), vouchers: (a, b) => a.vouchers - b.vouchers },
    sort,
    dir,
    (a, b) => a.name.localeCompare(b.name),
  );
  return { rows };
}

/**
 * @typedef {Object} VoucherTypeView
 * @property {import('./model.js').VoucherType} voucher_type
 * @property {VoucherTypeRow} summary
 * @property {Ref[]} chain - what it's built on, nearest first, ending at its base type; empty for a built-in type
 * @property {Ref[]} built_on_it - the company's types built directly on it
 */

/**
 * One voucher type by GUID. Its vouchers come from readVouchers with `type`.
 * @param {MirrorDb} db
 * @param {string} type_guid
 * @returns {Promise<VoucherTypeView|null>}
 */
export async function readVoucherType(db, type_guid) {
  const voucher_type = await db.get('SELECT * FROM mst_vouchertype WHERE guid = ?', [type_guid]);
  if (!voucher_type) return null;
  const { rows, chain_of, ref } = await voucherTypeRows(db);
  const summary = /** @type {VoucherTypeRow} */ (rows.find((r) => r.guid === type_guid));
  const chain = (chain_of.get(summary.name) ?? []).slice(1).map((name) => /** @type {Ref} */ (ref(name)));
  const built_on_it = rows.filter((r) => r.built_on?.guid === type_guid).map((r) => ({ guid: r.guid, name: r.name }));
  return { voucher_type: formatVoucherType(voucher_type), summary, chain, built_on_it };
}
