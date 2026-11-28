// @ts-check
// A company's reports: trial balance, balance sheet, profit and loss, cash flow, in Tally's
// layout. A report is the chart's tree with each ledger's figure for a date or a period, which
// comes from the ledger's opening and its posting lines (tally-sync docs/tally/ledger-balances-and-profit-and-loss.md).
// Read-only, for the pages.

import { PROFIT_AND_LOSS } from '../books.js';
import { buildChart } from './chart.js';
import { postsTest } from './query.js';

/** @typedef {import('./chart.js').ChartNode} ChartNode */
/** @typedef {import('./query.js').Ref} Ref */
/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/** The built-in groups whose ledgers hold cash: the cash flow's own accounts. */
const CASH_GROUPS = new Set(['Cash-in-Hand', 'Bank Accounts', 'Bank OD A/c']);

/** Before any voucher. Year 1, not 0: Postgres has no year 0. */
const BEFORE_EVERYTHING = '0001-01-01';

/**
 * The first day of the Indian financial year (April to March) a date falls in.
 * @param {string} date - YYYY-MM-DD
 * @returns {string}
 */
export function financialYearStart(date) {
  const year = Number(date.slice(0, 4));
  return `${Number(date.slice(5, 7)) >= 4 ? year : year - 1}-04-01`;
}

/** @param {string} date - YYYY-MM-DD */
function dayBefore(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/**
 * Each ledger's posting lines between two dates, both included, summed, with their count.
 * @param {MirrorDb} db
 * @param {(voucher: Record<string, unknown>) => boolean} posts
 * @param {string} from
 * @param {string} to
 * @returns {Promise<Map<string, {sum: number, lines: number}>>} by ledger name
 */
async function lineSums(db, posts, from, to) {
  const rows = await db.query(
    `SELECT a.ledger, v.voucher_type, v.is_accounting_voucher, sum(a.amount_paise) AS sum, count(*) AS lines
     FROM trn_accounting a JOIN trn_voucher v ON v.guid = a.guid
     WHERE v.date >= ? AND v.date <= ?
     GROUP BY a.ledger, v.voucher_type, v.is_accounting_voucher`,
    [from, to],
  );
  /** @type {Map<string, {sum: number, lines: number}>} */
  const sums = new Map();
  for (const row of rows) {
    if (!posts(row)) continue;
    const name = String(row.ledger);
    const current = sums.get(name) ?? { sum: 0, lines: 0 };
    sums.set(name, { sum: current.sum + Number(row.sum), lines: current.lines + Number(row.lines) });
  }
  return sums;
}

/**
 * What every report starts from: the mirror's groups and ledgers, and which vouchers post.
 * @param {MirrorDb} db
 */
async function readBooks(db) {
  return {
    groups: await db.query('SELECT guid, name, parent, reserved_name, is_revenue, is_deemed_positive, affects_gross_profit, sort_position FROM mst_group'),
    ledgers: await db.query('SELECT guid, name, parent, is_revenue, opening_balance_paise FROM mst_ledger'),
    posts: await postsTest(db),
  };
}

/** @typedef {Awaited<ReturnType<typeof readBooks>>} Books */

/**
 * The chart's tree with a figure of our choosing on each ledger, summed up the groups.
 * @param {Books} books
 * @param {(ledger: Record<string, unknown>) => {opening: number, closing: number, lines: number}} figure
 * @returns {ChartNode[]}
 */
function treeOf(books, figure) {
  const lines = new Map();
  const ledgers = books.ledgers.map((ledger) => {
    const f = figure(ledger);
    lines.set(String(ledger.name), f.lines);
    return { ...ledger, opening_balance_paise: f.opening, closing_balance_paise: f.closing };
  });
  return buildChart({ groups: books.groups, ledgers, lines }).tree;
}

/**
 * Drops the nodes with nothing to show: no opening, no closing, no lines.
 * @param {ChartNode[]} nodes
 * @returns {ChartNode[]}
 */
function prune(nodes) {
  return nodes
    .filter((n) => n.opening_paise !== 0 || n.closing_paise !== 0 || n.lines !== 0)
    .map((n) => ({ ...n, children: prune(n.children) }));
}

const sumOf = (/** @type {ChartNode[]} */ nodes) => nodes.reduce((total, n) => total + n.closing_paise, 0);

/**
 * The date the company's books start from: before it, a report shows only the openings.
 * @param {MirrorDb} db
 * @returns {Promise<string|null>} null when Tally gave none
 */
async function booksFrom(db) {
  const books_from = (await db.get('SELECT books_from FROM company'))?.books_from;
  return books_from ? String(books_from) : null;
}

/**
 * Balances at a date, as Tally's balance sheet and trial balance take them. A balance-sheet
 * ledger's balance is its opening plus its lines to the date. Income and expense ledgers start
 * each financial year at zero: what they made before it is in Profit & Loss A/c.
 * @param {Books} books
 * @param {MirrorDb} db
 * @param {string} date
 */
async function balancesAt(books, db, date) {
  const year_start = financialYearStart(date);
  const before_year = await lineSums(db, books.posts, BEFORE_EVERYTHING, dayBefore(year_start));
  const in_year = await lineSums(db, books.posts, year_start, date);
  const revenue = books.ledgers.filter((l) => l.is_revenue);
  const sum = (/** @type {Map<string, {sum: number}>} */ sums, /** @type {Record<string, unknown>[]} */ ledgers) =>
    ledgers.reduce((total, l) => total + (sums.get(String(l.name))?.sum ?? 0), 0);
  const pl = books.ledgers.find((l) => l.name === PROFIT_AND_LOSS && !l.parent);
  const pl_own = pl ? [pl] : [];

  // Profit & Loss A/c: its opening, its own lines, and every year's profit before this one.
  const pl_opening = Number(pl?.opening_balance_paise ?? 0) + sum(before_year, pl_own) + sum(before_year, revenue);
  const pl_current = sum(in_year, pl_own) + sum(in_year, revenue);

  /** @param {Record<string, unknown>} ledger */
  const figure = (ledger) => {
    const name = String(ledger.name);
    const lines = in_year.get(name)?.lines ?? 0;
    if (ledger === pl) return { opening: pl_opening, closing: pl_opening + sum(in_year, pl_own), lines };
    if (ledger.is_revenue) return { opening: 0, closing: in_year.get(name)?.sum ?? 0, lines };
    const opening = Number(ledger.opening_balance_paise ?? 0) + (before_year.get(name)?.sum ?? 0);
    return { opening, closing: opening + (in_year.get(name)?.sum ?? 0), lines };
  };
  return { year_start, tree: treeOf(books, figure), profit_and_loss: { guid: pl ? String(pl.guid) : null, opening_paise: pl_opening, current_paise: pl_current } };
}

/**
 * @typedef {Object} TrialBalance
 * @property {string} date - the date it's at (the envelope's `as_of` is when the data was synced)
 * @property {string} year_start - the financial year the income and expense figures run from
 * @property {ChartNode[]} tree - primary groups in Tally's order, then Profit & Loss A/c; each
 *   node's closing is its balance (Tally's sign: negative is a debit), its opening the balance at
 *   the year's start. Nodes with nothing in them are left out.
 * @property {number} debit_paise - the top-level rows' debit balances (each primary group's net), summed: Tally's sign, so negative
 * @property {number} credit_paise - their credit balances, summed: positive. debit_paise + credit_paise is 0 when they agree
 */

/**
 * The trial balance at a date, as Tally's: balance-sheet groups at their balance, income and
 * expense groups at the year's movement, Profit & Loss A/c with the years before. Debits equal
 * credits, since every voucher balances and the openings net to zero.
 * @param {MirrorDb} db
 * @param {{date: string}} options
 * @returns {Promise<TrialBalance & {books_from: string|null}>}
 */
export async function readTrialBalance(db, { date }) {
  const { year_start, tree } = await balancesAt(await readBooks(db), db, date);
  const nodes = prune(tree);
  // The rows shown, as Tally's Grand Total: each primary group's net in the column of its side.
  const balances = nodes.map((n) => n.closing_paise);
  return {
    date,
    year_start,
    tree: nodes,
    debit_paise: balances.filter((b) => b < 0).reduce((a, b) => a + b, 0),
    credit_paise: balances.filter((b) => b > 0).reduce((a, b) => a + b, 0),
    books_from: await booksFrom(db),
  };
}

/**
 * @typedef {Object} BalanceSheet
 * @property {string} date - the date it's at
 * @property {string} year_start
 * @property {ChartNode[]} liabilities - the liability primary groups, Capital Account among them (Tally has no equity)
 * @property {ChartNode[]} assets
 * @property {{guid: string|null, opening_paise: number, current_paise: number, closing_paise: number}} profit_and_loss -
 *   Profit & Loss A/c on the liabilities side: what it held at the year's start, and the year's profit to the date;
 *   guid null when the company has no such ledger
 * @property {number} liabilities_paise - the side's total, Tally's sign (a credit is positive)
 * @property {number} assets_paise - the side's total, Tally's sign (a debit is negative)
 * @property {number} difference_paise - liabilities_paise + assets_paise: 0 when the sides agree
 */

/**
 * The balance sheet at a date, in Tally's layout: Liabilities (with Capital Account and Profit
 * & Loss A/c) beside Assets.
 * @param {MirrorDb} db
 * @param {{date: string}} options
 * @returns {Promise<BalanceSheet & {books_from: string|null}>}
 */
export async function readBalanceSheet(db, { date }) {
  const { year_start, tree, profit_and_loss } = await balancesAt(await readBooks(db), db, date);
  const nodes = prune(tree);
  const liabilities = nodes.filter((n) => n.kind === 'group' && n.type === 'liability');
  const assets = nodes.filter((n) => n.kind === 'group' && n.type === 'asset');
  const pl = { ...profit_and_loss, closing_paise: profit_and_loss.opening_paise + profit_and_loss.current_paise };
  const liabilities_paise = sumOf(liabilities) + pl.closing_paise;
  const assets_paise = sumOf(assets);
  return { date, year_start, liabilities, assets, profit_and_loss: pl, liabilities_paise, assets_paise, difference_paise: liabilities_paise + assets_paise, books_from: await booksFrom(db) };
}

/**
 * @typedef {Object} ProfitAndLoss
 * @property {string} date_from - the period's first day
 * @property {string} date_to - its last day, included
 * @property {{income: ChartNode[], expense: ChartNode[]}} trading - the groups that affect gross profit
 *   (sales, purchases, direct incomes and expenses), each node's closing its movement in the period
 * @property {{income: ChartNode[], expense: ChartNode[]}} indirect
 * @property {number} gross_profit_paise - negative is a loss
 * @property {number} net_profit_paise
 */

/**
 * Profit and loss for a period, in Tally's two parts: the trading account down to gross
 * profit, then indirect incomes and expenses down to net profit.
 * @param {MirrorDb} db
 * @param {{date_from: string, date_to: string}} options
 * @returns {Promise<ProfitAndLoss & {books_from: string|null}>}
 */
export async function readProfitAndLoss(db, { date_from, date_to }) {
  const books = await readBooks(db);
  const in_period = await lineSums(db, books.posts, date_from, date_to);
  const tree = treeOf(books, (ledger) => {
    const f = ledger.is_revenue ? in_period.get(String(ledger.name)) : undefined;
    return { opening: 0, closing: f?.sum ?? 0, lines: f?.lines ?? 0 };
  });
  const gross = new Set(books.groups.filter((g) => !g.parent && g.affects_gross_profit).map((g) => String(g.name)));
  const revenue = prune(tree).filter((n) => n.kind === 'group' && (n.type === 'income' || n.type === 'expense'));
  const part = (/** @type {boolean} */ trading) => {
    const nodes = revenue.filter((n) => gross.has(n.name) === trading);
    return { income: nodes.filter((n) => n.type === 'income'), expense: nodes.filter((n) => n.type === 'expense') };
  };
  const trading = part(true);
  const indirect = part(false);
  const gross_profit_paise = sumOf([...trading.income, ...trading.expense]);
  return { date_from, date_to, trading, indirect, gross_profit_paise, net_profit_paise: gross_profit_paise + sumOf([...indirect.income, ...indirect.expense]), books_from: await booksFrom(db) };
}

/**
 * @typedef {Object} CashFlowLine - a ledger on the other side of the cash, its figures its own lines, in Tally's sign
 * @property {Ref} ledger
 * @property {number} inflow_paise - its credits on vouchers that move cash: money in, positive
 * @property {number} outflow_paise - its debits on them: money out, negative
 */

/**
 * @typedef {Object} CashFlowGroup
 * @property {Ref|null} group - the other side's group; null for a ledger with none (Profit & Loss A/c)
 * @property {number} inflow_paise
 * @property {number} outflow_paise
 * @property {CashFlowLine[]} ledgers - the group's ledgers, by net flow (inflow_paise + outflow_paise), largest in first
 */

/**
 * @typedef {Object} CashFlow
 * @property {string} date_from - the period's first day
 * @property {string} date_to - its last day, included
 * @property {{ledger: Ref, opening_paise: number, closing_paise: number}[]} accounts - the cash and
 *   bank ledgers that hold anything in the period, their balances in Tally's sign (money held is a debit, negative)
 * @property {number} opening_paise - cash and bank at the start, Tally's sign
 * @property {CashFlowGroup[]} groups - where the cash came from and went, by the group of the
 *   other side of each voucher; largest net inflow first
 * @property {number} inflow_paise - the other side's credits: money in, positive
 * @property {number} outflow_paise - the other side's debits: money out, negative
 * @property {number} closing_paise - opening_paise - (inflow_paise + outflow_paise), which is cash and bank
 *   at the end in Tally's sign: money in is a debit on cash, so it makes the balance more negative
 */

/**
 * The cash flow for a period: the money into and out of cash and bank ledgers (those under
 * Cash-in-Hand, Bank Accounts and Bank OD A/c), by what was on the other side. On a voucher that
 * moves cash, each line that isn't cash is cash in (a credit) or out (a debit) for its amount, so
 * a payment split across expenses and TDS splits exactly. Transfers between cash and bank net out.
 * @param {MirrorDb} db
 * @param {{date_from: string, date_to: string}} options
 * @returns {Promise<CashFlow & {books_from: string|null}>}
 */
export async function readCashFlow(db, { date_from, date_to }) {
  const books = await readBooks(db);
  const children = new Map();
  for (const g of books.groups) children.set(String(g.parent), [...(children.get(String(g.parent)) ?? []), String(g.name)]);
  const cash_groups = new Set();
  const visit = (/** @type {string} */ name) => {
    if (cash_groups.has(name)) return;
    cash_groups.add(name);
    for (const child of children.get(name) ?? []) visit(child);
  };
  for (const g of books.groups) if (CASH_GROUPS.has(String(g.reserved_name ?? ''))) visit(String(g.name));
  const cash = books.ledgers.filter((l) => cash_groups.has(String(l.parent)));
  const cash_names = new Set(cash.map((l) => String(l.name)));

  const before = await lineSums(db, books.posts, BEFORE_EVERYTHING, dayBefore(date_from));
  const during = await lineSums(db, books.posts, date_from, date_to);
  const accounts = cash
    .map((l) => {
      const name = String(l.name);
      const opening = Number(l.opening_balance_paise ?? 0) + (before.get(name)?.sum ?? 0);
      return { ledger: { guid: String(l.guid), name }, opening_paise: opening, closing_paise: opening + (during.get(name)?.sum ?? 0), lines: during.get(name)?.lines ?? 0 };
    })
    .filter((a) => a.opening_paise !== 0 || a.closing_paise !== 0 || a.lines !== 0)
    .map(({ lines: _lines, ...a }) => a)
    .sort((a, b) => a.ledger.name.localeCompare(b.ledger.name));

  // Every posting line in the period on a voucher that has a cash line.
  const lines = (
    await db.query(
      `SELECT a.guid, a.ledger, a.amount_paise, v.voucher_type, v.is_accounting_voucher
       FROM trn_accounting a JOIN trn_voucher v ON v.guid = a.guid
       WHERE v.date >= ? AND v.date <= ?`,
      [date_from, date_to],
    )
  ).filter((l) => books.posts(l));
  const moves_cash = new Set(lines.filter((l) => cash_names.has(String(l.ledger))).map((l) => String(l.guid)));

  const ledger_rows = new Map(books.ledgers.map((l) => [String(l.name), l]));
  const group_guids = new Map(books.groups.map((g) => [String(g.name), String(g.guid)]));
  /** @type {Map<string, CashFlowGroup>} */
  const groups = new Map();
  for (const line of lines) {
    const name = String(line.ledger);
    if (!moves_cash.has(String(line.guid)) || cash_names.has(name)) continue;
    const ledger = ledger_rows.get(name);
    const parent = String(ledger?.parent ?? '');
    const group = groups.get(parent) ?? { group: parent ? { guid: group_guids.get(parent) ?? null, name: parent } : null, inflow_paise: 0, outflow_paise: 0, ledgers: [] };
    groups.set(parent, group);
    let row = group.ledgers.find((r) => r.ledger.name === name);
    if (!row) {
      row = { ledger: { guid: ledger ? String(ledger.guid) : null, name }, inflow_paise: 0, outflow_paise: 0 };
      group.ledgers.push(row);
    }
    const amount = Number(line.amount_paise);
    if (amount > 0) {
      row.inflow_paise += amount;
      group.inflow_paise += amount;
    } else {
      row.outflow_paise += amount;
      group.outflow_paise += amount;
    }
  }
  const net = (/** @type {{inflow_paise: number, outflow_paise: number}} */ r) => r.inflow_paise + r.outflow_paise;
  const sorted = [...groups.values()].sort((a, b) => net(b) - net(a));
  for (const g of sorted) g.ledgers.sort((a, b) => net(b) - net(a));

  const opening_paise = accounts.reduce((total, a) => total + a.opening_paise, 0);
  const inflow_paise = sorted.reduce((total, g) => total + g.inflow_paise, 0);
  const outflow_paise = sorted.reduce((total, g) => total + g.outflow_paise, 0);
  return { date_from, date_to, accounts, opening_paise, groups: sorted, inflow_paise, outflow_paise, closing_paise: opening_paise - inflow_paise - outflow_paise, books_from: await booksFrom(db) };
}
