import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readLedger, readLedgers } from '../../src/web/ledger.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const guid = 'cmp-ledger';

const groups = [
  { guid: 'g-cl', name: 'Current Liabilities', parent: '', reserved_name: 'Current Liabilities', sort_position: 30, is_revenue: 0, is_deemed_positive: 0 },
  // Renamed, as Insightly's are: the section still comes from the reserved name.
  { guid: 'g-sc', name: 'Sundry Creditors#', parent: 'Current Liabilities', reserved_name: 'Sundry Creditors', sort_position: 0 },
  { guid: 'g-msme', name: 'Payable-MSME', parent: 'Sundry Creditors#', reserved_name: '', sort_position: 0 },
  { guid: 'g-ca', name: 'Current Assets', parent: '', reserved_name: 'Current Assets', sort_position: 60, is_revenue: 0, is_deemed_positive: 1 },
  { guid: 'g-bank', name: 'Bank Accounts', parent: 'Current Assets', reserved_name: 'Bank Accounts', sort_position: 0 },
  { guid: 'g-ie', name: 'Indirect Expenses', parent: '', reserved_name: 'Indirect Expenses', sort_position: 280, is_revenue: 1, is_deemed_positive: 1 },
];

// Rupees, Tally's sign (negative is a debit). Vendor: opens 1,000 Cr (bill B1 800, 200 on account);
// bill B2 for 500 Cr; pays 800 Dr against B1. Closing 700 Cr.
const ledgers = [
  { guid: 'l-vendor', name: 'Acme Supplies', parent: 'Payable-MSME', gstin: '27AAACA0000A1Z5', opening_balance: 1000, closing_balance: 700 },
  { guid: 'l-bank', name: 'HDFC Bank', parent: 'Bank Accounts', bank_account_number: '5010', opening_balance: -5000, closing_balance: -4200 },
  { guid: 'l-rent', name: 'Rent', parent: 'Indirect Expenses', is_revenue: 1, opening_balance: 0, closing_balance: -500 },
];

const voucher_types = [
  { guid: 'vt-j', name: 'Journal', parent: 'Journal' },
  { guid: 'vt-p', name: 'Payment', parent: 'Payment' },
  { guid: 'vt-m', name: 'Memorandum', parent: 'Memorandum' },
];

const vouchers = [
  { guid: 'v1', date: '2025-04-02', voucher_type: 'Journal', voucher_number: '1', narration: 'April rent' },
  { guid: 'v2', date: '2025-04-05', voucher_type: 'Payment', voucher_number: '7', narration: 'Pay B1' },
  { guid: 'v3', date: '2025-04-06', voucher_type: 'Memorandum', voucher_number: '1', narration: 'Not in the books' },
  // A stock voucher with ledger lines: not an accounting voucher, so not in the books (one in Citara).
  { guid: 'v4', date: '2025-04-07', voucher_type: 'Receipt Note', voucher_number: '1', narration: 'Goods in', is_accounting_voucher: 0 },
];

const lines = [
  { guid: 'v1', line: 1, ledger: 'Rent', amount: -500 },
  { guid: 'v1', line: 2, ledger: 'Acme Supplies', amount: 500 },
  { guid: 'v2', line: 1, ledger: 'Acme Supplies', amount: -800 },
  { guid: 'v2', line: 2, ledger: 'HDFC Bank', amount: 800 },
  { guid: 'v3', line: 1, ledger: 'Acme Supplies', amount: -999 },
  { guid: 'v3', line: 2, ledger: 'Rent', amount: 999 },
  { guid: 'v4', line: 1, ledger: 'Acme Supplies', amount: 300 },
  { guid: 'v4', line: 2, ledger: 'Rent', amount: -300 },
].map((l) => ({ ...l, amount_forex: 0, currency: '₹' }));

const mirrors = testMirrors('ledger');
afterAll(() => mirrors.close());

describe.each(DATABASES)('ledgers, on %s', (database) => {
  /** Runs a reader on the test company's mirror. */
  const read = (reader, ...args) => mirrors.read(database, guid, (db) => reader(db, ...args));

  beforeAll(async () => {
    await mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_group: groups,
        mst_ledger: ledgers,
        mst_vouchertype: voucher_types,
        mst_cost_centre: [{ guid: 'cc-hq', name: 'HQ', parent: '', category: 'Primary Cost Category' }],
        mst_opening_bill_allocation: [{ ledger: 'Acme Supplies', name: 'B1', bill_date: '2025-03-15', opening_balance: 800, due_date: '2025-04-14' }],
        trn_voucher: vouchers.map((v) => ({ is_accounting_voucher: 1, ...v })),
        trn_accounting: lines,
        trn_bill: [
          { guid: 'v1', line: 2, ledger: 'Acme Supplies', name: 'B2', bill_type: 'New Ref', amount: 500 },
          { guid: 'v2', line: 1, ledger: 'Acme Supplies', name: 'B1', bill_type: 'Agst Ref', amount: -800 },
          { guid: 'v3', line: 1, ledger: 'Acme Supplies', name: 'B2', bill_type: 'Agst Ref', amount: -999 },
        ],
        trn_bank: [{ guid: 'v2', line: 2, ledger: 'HDFC Bank', transaction_type: 'Cheque/DD', instrument_number: '000123', instrument_date: '2025-04-05', amount: 800 }],
        trn_cost_centre: [{ guid: 'v1', line: 1, ledger: 'Rent', cost_centre: 'HQ', amount: -500 }],
      },
      info: { guid, name: 'Ledger Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    });
  });

  describe('one ledger', () => {
    it('gives its group path, type, and the details its built-in group calls for', async () => {
      const vendor = await read(readLedger, 'l-vendor');
      expect(vendor.path.map((g) => g.name)).toEqual(['Current Liabilities', 'Sundry Creditors#', 'Payable-MSME']);
      expect(vendor.path[2]).toEqual({ guid: 'g-msme', name: 'Payable-MSME' });
      expect(vendor.type).toBe('liability');
      expect(vendor.sections).toEqual(['party']);
      expect(vendor.ledger.gstin).toBe('27AAACA0000A1Z5');
      expect((await read(readLedger, 'l-bank')).sections).toEqual(['bank']);
      expect((await read(readLedger, 'l-rent')).sections).toEqual([]);
    });

    it('lists entries newest first, with the other ledgers and a running balance that ends at the closing, counting only what posts', async () => {
      const vendor = await read(readLedger, 'l-vendor');
      expect(vendor.entries.map((e) => [e.date, e.voucher_type, e.amount_paise, e.posts, e.running_paise])).toEqual([
        ['2025-04-07', 'Receipt Note', 30000, false, 70000],
        ['2025-04-06', 'Memorandum', -99900, false, 70000],
        ['2025-04-05', 'Payment', -80000, true, 70000],
        ['2025-04-02', 'Journal', 50000, true, 150000],
      ]);
      expect(vendor.entries[2].particulars).toEqual([{ guid: 'l-bank', name: 'HDFC Bank' }]);
      expect(vendor.totals).toEqual({ opening_paise: 100000, debit_paise: -80000, credit_paise: 50000, closing_paise: 70000, lines: 4 });
    });

    it("carries a bank line's instrument", async () => {
      expect((await read(readLedger, 'l-bank')).entries[0].bank).toEqual({ transaction_type: 'Cheque/DD', instrument_number: '000123', instrument_date: '2025-04-05', bankers_date: null });
    });

    it('shows bills as Tally does: what each owes, and what is on account, leaving out vouchers that do not post', async () => {
      expect((await read(readLedger, 'l-vendor')).bills).toEqual({
        bills: [
          { name: 'B1', date: '2025-03-15', due_date: '2025-04-14', opening_paise: 80000, movement_paise: -80000, pending_paise: 0 },
          { name: 'B2', date: '2025-04-02', due_date: null, opening_paise: 0, movement_paise: 50000, pending_paise: 50000 },
        ],
        on_account_paise: 20000,
      });
      expect((await read(readLedger, 'l-rent')).bills).toBeNull();
    });

    it('totals cost centres on posting vouchers', async () => {
      expect((await read(readLedger, 'l-rent')).cost_centres).toEqual([{ cost_centre: { guid: 'cc-hq', name: 'HQ' }, amount_paise: -50000, lines: 1 }]);
    });

    it('returns null for a ledger or company that is not there', async () => {
      expect(await read(readLedger, 'nope')).toBeNull();
      expect(await mirrors.read(database, 'nope', (db) => readLedger(db, 'l-vendor'))).toBeNull();
    });
  });

  describe('the list', () => {
    const names = (list) => list.rows.map((r) => r.name);

    it('lists every ledger by name, with its group and type', async () => {
      const list = await read(readLedgers);
      expect(names(list)).toEqual(['Acme Supplies', 'HDFC Bank', 'Rent']);
      expect(list.rows[0]).toEqual({ guid: 'l-vendor', name: 'Acme Supplies', group: { guid: 'g-msme', name: 'Payable-MSME' }, type: 'liability', closing_paise: 70000, lines: 4, gstin: '27AAACA0000A1Z5' });
      expect(list.groups.map((g) => g.name)).toContain('Sundry Creditors#');
      expect(list.rows.find((r) => r.name === 'Rent')?.gstin).toBeNull();
    });

    it('filters by a group, taking in every group under it', async () => {
      expect(names(await read(readLedgers, { group: 'g-cl' }))).toEqual(['Acme Supplies']);
      expect(names(await read(readLedgers, { group: 'g-sc' }))).toEqual(['Acme Supplies']);
      expect(names(await read(readLedgers, { group: 'g-bank' }))).toEqual(['HDFC Bank']);
    });

    it('filters by type and by name, alias or GSTIN', async () => {
      expect(names(await read(readLedgers, { type: 'expense' }))).toEqual(['Rent']);
      expect(names(await read(readLedgers, { q: '27aaaca' }))).toEqual(['Acme Supplies']);
      expect((await read(readLedgers, { q: 'zzz' })).total).toBe(0);
    });

    it('sorts by a column either way', async () => {
      expect(names(await read(readLedgers, { sort: 'closing', dir: 'asc' }))).toEqual(['HDFC Bank', 'Rent', 'Acme Supplies']);
      expect(names(await read(readLedgers, { sort: 'lines', dir: 'desc' }))).toEqual(['Acme Supplies', 'Rent', 'HDFC Bank']);
    });
  });
});
