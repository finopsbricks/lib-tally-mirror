import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { OVERVIEW_TABLES, readCompanyMirror } from '../../src/web/company.js';
import { readCompanyMirror as readCompanyFile } from '../../src/db/sqlite.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';
import { DEMO_COMPANY_GUID, demoMirror } from '../fixtures/demoCompany.js';

const mirrors = testMirrors('company');
beforeAll(async () => {
  await mirrors.write(demoMirror());
});
afterAll(() => mirrors.close());

describe('the overview of a company mirror', () => {
  describe.each(DATABASES)('on %s', (database) => {
    const read = (/** @type {any} */ reader) => mirrors.read(database, DEMO_COMPANY_GUID, reader);

    it('reads the company, its sync, its tie-out and the overview tables, counted', async () => {
      const mirror = await read((db) => readCompanyMirror(db));
      expect(mirror.company.guid).toBe(DEMO_COMPANY_GUID);
      expect(mirror.as_of.synced_at).toBeTruthy();
      expect(mirror.tables.map((t) => t.name)).toEqual(OVERVIEW_TABLES);
      expect(mirror.tables.find((t) => t.name === 'mst_ledger')).toEqual({ name: 'mst_ledger', kind: 'master', rows: demoMirror().rows.mst_ledger.length });
      expect(mirror.tables.find((t) => t.name === 'trn_voucher')).toMatchObject({ kind: 'transaction', rows: demoMirror().rows.trn_voucher.length });
    });

    it('refuses a name that is not a mirror table', async () => {
      await expect(read((db) => readCompanyMirror(db, ['company; DROP TABLE company']))).rejects.toThrow('Not a mirror table');
    });
  });

  it("answers as the company file's reader does for the same tables", async () => {
    const [from_db, from_file] = await Promise.all([mirrors.read('sqlite', DEMO_COMPANY_GUID, (db) => readCompanyMirror(db)), readCompanyFile(mirrors.fileOf(DEMO_COMPANY_GUID))]);
    expect(from_db.company).toEqual(from_file.company);
    expect(from_db.tie_out).toEqual(from_file.tie_out);
    for (const table of from_db.tables) expect(from_file.tables).toContainEqual(table);
  });
});
