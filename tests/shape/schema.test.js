import { describe, it, expect } from '@jest/globals';
import { columnName, columnValue, COMPANY_TABLE_SQL, createTableSql, MIRROR_TABLES } from '../../src/shape/schema.js';
import { loadDefinitions } from '../../src/shape/definitions.js';
import { postgresColumns, postgresDdl } from '../../src/shape/postgres.js';

describe('schema', () => {
  const table = {
    name: 'trn_accounting',
    collection: 'Voucher.AllLedgerEntries',
    fields: [
      { name: 'guid', field: 'Guid', type: 'text' },
      { name: 'amount', field: 'Amount', type: 'amount' },
      { name: 'is_party', field: 'IsParty', type: 'logical' },
    ],
  };

  it('names amount columns in paise', () => {
    expect(createTableSql(table)).toBe('CREATE TABLE "trn_accounting" ("guid" TEXT, "amount_paise" INTEGER, "is_party" INTEGER);');
    expect(columnName(table.fields[1])).toBe('amount_paise');
  });

  it('stores amounts as integer paise and logicals as 0/1', () => {
    expect(columnValue(table.fields[1], -1234.56)).toBe(-123456);
    expect(columnValue(table.fields[1], 0.1 + 0.2)).toBe(30);
    expect(columnValue(table.fields[2], true)).toBe(1);
    expect(columnValue(table.fields[0], null)).toBeNull();
  });

  it("keeps the company table's columns as a company file has always had them", () => {
    expect(COMPANY_TABLE_SQL).toBe(
      'CREATE TABLE "company" ("guid" TEXT NOT NULL, "name" TEXT NOT NULL, "books_from" TEXT, "last_voucher_date" TEXT, "alter_id_master" INTEGER, "alter_id_transaction" INTEGER, "synced_at" TEXT NOT NULL, "run_id" INTEGER, "tie_out_json" TEXT);',
    );
  });

  it('has the tables the definitions give, masters first, with their columns and types', () => {
    const definitions = loadDefinitions();
    const shape = (/** @type {any[]} */ tables) => tables.map((t) => [t.name, t.fields.map((f) => [f.name, f.type])]);
    expect(shape(MIRROR_TABLES)).toEqual(shape([...definitions.master, ...definitions.transaction]));
    expect(MIRROR_TABLES.map((t) => t.kind)).toEqual([...definitions.master.map(() => 'master'), ...definitions.transaction.map(() => 'transaction')]);
  });
});

describe('the Postgres tables', () => {
  const voucher = MIRROR_TABLES.find((t) => t.name === 'trn_voucher');

  it("has a company file's columns, typed, with text in byte order and the pull's order", () => {
    expect(postgresColumns(voucher).slice(0, 3)).toEqual([
      { name: 'guid', pg_type: 'TEXT COLLATE "C"', not_null: false },
      { name: 'alter_id', pg_type: 'INTEGER', not_null: false },
      { name: 'date', pg_type: 'DATE', not_null: false },
    ]);
    expect(postgresColumns(voucher).at(-1)).toEqual({ name: 'pull_order', pg_type: 'BIGINT', not_null: true });
    expect(postgresColumns(MIRROR_TABLES.find((t) => t.name === 'trn_accounting')).find((c) => c.name === 'amount_paise').pg_type).toBe('BIGINT');
  });

  it('puts org on every table, indexes it, and gives each table a view of one org', () => {
    const ddl = postgresDdl();
    expect(ddl).toContain('CREATE TABLE IF NOT EXISTS mirror.trn_voucher (\n  org VARCHAR(12) NOT NULL,\n  "guid" TEXT COLLATE "C",');
    expect(ddl).toContain('CREATE INDEX IF NOT EXISTS trn_voucher_org_guid ON mirror.trn_voucher (org, guid);');
    expect(ddl).toContain("FROM mirror.company WHERE org = current_setting('mirror.org', true);");
    expect(ddl.match(/CREATE OR REPLACE VIEW/g)).toHaveLength(MIRROR_TABLES.length + 1);
  });
});
