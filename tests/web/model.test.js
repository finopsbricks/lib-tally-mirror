import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { formatGroup, formatVoucherType, readCompany, readMasterObject, readMasterObjects, withLedgerEntries } from '../../src/web/model.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';
import { DEMO_COMPANY_GUID, demoMirror } from '../fixtures/demoCompany.js';

const mirrors = testMirrors('model');
beforeAll(() => mirrors.write(demoMirror()));
afterAll(() => mirrors.close());

describe('the data model', () => {
  describe('values', () => {
    it("makes Tally's empty values null, its flags booleans and its numbers numbers", () => {
      const row = { guid: 'g1', name: 'Sales Accounts', parent: '', primary_group: 'Sales Accounts', is_revenue: 1, is_deemed_positive: 0, is_reserved: null, reserved_name: '', affects_gross_profit: 1, sort_position: 40, extra: 'not listed' };
      expect(formatGroup(row)).toEqual({
        guid: 'g1',
        name: 'Sales Accounts',
        parent: null,
        primary_group: 'Sales Accounts',
        is_revenue: true,
        is_deemed_positive: false,
        is_reserved: null,
        reserved_name: null,
        affects_gross_profit: true,
        sort_position: 40,
      });
    });

    it('reads booleans the way another database gives them too', () => {
      expect(formatVoucherType({ guid: 'vt', name: 'Payment', parent: 'Payment', is_deemed_positive: true, affects_stock: false })).toMatchObject({ is_deemed_positive: true, affects_stock: false, numbering_method: null });
    });
  });

  describe.each(DATABASES)('over a mirror, on %s', (database) => {
    const read = (reader) => mirrors.read(database, DEMO_COMPANY_GUID, reader);

    it("nests each allocation in the entry whose line it sits on, in Tally's order", async () => {
      const [voucher] = await read(async (db) => withLedgerEntries(db, [await db.get('SELECT * FROM trn_voucher WHERE guid = ?', ['demo-v-receipt-1'])]));
      expect(voucher.ledger_entries.map((e) => [e.ledger, e.bill_allocations.length, e.bank_allocations.length, e.cost_centre_allocations.length])).toEqual([
        ['HDFC Current A/c', 0, 1, 0],
        ['Bharat Retail', 1, 0, 0],
      ]);
      expect(voucher.ledger_entries[0].bank_allocations[0]).toMatchObject({ transfer_mode: 'RTGS', instrument_number: null, amount_paise: -11800000 });
    });

    it('nests vouchers given together each with only its own entries', async () => {
      const vouchers = await read(async (db) => withLedgerEntries(db, await db.query('SELECT * FROM trn_voucher ORDER BY date')));
      expect(vouchers.map((v) => v.ledger_entries.length)).toEqual([3, 2, 2, 2, 2, 2, 2]);
      expect(vouchers.every((v) => v.ledger_entries.reduce((sum, e) => sum + e.amount_paise, 0) === 0)).toBe(true);
    });

    it('gives a page of a master kind by name, and one by GUID with what is inside it', async () => {
      const page = await read((db) => readMasterObjects(db, 'cost_centres', { page: 2, limit: 2 }));
      expect(page).toEqual({ objects: [{ guid: 'demo-c-mumbai', name: 'Mumbai', parent: null, category: 'Primary Cost Category' }], total: 3 });
      const acme = await read((db) => readMasterObject(db, 'ledgers', 'demo-l-acme-logistics'));
      expect(acme.opening_bills).toEqual([{ name: 'OB-1', bill_date: '2026-03-20', due_date: '2026-04-19', opening_balance_paise: 2000000, is_advance: false }]);
      expect((await read((db) => readMasterObject(db, 'ledgers', 'demo-l-sales'))).opening_bills).toEqual([]);
      expect(await read((db) => readMasterObject(db, 'groups', 'nope'))).toBeNull();
    });

    it('gives the company, and what it is as of', async () => {
      expect(await read(readCompany)).toEqual({
        company: { guid: DEMO_COMPANY_GUID, name: 'Demo Traders Pvt Ltd', books_from: '2026-04-01', last_voucher_date: '2026-06-10' },
        as_of: { synced_at: '2026-07-01T06:30:00.000Z', tie_out: { matched: true, differences: [] } },
      });
    });
  });
});
