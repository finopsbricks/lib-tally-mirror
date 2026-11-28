import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSqlite, readCompanyMirror, replaceMirror, withMirror } from '../../src/db/sqlite.js';
import { MIRROR_SCHEMA_VERSION, MIRROR_TABLES } from '../../src/shape/schema.js';
import { DEMO_COMPANY_GUID, DEMO_COMPANY_NAME, DEMO_SYNCED_AT, DEMO_TIE_OUT, demoMirror } from '../fixtures/demoCompany.js';

describe('a company file', () => {
  let dir;
  let file;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-tally-mirror-sqlite-'));
    file = path.join(dir, `${DEMO_COMPANY_GUID}.db`);
    const sqlite = openSqlite(file);
    replaceMirror(sqlite, demoMirror());
    sqlite.close();
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('reads the company, what it is as of, its tie-out and table sizes', async () => {
    const mirror = await readCompanyMirror(file);
    expect(mirror.company).toEqual({ guid: DEMO_COMPANY_GUID, name: DEMO_COMPANY_NAME, books_from: '2026-04-01', last_voucher_date: '2026-06-10' });
    expect(mirror.as_of).toEqual({ synced_at: DEMO_SYNCED_AT, tie_out: { matched: true, differences: [] } });
    expect(mirror.tie_out).toEqual(DEMO_TIE_OUT);
    expect(mirror.tables.find((t) => t.name === 'trn_voucher')).toEqual({ name: 'trn_voucher', kind: 'transaction', rows: 7 });
  });

  it('lists the defined tables, masters first, in the order the definitions give', async () => {
    const mirror = await readCompanyMirror(file);
    expect(mirror.tables.map((t) => [t.name, t.kind])).toEqual(MIRROR_TABLES.map((t) => [t.name, t.kind]));
  });

  it('gives the readers its rows with rowid as the pull order', async () => {
    const order = await withMirror(file, async (db) => (await db.query(`SELECT guid FROM trn_voucher ORDER BY ${db.pull_order}`)).map((r) => r.guid));
    expect(order).toEqual(demoMirror().rows.trn_voucher.map((v) => v.guid));
  });

  it('returns null with no file, and outdated for a file an older version wrote', async () => {
    expect(await readCompanyMirror(path.join(dir, 'nope.db'))).toBeNull();
    expect(await withMirror(path.join(dir, 'nope.db'), async () => 'read')).toBeNull();
    const sqlite = openSqlite(file);
    sqlite.exec(`PRAGMA user_version = ${MIRROR_SCHEMA_VERSION - 1};`);
    sqlite.close();
    expect(await withMirror(file, async () => 'read')).toBe('outdated');
  });
});
