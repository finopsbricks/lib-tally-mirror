// @ts-check
// The mirror's tables in Postgres, for the cloud mirror: the same tables and columns as a
// company file, in schema `mirror`, plus
//   - `org` on every row: the cloud keeps every org's company in the same tables;
//   - `pull_order` on every table but company: the order the pull wrote the rows in, which a
//     company file keeps as SQLite's rowid and the readers order by where Tally's order matters
//     (vouchers within a day, allocations within a line, a ledger's opening bills). The cloud's
//     load fills it from that rowid;
//   - text in byte order (COLLATE "C"), as SQLite compares and sorts it, so lists sort and page
//     the same on both;
//   - schema `mirror_org`: a view per table with one org's rows (the org named by the
//     `mirror.org` setting) and without `org`. The Postgres MirrorDb (db/postgres.js) reads
//     through these, so the readers' plain SQL needs no org condition of its own.
// sql/postgres.sql is this DDL, generated (npm run gen) for psql.

import { columnName, COMPANY_TABLE, MIRROR_SCHEMA_VERSION, MIRROR_TABLES } from './schema.js';

/** The schema holding the tables. */
export const POSTGRES_SCHEMA = 'mirror';

/** The schema holding one org's view of each table. */
export const ORG_SCHEMA = 'mirror_org';

/** The setting that names the org the views show. */
export const ORG_SETTING = 'mirror.org';

/** The column that keeps the pull's order, on every table the definitions give. */
export const PULL_ORDER_COLUMN = 'pull_order';

/** How Postgres stores each type. */
const POSTGRES_TYPES = {
  text: 'TEXT COLLATE "C"',
  date: 'DATE',
  timestamp: 'TIMESTAMPTZ',
  json: 'JSON', // not JSONB, which rewrites the text (spacing, key order)
  logical: 'BOOLEAN',
  integer: 'INTEGER',
  amount: 'BIGINT',
  number: 'DOUBLE PRECISION',
  quantity: 'DOUBLE PRECISION',
  rate: 'DOUBLE PRECISION',
};

/** Every table in the cloud: the definitions' tables, then the company table. */
export const POSTGRES_TABLES = [...MIRROR_TABLES, COMPANY_TABLE];

/**
 * A table's columns in Postgres, without `org`: the company file's columns, then `pull_order`
 * where the table has it. The load inserts these, with `org`.
 * @param {import('./schema.js').MirrorTable} table
 * @returns {{name: string, pg_type: string, not_null: boolean}[]}
 */
export function postgresColumns(table) {
  const columns = table.fields.map((field) => ({ name: columnName(field), pg_type: POSTGRES_TYPES[field.type], not_null: Boolean(field.not_null) }));
  if (table.kind !== 'company') columns.push({ name: PULL_ORDER_COLUMN, pg_type: 'BIGINT', not_null: true });
  return columns;
}

/**
 * The DDL for the cloud mirror's tables, indexes and per-org views. Idempotent; a new
 * MIRROR_SCHEMA_VERSION needs `DROP SCHEMA mirror CASCADE` first (which drops the views too).
 * @returns {string}
 */
export function postgresDdl() {
  const tables = POSTGRES_TABLES.map((table) => {
    const columns = postgresColumns(table);
    const has_guid = columns.some((c) => c.name === 'guid');
    const definition = ['  org VARCHAR(12) NOT NULL', ...columns.map((c) => `  "${c.name}" ${c.pg_type}${c.not_null ? ' NOT NULL' : ''}`)];
    return [
      `CREATE TABLE IF NOT EXISTS ${POSTGRES_SCHEMA}.${table.name} (\n${definition.join(',\n')}\n);`,
      `CREATE INDEX IF NOT EXISTS ${table.name}_org ON ${POSTGRES_SCHEMA}.${table.name} (org);`,
      ...(has_guid ? [`CREATE INDEX IF NOT EXISTS ${table.name}_org_guid ON ${POSTGRES_SCHEMA}.${table.name} (org, guid);`] : []),
      '',
    ].join('\n');
  });
  const views = POSTGRES_TABLES.map((table) => {
    const columns = postgresColumns(table).map((c) => `"${c.name}"`).join(', ');
    return `CREATE OR REPLACE VIEW ${ORG_SCHEMA}.${table.name} AS\n  SELECT ${columns}\n  FROM ${POSTGRES_SCHEMA}.${table.name} WHERE org = current_setting('${ORG_SETTING}', true);`;
  });
  return [
    `-- The cloud mirror at MIRROR_SCHEMA_VERSION ${MIRROR_SCHEMA_VERSION}: a company file's tables, the same columns, plus`,
    '-- `org` on every row and `pull_order` (the file\'s rowid) on every table but company; text in byte order, as SQLite',
    '-- sorts it. A new version needs DROP SCHEMA mirror CASCADE, then this file; every company then reloads',
    "-- from its agent's next upload. The views in mirror_org show one org's rows: what the readers read.",
    '',
    `CREATE SCHEMA IF NOT EXISTS ${POSTGRES_SCHEMA};`,
    '',
    ...tables,
    `CREATE SCHEMA IF NOT EXISTS ${ORG_SCHEMA};`,
    '',
    views.join('\n\n'),
    '',
  ].join('\n');
}
