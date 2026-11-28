// @ts-check
// Ledgers for the pages: the list, and one ledger with its details, entries, bills and cost
// centres. Read-only. A ledger's type and group path come from the chart; which details it has
// come from the built-in group on its branch, as in Tally's ledger screen.

import { nonPostingVoucherTypes } from '../books.js';
import { readChart, TYPE_ORDER } from './chart.js';
import { withOpeningBills } from './model.js';
import { PAGE_SIZE, placeholders } from './query.js';

export { PAGE_SIZE };

/**
 * The details a ledger has, by the built-in group on its branch (tally-sync docs/tally/ledger-fields-depend-on-group.md).
 * @typedef {'party'|'bank'|'tax'} DetailSection
 */

/** @type {Record<string, DetailSection>} */
const SECTION_OF_BUILT_IN = {
  'Sundry Creditors': 'party',
  'Sundry Debtors': 'party',
  'Bank Accounts': 'bank',
  'Bank OD A/c': 'bank',
  'Duties & Taxes': 'tax',
};

/** @typedef {import('./query.js').Ref} Ref */

/** A text value, null for none. @param {unknown} value @returns {string|null} */
const textOf = (value) => (value === null || value === undefined || value === '' ? null : String(value));
/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/**
 * @typedef {Object} LedgerEntry - one voucher line on the ledger
 * @property {string} voucher_guid
 * @property {number} line - the line's position in its voucher
 * @property {string|null} date
 * @property {string|null} voucher_type
 * @property {string|null} voucher_number
 * @property {string|null} narration
 * @property {Ref[]} particulars - the other ledgers on the voucher, as Tally's Particulars column
 * @property {number} amount_paise - negative is a debit
 * @property {boolean} posts - false for a voucher that doesn't reach the books: not an accounting voucher
 *   (a Receipt Note), or of a type that doesn't post (Memorandum, Reversing Journal), as in the tie-out
 * @property {number} running_paise - the balance after this line, from the opening, counting posting lines only
 * @property {{transaction_type: string|null, instrument_number: string|null, instrument_date: string|null, bankers_date: string|null}|null} bank
 */

/**
 * @typedef {Object} LedgerBill - one bill on the ledger, as Tally's bill-wise view
 * @property {string} name
 * @property {string|null} date - the opening bill's date, else the first voucher that raised it
 * @property {string|null} due_date - when Tally has one: the bill date plus its credit period
 * @property {number} opening_paise
 * @property {number} movement_paise - New Ref, Agst Ref and Advance lines on posting vouchers
 * @property {number} pending_paise - opening + movement; 0 when settled
 */

/**
 * @typedef {Object} LedgerView
 * @property {import('./model.js').Ledger} ledger - with its opening bills
 * @property {Ref[]} path - its groups, primary group first; empty for Profit & Loss A/c
 * @property {import('./chart.js').AccountType|null} type
 * @property {DetailSection[]} sections - from the built-in groups on its branch
 * @property {{opening_paise: number, debit_paise: number, credit_paise: number, closing_paise: number, lines: number}} totals
 *   debit and credit count posting lines; closing is Tally's own
 * @property {LedgerEntry[]} entries - one page, newest first
 * @property {number} page
 * @property {number} page_size
 * @property {{bills: LedgerBill[], on_account_paise: number}|null} bills - null when the ledger has no bills
 * @property {{cost_centre: Ref, amount_paise: number, lines: number}[]} cost_centres - totals on posting vouchers
 */

/**
 * @typedef {Object} LedgerLine - one voucher line on the ledger, before the page adds its particulars and bank
 * @property {string} voucher_guid
 * @property {number} line - the line's position in its voucher
 * @property {string|null} date
 * @property {string|null} voucher_type
 * @property {string|null} voucher_number
 * @property {string|null} narration - null for none, as every empty value in the mirror's answers
 * @property {number} amount_paise - negative is a debit
 * @property {boolean} posts
 * @property {number} running_paise - the balance after this line, from the opening, counting posting lines only
 */

/**
 * A ledger's entries, oldest first, with the running balance over posting vouchers, and their totals.
 * @param {MirrorDb} db
 * @param {Record<string, unknown>} ledger - its mst_ledger row
 * @returns {Promise<{entries: LedgerLine[], totals: LedgerView['totals']}>}
 */
export async function readLedgerEntries(db, ledger) {
  const non_posting = nonPostingVoucherTypes(await db.query('SELECT name, parent FROM mst_vouchertype'));
  const lines = await db.query(
    `SELECT a.guid, a.line, a.amount_paise, v.date, v.voucher_type, v.voucher_number, v.narration, v.is_accounting_voucher
     FROM trn_accounting a JOIN trn_voucher v ON v.guid = a.guid
     WHERE a.ledger = ? ORDER BY v.date, v.${db.pull_order}, a.line`,
    [String(ledger.name)],
  );
  let running = Number(ledger.opening_balance_paise ?? 0);
  let debit = 0;
  let credit = 0;
  const entries = lines.map((l) => {
    const amount = Number(l.amount_paise);
    const posts = Boolean(Number(l.is_accounting_voucher)) && !non_posting.has(String(l.voucher_type));
    if (posts) {
      running += amount;
      if (amount < 0) debit -= amount;
      else credit += amount;
    }
    return {
      voucher_guid: String(l.guid),
      line: Number(l.line),
      date: textOf(l.date),
      voucher_type: textOf(l.voucher_type),
      voucher_number: textOf(l.voucher_number),
      narration: textOf(l.narration),
      amount_paise: amount,
      posts,
      running_paise: running,
    };
  });
  return {
    entries,
    totals: {
      opening_paise: Number(ledger.opening_balance_paise ?? 0),
      debit_paise: debit,
      credit_paise: credit,
      closing_paise: Number(ledger.closing_balance_paise ?? 0),
      lines: lines.length,
    },
  };
}

/**
 * One ledger by GUID.
 * @param {MirrorDb} db
 * @param {string} ledger_guid
 * @param {{page?: number}} [options]
 * @returns {Promise<LedgerView|null>} null when the ledger doesn't exist
 */
export async function readLedger(db, ledger_guid, { page = 1 } = {}) {
  const row = await db.get('SELECT * FROM mst_ledger WHERE guid = ?', [ledger_guid]);
  if (!row) return null;
  const name = String(row.name);
  const [ledger] = await withOpeningBills(db, [row]);

  // Group path, type and built-in groups.
  const groups = new Map((await db.query('SELECT guid, name, parent, reserved_name FROM mst_group')).map((g) => [String(g.name), g]));
  /** @type {Ref[]} */
  const path = [];
  /** @type {DetailSection[]} */
  const sections = [];
  for (let g = groups.get(String(row.parent)); g && path.length <= groups.size; g = groups.get(String(g.parent))) {
    path.unshift({ guid: String(g.guid), name: String(g.name) });
    const section = SECTION_OF_BUILT_IN[String(g.reserved_name ?? '')];
    if (section && !sections.includes(section)) sections.push(section);
  }
  const chart_row = (await readChart(db)).rows.find((r) => r.kind === 'ledger' && r.guid === ledger_guid);

  const { entries, totals } = await readLedgerEntries(db, row);
  const posting_vouchers = new Set(entries.filter((e) => e.posts).map((e) => e.voucher_guid));
  const ledger_guids = new Map((await db.query('SELECT name, guid FROM mst_ledger')).map((l) => [String(l.name), String(l.guid)]));
  const bank_of = new Map(
    (await db.query('SELECT guid, line, transaction_type, instrument_number, instrument_date, bankers_date FROM trn_bank WHERE ledger = ?', [name])).map((b) => [`${b.guid}#${b.line}`, b]),
  );

  const current = Math.max(1, Math.floor(page));
  const page_entries = [...entries].reverse().slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const page_vouchers = [...new Set(page_entries.map((e) => e.voucher_guid))];
  /** @type {Map<string, Ref[]>} */
  const particulars = new Map();
  if (page_vouchers.length > 0) {
    const others = await db.query(`SELECT guid, ledger FROM trn_accounting WHERE guid IN (${placeholders(page_vouchers)}) AND ledger <> ? ORDER BY guid, line`, [...page_vouchers, name]);
    for (const o of others) {
      const list = particulars.get(String(o.guid)) ?? [];
      if (!list.some((r) => r.name === o.ledger)) list.push({ guid: ledger_guids.get(String(o.ledger)) ?? null, name: String(o.ledger) });
      particulars.set(String(o.guid), list);
    }
  }

  return {
    ledger,
    path,
    type: chart_row?.type ?? null,
    sections,
    totals,
    entries: page_entries.map((e) => {
      const bank = bank_of.get(`${e.voucher_guid}#${e.line}`);
      return {
        ...e,
        particulars: particulars.get(e.voucher_guid) ?? [],
        bank: bank
          ? {
              transaction_type: textOf(bank.transaction_type),
              instrument_number: textOf(bank.instrument_number),
              instrument_date: /** @type {string|null} */ (bank.instrument_date ?? null),
              bankers_date: /** @type {string|null} */ (bank.bankers_date ?? null),
            }
          : null,
      };
    }),
    page: current,
    page_size: PAGE_SIZE,
    bills: await readBills(db, row, posting_vouchers, entries.map((e) => ({ guid: e.voucher_guid, line: e.line, amount_paise: e.amount_paise, posts: e.posts }))),
    cost_centres: await readCostCentres(db, name, posting_vouchers),
  };
}

/**
 * The ledger's bills: opening bills and every bill line on a posting voucher, by bill name.
 * What isn't on a bill Tally shows as On Account: "On Account" bill lines, the part of the
 * opening no opening bill explains, and posting lines with no bill allocation at all (a ledger
 * whose bill-wise details were kept for only some entries).
 * @param {MirrorDb} db
 * @param {Record<string, unknown>} ledger - its mst_ledger row
 * @param {Set<string>} posting_vouchers
 * @param {{guid: string, line: number, amount_paise: number, posts: boolean}[]} entries - the ledger's lines
 * @returns {Promise<{bills: LedgerBill[], on_account_paise: number}|null>}
 */
async function readBills(db, ledger, posting_vouchers, entries) {
  const name = String(ledger.name);
  const opening = await db.query(`SELECT name, bill_date, due_date, opening_balance_paise FROM mst_opening_bill_allocation WHERE ledger = ? ORDER BY ${db.pull_order}`, [name]);
  const lines = (
    await db.query(`SELECT b.guid, b.name, b.bill_type, b.amount_paise, b.due_date, v.date FROM trn_bill b JOIN trn_voucher v ON v.guid = b.guid WHERE b.ledger = ? ORDER BY v.date, v.${db.pull_order}, b.${db.pull_order}`, [name])
  ).filter((b) => posting_vouchers.has(String(b.guid)));
  if (opening.length === 0 && lines.length === 0) return null;

  /** @type {Map<string, LedgerBill>} */
  const bills = new Map();
  const bill = (/** @type {string} */ bill_name) => {
    if (!bills.has(bill_name)) bills.set(bill_name, { name: bill_name, date: null, due_date: null, opening_paise: 0, movement_paise: 0, pending_paise: 0 });
    return /** @type {LedgerBill} */ (bills.get(bill_name));
  };
  let on_account = Number(ledger.opening_balance_paise ?? 0);
  for (const o of opening) {
    const b = bill(String(o.name));
    b.opening_paise += Number(o.opening_balance_paise ?? 0);
    b.date = /** @type {string|null} */ (o.bill_date ?? null);
    b.due_date = /** @type {string|null} */ (o.due_date ?? null);
    on_account -= Number(o.opening_balance_paise ?? 0);
  }
  for (const l of lines) {
    if (l.bill_type === 'On Account') {
      on_account += Number(l.amount_paise);
      continue;
    }
    const b = bill(String(l.name));
    b.movement_paise += Number(l.amount_paise);
    b.date ??= /** @type {string|null} */ (l.date ?? null);
    b.due_date ??= /** @type {string|null} */ (l.due_date ?? null);
  }
  const billed_lines = new Set((await db.query('SELECT DISTINCT guid, line FROM trn_bill WHERE ledger = ?', [name])).map((b) => `${b.guid}#${b.line}`));
  for (const e of entries) {
    if (e.posts && !billed_lines.has(`${e.guid}#${e.line}`)) on_account += e.amount_paise;
  }
  for (const b of bills.values()) b.pending_paise = b.opening_paise + b.movement_paise;
  return { bills: [...bills.values()].sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')) || a.name.localeCompare(b.name)), on_account_paise: on_account };
}

/**
 * The ledger's cost-centre totals on posting vouchers.
 * @param {MirrorDb} db
 * @param {string} ledger_name
 * @param {Set<string>} posting_vouchers
 */
async function readCostCentres(db, ledger_name, posting_vouchers) {
  const guid_of = new Map((await db.query('SELECT name, guid FROM mst_cost_centre')).map((c) => [String(c.name), String(c.guid)]));
  /** @type {Map<string, {cost_centre: Ref, amount_paise: number, lines: number}>} */
  const totals = new Map();
  for (const c of await db.query('SELECT guid, cost_centre, amount_paise FROM trn_cost_centre WHERE ledger = ?', [ledger_name])) {
    if (!posting_vouchers.has(String(c.guid))) continue;
    const key = String(c.cost_centre);
    const t = totals.get(key) ?? { cost_centre: { guid: guid_of.get(key) ?? null, name: key }, amount_paise: 0, lines: 0 };
    t.amount_paise += Number(c.amount_paise);
    t.lines += 1;
    totals.set(key, t);
  }
  return [...totals.values()].sort((a, b) => a.cost_centre.name.localeCompare(b.cost_centre.name));
}

/**
 * @typedef {Object} LedgerListRow
 * @property {string} guid
 * @property {string} name
 * @property {Ref|null} group - its parent group; null for Profit & Loss A/c
 * @property {import('./chart.js').AccountType|null} type
 * @property {number} closing_paise
 * @property {number} lines
 * @property {string} gstin
 */

/** Columns the ledger list sorts by. */
export const LEDGER_SORTS = /** @type {const} */ (['name', 'group', 'type', 'closing', 'lines']);

/**
 * @typedef {Object} LedgerListOptions
 * @property {string} [q] - part of the name, alias or GSTIN
 * @property {import('./chart.js').AccountType|''} [type]
 * @property {string} [group] - a group's GUID: ledgers anywhere under it
 * @property {typeof LEDGER_SORTS[number]} [sort]
 * @property {'asc'|'desc'} [dir]
 * @property {number} [page]
 */

/**
 * @typedef {Object} LedgerList
 * @property {LedgerListRow[]} rows - one page
 * @property {number} total - ledgers matching the filters
 * @property {number} page
 * @property {number} page_size
 * @property {Ref[]} groups - every group, by name, for the group filter
 */

/**
 * The company's ledgers, filtered, sorted and paged.
 * @param {MirrorDb} db
 * @param {LedgerListOptions} [options]
 * @returns {Promise<LedgerList>}
 */
export async function readLedgers(db, { q = '', type = '', group = '', sort = 'name', dir = 'asc', page = 1 } = {}) {
  const chart = await readChart(db);
  const extra = new Map((await db.query('SELECT guid, alias, gstin FROM mst_ledger')).map((l) => [String(l.guid), l]));
  const group_guid = new Map(chart.rows.filter((r) => r.kind === 'group').map((r) => [r.name, r.guid]));

  /** @type {Set<string>|null} names of the chosen group and every group under it */
  let under = null;
  if (group) {
    const root = chart.rows.find((r) => r.kind === 'group' && r.guid === group);
    under = new Set();
    if (root) {
      /** @type {import('./chart.js').ChartNode[]} */
      const stack = [...chart.tree];
      while (stack.length) {
        const n = /** @type {import('./chart.js').ChartNode} */ (stack.pop());
        if (n.kind === 'group' && (n.guid === group || under.has(n.parent))) under.add(n.name);
        stack.push(...n.children);
      }
    }
  }

  const needle = q.trim().toLowerCase();
  /** @type {LedgerListRow[]} */
  const rows = chart.rows
    .filter((r) => r.kind === 'ledger')
    .filter((r) => !type || r.type === type)
    .filter((r) => !under || under.has(r.parent))
    .filter((r) => {
      if (!needle) return true;
      const e = extra.get(r.guid);
      return [r.name, e?.alias, e?.gstin].some((v) => String(v ?? '').toLowerCase().includes(needle));
    })
    .map((r) => ({
      guid: r.guid,
      name: r.name,
      group: r.parent ? { guid: group_guid.get(r.parent) ?? null, name: r.parent } : null,
      type: r.type,
      closing_paise: r.closing_paise,
      lines: r.lines,
      gstin: String(extra.get(r.guid)?.gstin ?? ''),
    }));

  /** @type {Record<typeof LEDGER_SORTS[number], (a: LedgerListRow, b: LedgerListRow) => number>} */
  const compare = {
    name: (a, b) => a.name.localeCompare(b.name),
    group: (a, b) => (a.group?.name ?? '').localeCompare(b.group?.name ?? ''),
    type: (a, b) => TYPE_ORDER.indexOf(/** @type {any} */ (a.type)) - TYPE_ORDER.indexOf(/** @type {any} */ (b.type)),
    closing: (a, b) => a.closing_paise - b.closing_paise,
    lines: (a, b) => a.lines - b.lines,
  };
  const by = compare[sort] ?? compare.name;
  const sign = dir === 'desc' ? -1 : 1;
  rows.sort((a, b) => sign * by(a, b) || a.name.localeCompare(b.name));

  const current = Math.max(1, Math.floor(page));
  return {
    rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    total: rows.length,
    page: current,
    page_size: PAGE_SIZE,
    groups: chart.rows.filter((r) => r.kind === 'group').map((r) => ({ guid: r.guid, name: r.name })),
  };
}
