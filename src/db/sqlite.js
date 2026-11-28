// @ts-check
// A company file: the mirror of one company in SQLite, as tally-sync keeps it. Writing it whole
// (replaceMirror, the pull's last step), reading it as the MirrorDb the readers take (withMirror),
// and what only the local UI shows: its tables and their sizes (readCompanyMirror). Node's
// built-in driver (node:sqlite): nothing native to build on Windows. Where the files live is
// the app's: these take a file's path.

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { COMPANY_TABLE_SQL, MIRROR_SCHEMA_VERSION, columnName, columnValue, createTableSql } from '../shape/schema.js';
import { readCompany } from '../web/model.js';

/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */

/** What a company file orders vouchers by within a day: the order the pull wrote them in. */
export const SQLITE_PULL_ORDER = 'rowid';

/**
 * Opens (creating if needed) a SQLite file in WAL mode, so a reader can read while the sync
 * process writes.
 * @param {string} file
 * @param {{readonly?: boolean}} [options]
 * @returns {DatabaseSync}
 */
export function openSqlite(file, { readonly = false } = {}) {
  if (!readonly) fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { readOnly: readonly });
  if (!readonly) db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  return db;
}

/**
 * Runs fn inside one transaction: everything or nothing.
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} fn
 * @returns {T}
 */
export function inTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

/**
 * Replaces a company's mirror with freshly pulled tables. Tables are dropped and recreated,
 * so a change in the definitions needs no migration. Rows go in in the pull's order, which the
 * rowid then keeps (SQLITE_PULL_ORDER).
 * @param {DatabaseSync} db
 * @param {Object} mirror
 * @param {{name: string, fields: {name: string, type: string}[]}[]} mirror.tables - definitions, in order
 * @param {Record<string, Record<string, unknown>[]>} mirror.rows - rows per table name, values as the pull parses them
 * @param {{guid: string, name: string, books_from: string|null, last_voucher_date: string|null, alter_id_master: number|null, alter_id_transaction: number|null}} mirror.info
 * @param {{run_id: number, synced_at: string, tie_out: unknown}} mirror.sync
 */
export function replaceMirror(db, { tables, rows, info, sync }) {
  inTransaction(db, () => {
    for (const table of tables) {
      db.exec(`DROP TABLE IF EXISTS "${table.name}";`);
      db.exec(createTableSql(table));
      const columns = table.fields.map((field) => `"${columnName(field)}"`).join(', ');
      const placeholders = table.fields.map(() => '?').join(', ');
      const insert = db.prepare(`INSERT INTO "${table.name}" (${columns}) VALUES (${placeholders})`);
      for (const row of rows[table.name] ?? []) insert.run(...table.fields.map((field) => columnValue(field, row[field.name])));
    }
    db.exec('DROP TABLE IF EXISTS "company";');
    db.exec(COMPANY_TABLE_SQL);
    db.prepare(
      'INSERT INTO "company" (guid, name, books_from, last_voucher_date, alter_id_master, alter_id_transaction, synced_at, run_id, tie_out_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(info.guid, info.name, info.books_from, info.last_voucher_date, info.alter_id_master, info.alter_id_transaction, sync.synced_at, sync.run_id, JSON.stringify(sync.tie_out));
    db.exec(`PRAGMA user_version = ${MIRROR_SCHEMA_VERSION};`);
  });
}

/**
 * The shape of a company file: MIRROR_SCHEMA_VERSION when it was written, 0 before any sync.
 * @param {DatabaseSync} db
 * @returns {number}
 */
export function readSchemaVersion(db) {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);
}

/**
 * A MirrorDb over an open SQLite file. Parameters bind to its `?` placeholders as they are.
 * @param {DatabaseSync} sqlite
 * @returns {MirrorDb}
 */
export function sqliteMirrorDb(sqlite) {
  const bind = (/** @type {unknown[]} */ params) => /** @type {import('node:sqlite').SQLInputValue[]} */ (params);
  return {
    query: async (sql, params = []) => sqlite.prepare(sql).all(...bind(params)),
    get: async (sql, params = []) => sqlite.prepare(sql).get(...bind(params)) ?? null,
    pull_order: SQLITE_PULL_ORDER,
  };
}

/**
 * Runs `read` on a company file, opened read-only, and closes it.
 * @template T
 * @param {string} file
 * @param {(db: MirrorDb) => Promise<T>} read
 * @returns {Promise<T|'outdated'|null>} null when there is no file yet; 'outdated' when an older
 *   version wrote it and the next sync hasn't rewritten it
 */
export async function withMirror(file, read) {
  if (!fs.existsSync(file)) return null;
  const sqlite = openSqlite(file, { readonly: true });
  try {
    if (readSchemaVersion(sqlite) !== MIRROR_SCHEMA_VERSION) return 'outdated';
    return await read(sqliteMirrorDb(sqlite));
  } finally {
    sqlite.close();
  }
}

/**
 * The file's tables (mst_* and trn_*), in the order the sync created them, with their columns.
 * @param {DatabaseSync} sqlite
 * @returns {{name: string, kind: 'master'|'transaction', columns: {name: string, type: string}[]}[]}
 */
function mirrorTables(sqlite) {
  return sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND (name LIKE 'mst\\_%' ESCAPE '\\' OR name LIKE 'trn\\_%' ESCAPE '\\') ORDER BY rowid")
    .all()
    .map((row) => {
      const name = String(row.name);
      const columns = sqlite.prepare(`PRAGMA table_info("${name}")`).all().map((c) => ({ name: String(c.name), type: String(c.type) }));
      return { name, kind: /** @type {'master'|'transaction'} */ (name.startsWith('mst_') ? 'master' : 'transaction'), columns };
    });
}

/**
 * @typedef {Object} CompanyMirror
 * @property {import('../web/model.js').Company} company
 * @property {import('../web/model.js').AsOf} as_of
 * @property {import('../books.js').TieOut|null} tie_out - the sync's whole tie-out, as the overview shows it
 * @property {{name: string, kind: 'master'|'transaction', rows: number}[]} tables
 */

/**
 * A company file: the company, its last sync, and its tables' sizes. Reads a file of any schema
 * version, since the company table's shape doesn't change with the definitions.
 * @param {string} file
 * @returns {Promise<CompanyMirror|null>} null when there is no file yet
 */
export async function readCompanyMirror(file) {
  if (!fs.existsSync(file)) return null;
  const sqlite = openSqlite(file, { readonly: true });
  try {
    const found = await readCompany(sqliteMirrorDb(sqlite));
    if (!found) return null;
    const row = sqlite.prepare('SELECT tie_out_json FROM company').get();
    const tables = mirrorTables(sqlite).map((table) => ({
      name: table.name,
      kind: table.kind,
      rows: Number(sqlite.prepare(`SELECT count(*) AS n FROM "${table.name}"`).get()?.n ?? 0),
    }));
    return { ...found, tie_out: row?.tie_out_json ? JSON.parse(String(row.tie_out_json)) : null, tables };
  } finally {
    sqlite.close();
  }
}
