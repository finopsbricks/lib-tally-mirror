import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { positionalSql, withOrgMirror } from '../../src/db/postgres.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

/** A company with a few ledgers, named to show the sort order. */
const company = (/** @type {string} */ guid, /** @type {string} */ name, /** @type {string[]} */ ledger_names) => ({
  tables: MIRROR_TABLES,
  rows: {
    mst_ledger: ledger_names.map((n, i) => ({ guid: `${guid}-l${i}`, name: n, parent: '', is_revenue: i % 2, opening_balance: 12345678.9 })),
    trn_voucher: [{ guid: `${guid}-v1`, date: '2025-04-01', voucher_type: 'Journal', voucher_number: '1', is_accounting_voucher: 1 }],
  },
  info: { guid, name, books_from: '2025-04-01', last_voucher_date: null, alter_id_master: 1, alter_id_transaction: 1 },
  sync: { run_id: 1, synced_at: '2025-05-01T10:20:30.456Z', tie_out: { matched: true, differences: [] } },
});

const mirrors = testMirrors('postgres');
// The same company GUID in two orgs, as when one client's file reached two orgs.
const NAMES = ['bank', 'Bank', 'BANK 2', '_suspense', 'Zeta', 'Ärzte', 'a', '10 Rent', '9 Rent'];
beforeAll(async () => {
  await mirrors.write(company('cmp-a', 'Company A', NAMES));
});
afterAll(() => mirrors.close());

describe('positionalSql', () => {
  it("numbers each ? outside quotes, in order", () => {
    expect(positionalSql('SELECT * FROM t WHERE a = ? AND b IN (?, ?) LIMIT ?')).toBe('SELECT * FROM t WHERE a = $1 AND b IN ($2, $3) LIMIT $4');
    expect(positionalSql(`SELECT '?', "a?b" FROM t WHERE c = ? AND d = 'it''s ?'`)).toBe(`SELECT '?', "a?b" FROM t WHERE c = $1 AND d = 'it''s ?'`);
  });
});

describe('an org mirror', () => {
  it("sees only its org's rows", async () => {
    const other = 'tother00001';
    const client = await mirrors.pool.connect();
    try {
      await client.query(`INSERT INTO mirror.company (org, guid, name, synced_at) VALUES ($1, 'cmp-a', 'Company A elsewhere', now())`, [other]);
      await client.query(`INSERT INTO mirror.mst_ledger (org, guid, name, pull_order) VALUES ($1, 'x', 'Only elsewhere', 1)`, [other]);
    } finally {
      client.release();
    }
    const names = (org) => withOrgMirror(mirrors.pool, org, async (db) => [(await db.get('SELECT name FROM company')).name, (await db.query('SELECT name FROM mst_ledger')).length]);
    expect(await names(mirrors.orgOf('cmp-a'))).toEqual(['Company A', NAMES.length]);
    expect(await names(other)).toEqual(['Company A elsewhere', 1]);
    expect(await withOrgMirror(mirrors.pool, 'tnone000001', async () => 'read')).toBeNull();
  });

  it('reads only', async () => {
    await expect(withOrgMirror(mirrors.pool, mirrors.orgOf('cmp-a'), (db) => db.query("DELETE FROM mst_ledger WHERE name = 'a'"))).rejects.toThrow(/read-only/);
  });
});

describe.each(DATABASES)('values and order, on %s', (database) => {
  const read = (fn) => mirrors.read(database, 'cmp-a', fn);

  it('gives values as a company file has them', async () => {
    const company_row = await read((db) => db.get('SELECT books_from, last_voucher_date, synced_at, tie_out_json, alter_id_master FROM company'));
    expect(company_row).toEqual({ books_from: '2025-04-01', last_voucher_date: null, synced_at: '2025-05-01T10:20:30.456Z', tie_out_json: '{"matched":true,"differences":[]}', alter_id_master: 1 });
    const ledger = await read((db) => db.get('SELECT is_revenue, opening_balance_paise FROM mst_ledger WHERE name = ?', ['Bank']));
    expect(ledger).toEqual({ is_revenue: 1, opening_balance_paise: 1234567890 });
    const sums = await read((db) => db.get('SELECT count(*) AS n, sum(opening_balance_paise) AS total FROM mst_ledger'));
    expect(sums).toEqual({ n: NAMES.length, total: NAMES.length * 1234567890 });
    expect(await read((db) => db.get('SELECT date FROM trn_voucher WHERE date >= ?', ['2025-04-01']))).toEqual({ date: '2025-04-01' });
  });

  it('sorts names in byte order, as SQLite does', async () => {
    const names = await read(async (db) => (await db.query('SELECT name FROM mst_ledger ORDER BY name')).map((r) => r.name));
    expect(names).toEqual(['10 Rent', '9 Rent', 'BANK 2', 'Bank', 'Zeta', '_suspense', 'a', 'bank', 'Ärzte']);
  });

  it('runs reads started together', async () => {
    const [a, b] = await read((db) => Promise.all([db.get('SELECT count(*) AS n FROM mst_ledger'), db.get('SELECT name FROM company')]));
    expect([a.n, b.name]).toEqual([NAMES.length, 'Company A']);
  });
});
