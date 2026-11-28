import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { formatGroup, formatLedger, formatVoucherType, readCompany, readMasterObject, readMasterObjects, withLedgerEntries } from '../../src/web/model.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DEMO_COMPANY_GUID, demoMirror } from '../fixtures/demoCompany.js';

const mirrors = testMirrors('model');
/** One export sale in dollars: $100 at ₹83. */
const FOREX_MIRROR = {
  tables: MIRROR_TABLES,
  rows: {
    trn_voucher: [{ guid: 'fx-1', date: '2026-05-01', voucher_type: 'Sales', voucher_number: '1', is_accounting_voucher: 1 }],
    trn_accounting: [
      { guid: 'fx-1', line: 1, ledger: 'Acme Inc', amount: -8300, amount_forex: -100, currency: '$' },
      { guid: 'fx-1', line: 2, ledger: 'Export Sales', amount: 8300, amount_forex: 100, currency: '$' },
    ],
  },
  info: { guid: 'cmp-forex', name: 'Forex Co', books_from: '2026-04-01', last_voucher_date: '2026-05-01', alter_id_master: 1, alter_id_transaction: 1 },
  sync: { run_id: 1, synced_at: '2026-05-02T00:00:00Z', tie_out: null },
};
beforeAll(async () => {
  await mirrors.write(demoMirror());
  await mirrors.write(FOREX_MIRROR);
});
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

    it("makes a ledger's credit period null when Tally has none (its $$Number gives 0)", () => {
      expect(formatLedger({ guid: 'l1', name: 'Cash', bill_credit_period: 0 }, []).bill_credit_period).toBeNull();
      expect(formatLedger({ guid: 'l2', name: 'Acme', bill_credit_period: 30 }, []).bill_credit_period).toBe(30);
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

    it('gives a rupee entry no forex value, and a foreign-currency entry its own', async () => {
      const [voucher] = await read(async (db) => withLedgerEntries(db, [await db.get('SELECT * FROM trn_voucher WHERE guid = ?', ['demo-v-payment-1'])]));
      expect(voucher.ledger_entries.map((e) => [e.amount_paise, e.amount_forex_paise, e.currency])).toEqual([
        [-7000000, null, '₹'],
        [7000000, null, '₹'],
      ]);
      const forex = await mirrors.read(database, 'cmp-forex', async (db) => withLedgerEntries(db, await db.query('SELECT * FROM trn_voucher')));
      expect(forex[0].ledger_entries.map((e) => [e.ledger, e.amount_paise, e.amount_forex_paise, e.currency])).toEqual([
        ['Acme Inc', -830000, -10000, '$'],
        ['Export Sales', 830000, 10000, '$'],
      ]);
    });

    it('gives the company, and what it is as of', async () => {
      expect(await read(readCompany)).toEqual({
        company: { guid: DEMO_COMPANY_GUID, name: 'Demo Traders Pvt Ltd', books_from: '2026-04-01', last_voucher_date: '2026-06-10' },
        as_of: { synced_at: '2026-07-01T06:30:00.000Z', tie_out: { matched: true, differences: [] } },
      });
    });
  });
});
