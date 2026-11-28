// @ts-check
// Cost categories and cost centres for the pages. A cost centre sits in a category and may
// sit under another cost centre; its allocations are parts of voucher lines (trn_cost_centre),
// each on the line it splits. Totals count vouchers that reach the books.

import { readChart } from './chart.js';
import { formatCostCategory, formatCostCentre } from './model.js';
import { matches, needleOf, pageOf, postsTest, refsOf, sortRows, textOf } from './query.js';

/** @typedef {import('./query.js').Ref} Ref */
/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/**
 * Each cost centre's allocation count and net total on posting vouchers.
 * @param {MirrorDb} db
 * @returns {Promise<Map<string, {allocations: number, amount_paise: number}>>} by cost centre name
 */
async function centreTotals(db) {
  const posts = await postsTest(db);
  const posting = new Set((await db.query('SELECT guid, voucher_type, is_accounting_voucher FROM trn_voucher')).filter(posts).map((v) => String(v.guid)));
  /** @type {Map<string, {allocations: number, amount_paise: number}>} */
  const totals = new Map();
  for (const c of await db.query('SELECT guid, cost_centre, amount_paise FROM trn_cost_centre')) {
    if (!posting.has(String(c.guid))) continue;
    const t = totals.get(String(c.cost_centre)) ?? { allocations: 0, amount_paise: 0 };
    t.allocations += 1;
    t.amount_paise += Number(c.amount_paise);
    totals.set(String(c.cost_centre), t);
  }
  return totals;
}

/**
 * @typedef {Object} CostCentreRow
 * @property {string} guid
 * @property {string} name
 * @property {Ref|null} parent - the cost centre it sits under
 * @property {Ref|null} category
 * @property {number} allocations - on posting vouchers
 * @property {number} amount_paise - their net total, Tally's sign
 */

/** Columns the cost centre list sorts by. */
export const COST_CENTRE_SORTS = /** @type {const} */ (['name', 'category', 'parent', 'allocations', 'amount']);

/**
 * @param {MirrorDb} db
 * @returns {Promise<CostCentreRow[]>}
 */
async function centreRows(db) {
  const totals = await centreTotals(db);
  const centre_ref = await refsOf(db, 'mst_cost_centre');
  const category_ref = await refsOf(db, 'mst_cost_category');
  return (await db.query('SELECT guid, name, parent, category FROM mst_cost_centre')).map((c) => ({
    guid: String(c.guid),
    name: String(c.name),
    parent: centre_ref(c.parent),
    category: category_ref(c.category),
    allocations: totals.get(String(c.name))?.allocations ?? 0,
    amount_paise: totals.get(String(c.name))?.amount_paise ?? 0,
  }));
}

/**
 * The company's cost centres, filtered, sorted and paged.
 * @param {MirrorDb} db
 * @param {{q?: string, category?: string, sort?: string, dir?: string, page?: number}} [options] - category: a category's GUID
 * @returns {Promise<{rows: CostCentreRow[], total: number, page: number, page_size: number, categories: Ref[]}>}
 */
export async function readCostCentres(db, { q = '', category = '', sort = 'name', dir = 'asc', page = 1 } = {}) {
  const needle = needleOf(q);
  const rows = (await centreRows(db))
    .filter((c) => !category || c.category?.guid === category)
    .filter((c) => matches(needle, c.name));
  sortRows(
    rows,
    {
      name: (a, b) => a.name.localeCompare(b.name),
      category: (a, b) => (a.category?.name ?? '').localeCompare(b.category?.name ?? ''),
      parent: (a, b) => (a.parent?.name ?? '').localeCompare(b.parent?.name ?? ''),
      allocations: (a, b) => a.allocations - b.allocations,
      amount: (a, b) => a.amount_paise - b.amount_paise,
    },
    sort,
    dir,
    (a, b) => a.name.localeCompare(b.name),
  );
  const categories = (await db.query('SELECT guid, name FROM mst_cost_category ORDER BY name')).map((c) => ({ guid: String(c.guid), name: String(c.name) }));
  return { ...pageOf(rows, page), categories };
}

/**
 * @typedef {Object} CostCategoryRow
 * @property {string} guid
 * @property {string} name
 * @property {boolean} allocate_revenue - Tally lets income and expense lines allocate to it
 * @property {boolean} allocate_non_revenue - Tally lets balance-sheet lines allocate to it
 * @property {number} centres
 * @property {number} allocations
 */

/**
 * @param {MirrorDb} db
 * @returns {Promise<CostCategoryRow[]>}
 */
async function categoryRows(db) {
  const centres = await centreRows(db);
  return (await db.query('SELECT guid, name, allocate_revenue, allocate_non_revenue FROM mst_cost_category')).map((c) => {
    const in_category = centres.filter((r) => r.category?.guid === c.guid);
    return {
      guid: String(c.guid),
      name: String(c.name),
      allocate_revenue: Boolean(Number(c.allocate_revenue)),
      allocate_non_revenue: Boolean(Number(c.allocate_non_revenue)),
      centres: in_category.length,
      allocations: in_category.reduce((sum, r) => sum + r.allocations, 0),
    };
  });
}

/** Columns the cost category list sorts by. */
export const COST_CATEGORY_SORTS = /** @type {const} */ (['name', 'centres', 'allocations']);

/**
 * The company's cost categories, sorted. A few dozen at most, so no paging.
 * @param {MirrorDb} db
 * @param {{q?: string, sort?: string, dir?: string}} [options]
 * @returns {Promise<{rows: CostCategoryRow[]}>}
 */
export async function readCostCategories(db, { q = '', sort = 'name', dir = 'asc' } = {}) {
  const needle = needleOf(q);
  const rows = (await categoryRows(db)).filter((c) => matches(needle, c.name));
  sortRows(
    rows,
    { name: (a, b) => a.name.localeCompare(b.name), centres: (a, b) => a.centres - b.centres, allocations: (a, b) => a.allocations - b.allocations },
    sort,
    dir,
    (a, b) => a.name.localeCompare(b.name),
  );
  return { rows };
}

/**
 * One cost category by GUID, with its cost centres.
 * @param {MirrorDb} db
 * @param {string} category_guid
 * @returns {Promise<{category: import('./model.js').CostCategory, summary: CostCategoryRow, centres: CostCentreRow[]}|null>}
 */
export async function readCostCategory(db, category_guid) {
  const category = await db.get('SELECT * FROM mst_cost_category WHERE guid = ?', [category_guid]);
  if (!category) return null;
  const summary = /** @type {CostCategoryRow} */ ((await categoryRows(db)).find((c) => c.guid === category_guid));
  const centres = (await centreRows(db)).filter((c) => c.category?.guid === category_guid).sort((a, b) => a.name.localeCompare(b.name));
  return { category: formatCostCategory(category), summary, centres };
}

/**
 * @typedef {Object} CostCentreAllocation - one allocation, on the voucher line it splits
 * @property {string} voucher_guid
 * @property {number} line
 * @property {string|null} date
 * @property {Ref|null} voucher_type
 * @property {string|null} voucher_number
 * @property {Ref|null} ledger
 * @property {import('./chart.js').AccountType|null} type - the ledger's
 * @property {number} amount_paise - Tally's sign
 * @property {boolean} posts
 */

/**
 * @typedef {Object} CostCentreView
 * @property {import('./model.js').CostCentre} cost_centre
 * @property {CostCentreRow} summary
 * @property {Ref[]} path - the cost centres above it, top first
 * @property {Ref[]} children - the cost centres directly under it
 * @property {{ledger: Ref|null, type: import('./chart.js').AccountType|null, amount_paise: number, allocations: number}[]} by_ledger
 *   totals on posting vouchers, largest first
 * @property {CostCentreAllocation[]} allocations - one page, newest first
 * @property {number} total - allocations, all pages
 * @property {number} page
 * @property {number} page_size
 */

/**
 * One cost centre by GUID, with its totals by ledger and its allocations.
 * @param {MirrorDb} db
 * @param {string} centre_guid
 * @param {{page?: number}} [options]
 * @returns {Promise<CostCentreView|null>}
 */
export async function readCostCentre(db, centre_guid, { page = 1 } = {}) {
  const cost_centre = await db.get('SELECT * FROM mst_cost_centre WHERE guid = ?', [centre_guid]);
  if (!cost_centre) return null;
  const rows = await centreRows(db);
  const summary = /** @type {CostCentreRow} */ (rows.find((c) => c.guid === centre_guid));
  const by_name = new Map(rows.map((c) => [c.name, c]));
  /** @type {Ref[]} */
  const path = [];
  for (let p = summary.parent; p && path.length < rows.length; p = by_name.get(p.name)?.parent ?? null) path.unshift(p);
  const children = rows.filter((c) => c.parent?.guid === centre_guid).map((c) => ({ guid: c.guid, name: c.name }));

  const posts = await postsTest(db);
  const type_ref = await refsOf(db, 'mst_vouchertype');
  const ledgers = new Map((await readChart(db)).rows.filter((r) => r.kind === 'ledger').map((r) => [r.name, r]));
  const allocations = (
    await db.query(
      `SELECT c.guid, c.line, c.ledger, c.amount_paise, v.date, v.voucher_type, v.voucher_number, v.is_accounting_voucher
       FROM trn_cost_centre c JOIN trn_voucher v ON v.guid = c.guid
       WHERE c.cost_centre = ? ORDER BY v.date DESC, v.${db.pull_order} DESC, c.line`,
      [String(cost_centre.name)],
    )
  ).map((a) => {
    const ledger = ledgers.get(String(a.ledger));
    return {
      voucher_guid: String(a.guid),
      line: Number(a.line),
      date: textOf(a.date),
      voucher_type: type_ref(a.voucher_type),
      voucher_number: textOf(a.voucher_number),
      ledger: a.ledger ? { guid: ledger?.guid ?? null, name: String(a.ledger) } : null,
      type: ledger?.type ?? null,
      amount_paise: Number(a.amount_paise),
      posts: posts(a),
    };
  });

  /** @type {Map<string, CostCentreView['by_ledger'][number]>} */
  const by_ledger = new Map();
  for (const a of allocations) {
    if (!a.posts) continue;
    const key = a.ledger?.name ?? '';
    const t = by_ledger.get(key) ?? { ledger: a.ledger, type: a.type, amount_paise: 0, allocations: 0 };
    t.amount_paise += a.amount_paise;
    t.allocations += 1;
    by_ledger.set(key, t);
  }
  return {
    cost_centre: formatCostCentre(cost_centre),
    summary,
    path,
    children,
    by_ledger: [...by_ledger.values()].sort((a, b) => Math.abs(b.amount_paise) - Math.abs(a.amount_paise)),
    ...(({ rows: page_rows, ...paging }) => ({ allocations: page_rows, ...paging }))(pageOf(allocations, page)),
  };
}
