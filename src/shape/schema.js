// @ts-check
// The mirror's shape: its tables (MIRROR_TABLES, from the definitions), the company table, the
// version, and the SQLite tables a company file holds. Column names are the definitions' (the
// product spec's names), and every amount column holds integer paise and is named <name>_paise.
// The same tables in Postgres: postgres.js.

import { MIRROR_TABLES } from './tables.js';

export { MIRROR_TABLES };

/**
 * The shape of a company file, stored as SQLite's user_version, and of the cloud's tables. Raise
 * it whenever the tables or columns change, so a reader knows which shape it has after an upgrade.
 */
export const MIRROR_SCHEMA_VERSION = 6;

/**
 * A column's type: a definitions field type, or one of the company table's own.
 * @typedef {import('./definitions.js').FieldType|'timestamp'|'json'} ColumnType
 */

/**
 * A table as the shape has it: its columns and their types, without how the pull reads them.
 * @typedef {Object} MirrorTable
 * @property {string} name
 * @property {'master'|'transaction'|'company'} kind
 * @property {{name: string, type: ColumnType, not_null?: boolean}[]} fields
 */

/**
 * The company file's own table: which company it holds and the sync that wrote it.
 * @type {MirrorTable}
 */
export const COMPANY_TABLE = {
  name: 'company',
  kind: 'company',
  fields: [
    { name: 'guid', type: 'text', not_null: true },
    { name: 'name', type: 'text', not_null: true },
    { name: 'books_from', type: 'date' },
    { name: 'last_voucher_date', type: 'date' },
    { name: 'alter_id_master', type: 'integer' },
    { name: 'alter_id_transaction', type: 'integer' },
    { name: 'synced_at', type: 'timestamp', not_null: true },
    { name: 'run_id', type: 'integer' },
    { name: 'tie_out_json', type: 'json' },
  ],
};

/**
 * @param {{name: string, type: string}} field
 * @returns {string}
 */
export function columnName(field) {
  return field.type === 'amount' ? `${field.name}_paise` : field.name;
}

/** How SQLite stores each type: dates and times as ISO text, logicals 0/1, amounts integer paise. */
const SQLITE_TYPES = { text: 'TEXT', date: 'TEXT', timestamp: 'TEXT', json: 'TEXT', logical: 'INTEGER', integer: 'INTEGER', amount: 'INTEGER', number: 'REAL', quantity: 'REAL', rate: 'REAL' };

/**
 * A table's CREATE TABLE in a company file.
 * @param {{name: string, fields: {name: string, type: string, not_null?: boolean}[]}} table
 * @returns {string}
 */
export function createTableSql(table) {
  const columns = table.fields.map((field) => `"${columnName(field)}" ${SQLITE_TYPES[field.type] ?? 'TEXT'}${field.not_null ? ' NOT NULL' : ''}`);
  return `CREATE TABLE "${table.name}" (${columns.join(', ')});`;
}

/** The company table's CREATE TABLE in a company file. */
export const COMPANY_TABLE_SQL = createTableSql(COMPANY_TABLE);

/**
 * Converts a parsed value to what the column stores: amounts to integer paise, logicals to 0/1.
 * @param {{type: string}} field
 * @param {unknown} value
 * @returns {string|number|null}
 */
export function columnValue(field, value) {
  if (value === null || value === undefined) return null;
  if (field.type === 'amount') return Math.round(Number(value) * 100);
  if (field.type === 'logical') return value ? 1 : 0;
  if (typeof value === 'number') return value;
  return String(value);
}
