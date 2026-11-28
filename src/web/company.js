// @ts-check
// What the overview shows of a company's mirror: the company, its last sync's whole tie-out,
// and how many of each object it holds. Over a MirrorDb, so both mirrors read it the same way;
// db/sqlite.js's readCompanyMirror(file) is this over a company file, with every table counted.

import { readCompany } from './model.js';

/** @typedef {import('./query.js').MirrorDb} MirrorDb */

/**
 * @typedef {Object} CompanyMirror
 * @property {import('./model.js').Company} company
 * @property {import('./model.js').AsOf} as_of
 * @property {import('../books.js').TieOut|null} tie_out - the sync's whole tie-out, as the overview shows it
 * @property {{name: string, kind: 'master'|'transaction', rows: number}[]} tables
 */

/** The tables the overview counts: the masters and transactions it links to. */
export const OVERVIEW_TABLES = ['mst_group', 'mst_ledger', 'mst_vouchertype', 'mst_cost_category', 'mst_cost_centre', 'trn_voucher'];

/**
 * The company, its tie-out and its tables' sizes.
 * @param {MirrorDb} db
 * @param {string[]} [tables] - the tables to count (mst_* and trn_* names); the overview's by default
 * @returns {Promise<CompanyMirror|null>} null when the mirror has no company
 */
export async function readCompanyMirror(db, tables = OVERVIEW_TABLES) {
  const found = await readCompany(db);
  if (!found) return null;
  const row = await db.get('SELECT tie_out_json FROM company');
  const counted = [];
  for (const name of tables) {
    if (!/^(mst|trn)_[a-z0-9_]+$/.test(name)) throw new Error(`Not a mirror table: ${name}`);
    counted.push({
      name,
      kind: /** @type {'master'|'transaction'} */ (name.startsWith('mst_') ? 'master' : 'transaction'),
      rows: Number((await db.get(`SELECT count(*) AS n FROM ${name}`))?.n ?? 0),
    });
  }
  return { ...found, tie_out: row?.tie_out_json ? JSON.parse(String(row.tie_out_json)) : null, tables: counted };
}
