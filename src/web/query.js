// @ts-check
// What the readers share: the database they read through, which vouchers reach the books, and
// sorting and paging a list. Lists are small enough (a few thousand rows) to filter and sort in
// memory, which keeps the sort right across pages.
//
// The readers take a MirrorDb, not a database handle, so the same readers run over a company
// file (SQLite) and over the cloud mirror (Postgres): their SQL is plain (no SQLite-only
// functions), with `?` placeholders that each database's binding turns into its own (src/db/).

import { nonPostingVoucherTypes } from '../books.js';

/** Rows per page in every list. */
export const PAGE_SIZE = 100;

/** @typedef {{guid: string|null, name: string}} Ref - a master by name; guid null when the name isn't among the mirror's masters */

/**
 * One company's mirror, as the readers read it: db/sqlite.js gives one over a company file,
 * db/postgres.js one over an org's rows in the cloud.
 * @typedef {Object} MirrorDb
 * @property {(sql: string, params?: unknown[]) => Promise<Record<string, any>[]>} query - every row
 * @property {(sql: string, params?: unknown[]) => Promise<Record<string, any>|null>} get - the first row; null when there is none
 * @property {string} pull_order - the column that keeps the order the pull wrote a table's rows
 *   in, which is Tally's (vouchers within a day, allocations within a line): SQLite's rowid in a
 *   company file, a column filled from it in Postgres
 */

/**
 * Whether a voucher reaches the books: an accounting voucher whose type isn't built on
 * Memorandum or Reversing Journal, as the tie-out counts them.
 * @param {MirrorDb} db
 * @returns {Promise<(voucher: Record<string, unknown>) => boolean>} takes a trn_voucher row with voucher_type and is_accounting_voucher
 */
export async function postsTest(db) {
  const non_posting = nonPostingVoucherTypes(await db.query('SELECT name, parent FROM mst_vouchertype'));
  return (voucher) => Boolean(Number(voucher.is_accounting_voucher)) && !non_posting.has(String(voucher.voucher_type));
}

/**
 * A name → GUID map for a master table, for turning Tally's by-name references into links.
 * @param {MirrorDb} db
 * @param {'mst_group'|'mst_ledger'|'mst_vouchertype'|'mst_cost_category'|'mst_cost_centre'} table
 * @returns {Promise<(name: unknown) => Ref|null>} null for an empty name
 */
export async function refsOf(db, table) {
  const guids = new Map((await db.query(`SELECT name, guid FROM ${table}`)).map((r) => [String(r.name), String(r.guid)]));
  return (name) => (name === null || name === undefined || name === '' ? null : { guid: guids.get(String(name)) ?? null, name: String(name) });
}

/**
 * `?, ?, ?` for an IN list.
 * @param {unknown[]} values
 */
export const placeholders = (values) => values.map(() => '?').join(', ');

/**
 * @template T
 * @param {T[]} rows
 * @param {Record<string, (a: T, b: T) => number>} compare - by sort key; the first is the default
 * @param {string} sort
 * @param {'asc'|'desc'|string} dir
 * @param {(a: T, b: T) => number} tie - the order between equal rows
 * @returns {T[]} the rows, sorted in place
 */
export function sortRows(rows, compare, sort, dir, tie) {
  const by = compare[sort] ?? Object.values(compare)[0];
  const sign = dir === 'desc' ? -1 : 1;
  return rows.sort((a, b) => sign * by(a, b) || tie(a, b));
}

/**
 * One page of a list.
 * @template T
 * @param {T[]} rows - every matching row, sorted
 * @param {number} page - 1-based
 * @returns {{rows: T[], total: number, page: number, page_size: number}}
 */
export function pageOf(rows, page) {
  const current = Math.max(1, Math.floor(page) || 1);
  return { rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), total: rows.length, page: current, page_size: PAGE_SIZE };
}

/** A text value, null for none, as every empty value in the mirror's answers. @param {unknown} value @returns {string|null} */
export const textOf = (value) => (value === null || value === undefined || value === '' ? null : String(value));

/** @param {string} text */
export const needleOf = (text) => String(text ?? '').trim().toLowerCase();

/**
 * @param {string} needle - from needleOf
 * @param {...unknown} values
 */
export const matches = (needle, ...values) => !needle || values.some((v) => String(v ?? '').toLowerCase().includes(needle));
