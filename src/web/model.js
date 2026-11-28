// @ts-check
// The mirror's data model: Tally's objects in our conventions (tally-sync docs/decisions/0007, and the
// product spec's "The Fields"). Every reader and the API answer in these objects. They carry
// Tally's fields only: a voucher holds its ledger entries, each entry its bill, bank and
// cost-centre allocations; references are by name, as in Tally; empty is null, dates are ISO,
// amounts integer paise (Tally's sign: a debit is negative).
//
// The storage columns already have the spec's names, so each object is its row's listed
// columns with the values made safe. Anything a reader works out (an account type, links,
// whether a voucher posts) stays out of the objects.

import { placeholders } from './query.js';

/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/** @typedef {'text'|'boolean'|'integer'|'date'} FieldType */

/**
 * @param {unknown} value
 * @param {FieldType} type
 */
function valueOf(value, type) {
  if (value === null || value === undefined || value === '') return null;
  if (type === 'boolean') return Boolean(Number(value));
  if (type === 'integer') return Number(value);
  return String(value);
}

/**
 * The listed fields of a row, in the listed order, with their values made safe.
 * @param {Record<string, unknown>} row
 * @param {Record<string, FieldType>} fields
 * @returns {Record<string, any>}
 */
function pick(row, fields) {
  return Object.fromEntries(Object.entries(fields).map(([name, type]) => [name, valueOf(row[name], type)]));
}

/** @type {Record<string, FieldType>} */
const COMPANY_FIELDS = { guid: 'text', name: 'text', books_from: 'date', last_voucher_date: 'date' };

/** @type {Record<string, FieldType>} */
const GROUP_FIELDS = {
  guid: 'text',
  name: 'text',
  parent: 'text',
  primary_group: 'text',
  is_revenue: 'boolean',
  is_deemed_positive: 'boolean',
  is_reserved: 'boolean',
  reserved_name: 'text',
  affects_gross_profit: 'boolean',
  sort_position: 'integer',
};

/** @type {Record<string, FieldType>} */
const LEDGER_FIELDS = {
  guid: 'text',
  name: 'text',
  parent: 'text',
  alias: 'text',
  description: 'text',
  notes: 'text',
  is_revenue: 'boolean',
  is_deemed_positive: 'boolean',
  is_bill_wise: 'boolean',
  is_cost_centres_on: 'boolean',
  opening_balance_paise: 'integer',
  closing_balance_paise: 'integer',
  mailing_name: 'text',
  mailing_address: 'text',
  mailing_state: 'text',
  mailing_country: 'text',
  mailing_pincode: 'text',
  email: 'text',
  mobile: 'text',
  pan: 'text',
  gstin: 'text',
  gst_registration_type: 'text',
  gst_supply_type: 'text',
  gst_duty_head: 'text',
  bank_account_holder: 'text',
  bank_account_number: 'text',
  bank_ifsc: 'text',
  bank_swift: 'text',
  bank_name: 'text',
  bank_branch: 'text',
  bill_credit_period: 'integer',
};

/** @type {Record<string, FieldType>} */
const OPENING_BILL_FIELDS = { name: 'text', bill_date: 'date', due_date: 'date', opening_balance_paise: 'integer', is_advance: 'boolean' };

/** @type {Record<string, FieldType>} */
const VOUCHER_TYPE_FIELDS = { guid: 'text', name: 'text', parent: 'text', numbering_method: 'text', is_deemed_positive: 'boolean', affects_stock: 'boolean' };

/** @type {Record<string, FieldType>} */
const COST_CATEGORY_FIELDS = { guid: 'text', name: 'text', allocate_revenue: 'boolean', allocate_non_revenue: 'boolean' };

/** @type {Record<string, FieldType>} */
const COST_CENTRE_FIELDS = { guid: 'text', name: 'text', parent: 'text', category: 'text' };

/** @type {Record<string, FieldType>} */
const VOUCHER_FIELDS = {
  guid: 'text',
  alter_id: 'integer',
  date: 'date',
  voucher_type: 'text',
  voucher_number: 'text',
  reference_number: 'text',
  reference_date: 'date',
  narration: 'text',
  party_ledger: 'text',
  party_gstin: 'text',
  place_of_supply: 'text',
  is_invoice: 'boolean',
  is_accounting_voucher: 'boolean',
  is_inventory_voucher: 'boolean',
  is_order_voucher: 'boolean',
};

/**
 * The company's own currency, as Tally's `$$Currency` gives it on a rupee amount. Tally's forex
 * value of a rupee amount is the amount itself (definitions.yaml's `amount_forex`), and the
 * loader stores 0 where Tally gives none: either way, a rupee entry has no forex value.
 */
export const BASE_CURRENCY = '₹';

/** @type {Record<string, FieldType>} */
const LEDGER_ENTRY_FIELDS = { ledger: 'text', amount_paise: 'integer', amount_forex_paise: 'integer', currency: 'text', is_deemed_positive: 'boolean', is_party_ledger: 'boolean' };

/** @type {Record<string, FieldType>} */
const BILL_ALLOCATION_FIELDS = { name: 'text', bill_type: 'text', amount_paise: 'integer', due_date: 'date' };

/** @type {Record<string, FieldType>} */
const BANK_ALLOCATION_FIELDS = {
  transaction_type: 'text',
  transfer_mode: 'text',
  instrument_number: 'text',
  instrument_date: 'date',
  utr: 'text',
  payment_favouring: 'text',
  bank_name: 'text',
  bankers_date: 'date',
  bank_status: 'text',
  amount_paise: 'integer',
};

/**
 * @typedef {Object} Company
 * @property {string} guid
 * @property {string} name
 * @property {string|null} books_from
 * @property {string|null} last_voucher_date
 */

/**
 * @typedef {Object} Group
 * @property {string} guid
 * @property {string} name
 * @property {string|null} parent - null under Primary
 * @property {string|null} primary_group
 * @property {boolean|null} is_revenue
 * @property {boolean|null} is_deemed_positive
 * @property {boolean|null} is_reserved
 * @property {string|null} reserved_name
 * @property {boolean|null} affects_gross_profit
 * @property {number|null} sort_position
 */

/**
 * @typedef {Object} OpeningBill
 * @property {string|null} name
 * @property {string|null} bill_date
 * @property {string|null} due_date
 * @property {number|null} opening_balance_paise
 * @property {boolean|null} is_advance
 */

/**
 * A ledger: Tally's fields (LEDGER_FIELDS) and its opening bills.
 * @typedef {Record<string, any> & {guid: string, name: string, parent: string|null, opening_balance_paise: number|null, closing_balance_paise: number|null, opening_bills: OpeningBill[]}} Ledger
 */

/**
 * @typedef {Object} VoucherType
 * @property {string} guid
 * @property {string} name
 * @property {string|null} parent - the type it's built on; a built-in type is its own parent
 * @property {string|null} numbering_method
 * @property {boolean|null} is_deemed_positive
 * @property {boolean|null} affects_stock
 */

/**
 * @typedef {Object} CostCategory
 * @property {string} guid
 * @property {string} name
 * @property {boolean|null} allocate_revenue
 * @property {boolean|null} allocate_non_revenue
 */

/**
 * @typedef {Object} CostCentre
 * @property {string} guid
 * @property {string} name
 * @property {string|null} parent
 * @property {string|null} category
 */

/**
 * @typedef {Object} BillAllocation
 * @property {string|null} name - null for On Account
 * @property {string|null} bill_type - New Ref, Agst Ref, Advance, On Account
 * @property {number|null} amount_paise
 * @property {string|null} due_date
 */

/**
 * @typedef {Object} BankAllocation
 * @property {string|null} transaction_type
 * @property {string|null} transfer_mode
 * @property {string|null} instrument_number
 * @property {string|null} instrument_date
 * @property {string|null} utr
 * @property {string|null} payment_favouring
 * @property {string|null} bank_name
 * @property {string|null} bankers_date
 * @property {string|null} bank_status
 * @property {number|null} amount_paise
 */

/**
 * @typedef {Object} CostCentreAllocation
 * @property {string|null} category - not pulled yet: always null (the spec's Phase 2 has it open)
 * @property {string|null} cost_centre
 * @property {number|null} amount_paise
 */

/**
 * @typedef {Object} LedgerEntry
 * @property {string|null} ledger
 * @property {number|null} amount_paise
 * @property {number|null} amount_forex_paise - the amount in its foreign currency; null on a rupee entry
 * @property {string|null} currency
 * @property {boolean|null} is_deemed_positive
 * @property {boolean|null} is_party_ledger
 * @property {BillAllocation[]} bill_allocations
 * @property {BankAllocation[]} bank_allocations
 * @property {CostCentreAllocation[]} cost_centre_allocations
 */

/**
 * A voucher: Tally's fields (VOUCHER_FIELDS) and its ledger entries, in Tally's order.
 * @typedef {Object} Voucher
 * @property {string} guid
 * @property {number|null} alter_id
 * @property {string|null} date
 * @property {string|null} voucher_type
 * @property {string|null} voucher_number
 * @property {string|null} reference_number
 * @property {string|null} reference_date
 * @property {string|null} narration
 * @property {string|null} party_ledger
 * @property {string|null} party_gstin
 * @property {string|null} place_of_supply
 * @property {boolean|null} is_invoice
 * @property {boolean|null} is_accounting_voucher
 * @property {boolean|null} is_inventory_voucher
 * @property {boolean|null} is_order_voucher
 * @property {LedgerEntry[]} ledger_entries
 */

/** @param {Record<string, unknown>} row - the company table's row @returns {Company} */
export const formatCompany = (row) => /** @type {Company} */ (pick(row, COMPANY_FIELDS));

/** @param {Record<string, unknown>} row @returns {Group} */
export const formatGroup = (row) => /** @type {Group} */ (pick(row, GROUP_FIELDS));

/**
 * @param {Record<string, unknown>} row - mst_ledger
 * @param {Record<string, unknown>[]} opening_bills - its mst_opening_bill_allocation rows
 * @returns {Ledger}
 */
export const formatLedger = (row, opening_bills) =>
  /** @type {Ledger} */ ({
    ...pick(row, LEDGER_FIELDS),
    // Tally's $$Number of an empty credit period is 0: none set.
    bill_credit_period: Number(row.bill_credit_period) || null,
    opening_bills: opening_bills.map((b) => pick(b, OPENING_BILL_FIELDS)),
  });

/** @param {Record<string, unknown>} row @returns {VoucherType} */
export const formatVoucherType = (row) => /** @type {VoucherType} */ (pick(row, VOUCHER_TYPE_FIELDS));

/** @param {Record<string, unknown>} row @returns {CostCategory} */
export const formatCostCategory = (row) => /** @type {CostCategory} */ (pick(row, COST_CATEGORY_FIELDS));

/** @param {Record<string, unknown>} row @returns {CostCentre} */
export const formatCostCentre = (row) => /** @type {CostCentre} */ (pick(row, COST_CENTRE_FIELDS));

/**
 * A ledger entry with its allocations.
 * @param {Record<string, unknown>} row - trn_accounting
 * @param {{bills: Record<string, unknown>[], bank: Record<string, unknown>[], cost_centres: Record<string, unknown>[]}} allocations - the rows on its line
 * @returns {LedgerEntry}
 */
function formatLedgerEntry(row, { bills, bank, cost_centres }) {
  return /** @type {LedgerEntry} */ ({
    ...pick(row, LEDGER_ENTRY_FIELDS),
    ...(!row.currency || row.currency === BASE_CURRENCY ? { amount_forex_paise: null } : {}),
    bill_allocations: bills.map((b) => pick(b, BILL_ALLOCATION_FIELDS)),
    bank_allocations: bank.map((b) => pick(b, BANK_ALLOCATION_FIELDS)),
    // The category isn't pulled yet (the spec's Phase 2): null until it is.
    cost_centre_allocations: cost_centres.map((c) => ({ category: null, cost_centre: valueOf(c.cost_centre, 'text'), amount_paise: valueOf(c.amount_paise, 'integer') })),
  });
}

/**
 * Rows of a voucher-line table for some vouchers, grouped by `guid#line`, in the pull's order.
 * @param {MirrorDb} db
 * @param {'trn_accounting'|'trn_bill'|'trn_bank'|'trn_cost_centre'} table
 * @param {string[]} guids
 * @returns {Promise<Map<string, Record<string, any>[]>>}
 */
async function rowsByLine(db, table, guids) {
  /** @type {Map<string, Record<string, any>[]>} */
  const by_line = new Map();
  if (guids.length === 0) return by_line;
  for (const row of await db.query(`SELECT * FROM ${table} WHERE guid IN (${placeholders(guids)}) ORDER BY guid, line, ${db.pull_order}`, guids)) {
    const key = `${row.guid}#${row.line}`;
    by_line.set(key, [...(by_line.get(key) ?? []), row]);
  }
  return by_line;
}

/**
 * Voucher rows as vouchers: each with its ledger entries, in line order, and each entry with its
 * allocations. Four queries, whatever the number of vouchers.
 * @param {MirrorDb} db
 * @param {Record<string, unknown>[]} rows - trn_voucher rows
 * @returns {Promise<Voucher[]>} in the rows' order
 */
export async function withLedgerEntries(db, rows) {
  const guids = rows.map((r) => String(r.guid));
  const [lines, bills, bank, cost_centres] = await Promise.all([
    rowsByLine(db, 'trn_accounting', guids),
    rowsByLine(db, 'trn_bill', guids),
    rowsByLine(db, 'trn_bank', guids),
    rowsByLine(db, 'trn_cost_centre', guids),
  ]);
  /** @type {Map<string, Record<string, any>[]>} */
  const lines_of = new Map();
  for (const [key, line_rows] of lines) {
    const guid = key.slice(0, key.lastIndexOf('#'));
    lines_of.set(guid, [...(lines_of.get(guid) ?? []), ...line_rows]);
  }
  return rows.map((row) => {
    const entries = (lines_of.get(String(row.guid)) ?? []).sort((a, b) => Number(a.line) - Number(b.line));
    return /** @type {Voucher} */ ({
      ...pick(row, VOUCHER_FIELDS),
      ledger_entries: entries.map((e) => {
        const key = `${e.guid}#${e.line}`;
        return formatLedgerEntry(e, { bills: bills.get(key) ?? [], bank: bank.get(key) ?? [], cost_centres: cost_centres.get(key) ?? [] });
      }),
    });
  });
}

/**
 * Ledger rows as ledgers, each with its opening bills.
 * @param {MirrorDb} db
 * @param {Record<string, unknown>[]} rows - mst_ledger rows
 * @returns {Promise<Ledger[]>}
 */
export async function withOpeningBills(db, rows) {
  const names = rows.map((r) => String(r.name));
  /** @type {Map<string, Record<string, unknown>[]>} */
  const bills_of = new Map();
  if (names.length > 0) {
    for (const b of await db.query(`SELECT * FROM mst_opening_bill_allocation WHERE ledger IN (${placeholders(names)}) ORDER BY ${db.pull_order}`, names)) {
      bills_of.set(String(b.ledger), [...(bills_of.get(String(b.ledger)) ?? []), b]);
    }
  }
  return rows.map((r) => formatLedger(r, bills_of.get(String(r.name)) ?? []));
}

/**
 * The master kinds: each object's table, how its rows become objects, the columns `q` searches
 * and whether it has a parent to filter by.
 * @type {Record<'groups'|'ledgers'|'voucher_types'|'cost_categories'|'cost_centres', {table: string, objects: (db: MirrorDb, rows: Record<string, unknown>[]) => Promise<Record<string, any>[]>, searched: string[], has_parent: boolean}>}
 */
export const MASTERS = {
  groups: { table: 'mst_group', objects: async (_db, rows) => rows.map(formatGroup), searched: ['name'], has_parent: true },
  ledgers: { table: 'mst_ledger', objects: withOpeningBills, searched: ['name', 'alias'], has_parent: true },
  voucher_types: { table: 'mst_vouchertype', objects: async (_db, rows) => rows.map(formatVoucherType), searched: ['name'], has_parent: true },
  cost_categories: { table: 'mst_cost_category', objects: async (_db, rows) => rows.map(formatCostCategory), searched: ['name'], has_parent: false },
  cost_centres: { table: 'mst_cost_centre', objects: async (_db, rows) => rows.map(formatCostCentre), searched: ['name'], has_parent: true },
};

/** @typedef {keyof typeof MASTERS} MasterKind */

/**
 * A master list's filters.
 * @typedef {Object} MasterFilter
 * @property {string} [q] - part of the name (a ledger's alias too), in any case
 * @property {string} [parent] - the parent's exact name: a group's or ledger's group, a cost
 *   centre's parent centre, the type a voucher type is built on (a built-in type is its own)
 */

/**
 * A LIKE pattern for a substring, its wildcards escaped (with `ESCAPE '\'`), lower-cased to
 * match `lower(column)`.
 * @param {string} text
 */
const containsPattern = (text) => `%${text.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * One page of a master kind's objects, by name, filtered.
 * @param {MirrorDb} db
 * @param {MasterKind} kind
 * @param {{page: number, limit: number} & MasterFilter} options
 * @returns {Promise<{objects: Record<string, any>[], total: number}>}
 */
export async function readMasterObjects(db, kind, { page, limit, q = '', parent = '' }) {
  const { table, objects, searched, has_parent } = MASTERS[kind];
  /** @type {string[]} */
  const conditions = [];
  /** @type {unknown[]} */
  const params = [];
  const needle = q.trim();
  if (needle) {
    conditions.push(`(${searched.map((c) => `lower(${c}) LIKE ? ESCAPE '\\'`).join(' OR ')})`);
    params.push(...searched.map(() => containsPattern(needle)));
  }
  if (parent && has_parent) {
    conditions.push('parent = ?');
    params.push(parent);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const total = Number((await db.get(`SELECT count(*) AS n FROM ${table} ${where}`, params))?.n ?? 0);
  const rows = await db.query(`SELECT * FROM ${table} ${where} ORDER BY name, guid LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
  return { objects: await objects(db, rows), total };
}

/**
 * One master object by GUID.
 * @param {MirrorDb} db
 * @param {MasterKind} kind
 * @param {string} guid
 * @returns {Promise<Record<string, any>|null>}
 */
export async function readMasterObject(db, kind, guid) {
  const { table, objects } = MASTERS[kind];
  const row = await db.get(`SELECT * FROM ${table} WHERE guid = ?`, [guid]);
  return row ? (await objects(db, [row]))[0] : null;
}

/**
 * The company and what its data is as of: the sync that wrote it, and whether that sync tied
 * out to Tally's own balances.
 * @typedef {Object} AsOf
 * @property {string|null} synced_at - ISO time
 * @property {{matched: boolean, differences: import('../books.js').LedgerDifference[]}|null} tie_out - null when the sync had none
 */

/**
 * @param {MirrorDb} db
 * @returns {Promise<{company: Company, as_of: AsOf}|null>} null when the mirror has no company row
 */
export async function readCompany(db) {
  const row = await db.get('SELECT * FROM company');
  if (!row) return null;
  const tie_out = row.tie_out_json ? JSON.parse(String(row.tie_out_json)) : null;
  return {
    company: formatCompany(row),
    as_of: { synced_at: row.synced_at ? String(row.synced_at) : null, tie_out: tie_out ? { matched: Boolean(tie_out.matched), differences: tie_out.differences ?? [] } : null },
  };
}
