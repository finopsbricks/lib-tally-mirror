import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readGroup, readGroups } from '../../src/web/group.js';
import { readVouchers, readVoucherType, readVoucherTypes } from '../../src/web/vouchers.js';
import { readCostCategories, readCostCategory, readCostCentre, readCostCentres } from '../../src/web/costCentres.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const guid = 'cmp-objects';

const groups = [
  { guid: 'g-ca', name: 'Current Assets', parent: '', reserved_name: 'Current Assets', sort_position: 60, is_deemed_positive: 1 },
  { guid: 'g-bank', name: 'Bank Accounts', parent: 'Current Assets', reserved_name: 'Bank Accounts' },
  { guid: 'g-sa', name: 'Sales Accounts', parent: '', reserved_name: 'Sales Accounts', sort_position: 230, is_revenue: 1 },
  { guid: 'g-exp', name: 'Indirect Expenses', parent: '', reserved_name: 'Indirect Expenses', sort_position: 280, is_revenue: 1, is_deemed_positive: 1 },
];
const ledgers = [
  { guid: 'l-bank', name: 'HDFC Bank', parent: 'Bank Accounts', opening_balance: 0, closing_balance: -700 },
  { guid: 'l-sales', name: 'Sales', parent: 'Sales Accounts', is_revenue: 1, opening_balance: 0, closing_balance: 1000 },
  { guid: 'l-rent', name: 'Rent', parent: 'Indirect Expenses', is_revenue: 1, opening_balance: 0, closing_balance: 300 },
  { guid: 'l-acme', name: 'Acme', parent: 'Current Assets', opening_balance: 0, closing_balance: 0 },
];
const voucher_types = [
  { guid: 'vt-s', name: 'Sales', parent: 'Sales', numbering_method: 'Automatic' },
  { guid: 'vt-se', name: 'Sales - Export', parent: 'Sales', numbering_method: 'Manual' },
  { guid: 'vt-p', name: 'Payment', parent: 'Payment' },
  { guid: 'vt-m', name: 'Memorandum', parent: 'Memorandum' },
];
const vouchers = [
  { guid: 'v1', date: '2025-04-01', voucher_type: 'Sales', voucher_number: '1', party_ledger: 'Acme', narration: 'First sale' },
  { guid: 'v2', date: '2025-04-03', voucher_type: 'Sales - Export', voucher_number: 'E1', party_ledger: 'Acme', narration: 'Export' },
  { guid: 'v3', date: '2025-04-03', voucher_type: 'Payment', voucher_number: '2', party_ledger: '', narration: 'Rent' },
  { guid: 'v4', date: '2025-04-04', voucher_type: 'Memorandum', voucher_number: '1', party_ledger: '', narration: '' },
].map((v) => ({ ...v, is_accounting_voucher: 1 }));
const lines = [
  { guid: 'v1', line: 1, ledger: 'HDFC Bank', amount: -400 },
  { guid: 'v1', line: 2, ledger: 'Sales', amount: 400 },
  { guid: 'v2', line: 1, ledger: 'HDFC Bank', amount: -600 },
  { guid: 'v2', line: 2, ledger: 'Sales', amount: 600 },
  { guid: 'v3', line: 1, ledger: 'Rent', amount: -300 },
  { guid: 'v3', line: 2, ledger: 'HDFC Bank', amount: 300 },
  { guid: 'v4', line: 1, ledger: 'Rent', amount: -50 },
  { guid: 'v4', line: 2, ledger: 'HDFC Bank', amount: 50 },
].map((l) => ({ ...l, amount_forex: 0, currency: '₹' }));

const mirrors = testMirrors('objects');
afterAll(() => mirrors.close());

describe.each(DATABASES)('groups, vouchers and cost centres, on %s', (database) => {
  /** Runs a reader on the test company's mirror. */
  const read = (reader, ...args) => mirrors.read(database, guid, (db) => reader(db, ...args));

  beforeAll(async () => {
    await mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_group: groups,
        mst_ledger: ledgers,
        mst_vouchertype: voucher_types,
        mst_cost_category: [{ guid: 'cat-1', name: 'Locations', allocate_revenue: 1, allocate_non_revenue: 0 }],
        mst_cost_centre: [
          { guid: 'cc-in', name: 'India', parent: '', category: 'Locations' },
          { guid: 'cc-mum', name: 'Mumbai', parent: 'India', category: 'Locations' },
        ],
        trn_voucher: vouchers,
        trn_accounting: lines,
        trn_cost_centre: [
          { guid: 'v1', line: 2, ledger: 'Sales', cost_centre: 'Mumbai', amount: 400 },
          { guid: 'v3', line: 1, ledger: 'Rent', cost_centre: 'Mumbai', amount: -300 },
          { guid: 'v4', line: 1, ledger: 'Rent', cost_centre: 'Mumbai', amount: -50 },
        ],
      },
      info: { guid, name: 'Objects Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    });
  });

  describe('groups', () => {
    it('reads a group with its path and what is under it, rolled up', async () => {
      const bank = await read(readGroup, 'g-bank');
      expect(bank.path).toEqual([{ guid: 'g-ca', name: 'Current Assets' }]);
      expect(bank.node).toMatchObject({ name: 'Bank Accounts', type: 'asset', closing_paise: -70000, ledger_count: 1 });
      expect((await read(readGroup, 'g-ca')).node.children.map((n) => n.name)).toEqual(['Bank Accounts', 'Acme']);
      expect(await read(readGroup, 'nope')).toBeNull();
    });

    it('lists groups with their parent, filtered by type and by a group above them', async () => {
      const names = async (o) => (await read(readGroups, o)).rows.map((r) => r.name);
      expect(await names()).toEqual(['Bank Accounts', 'Current Assets', 'Indirect Expenses', 'Sales Accounts']);
      expect((await read(readGroups)).rows[0].parent).toEqual({ guid: 'g-ca', name: 'Current Assets' });
      expect(await names({ type: 'asset' })).toEqual(['Bank Accounts', 'Current Assets']);
      expect(await names({ group: 'g-ca' })).toEqual(['Bank Accounts']);
      expect((await names({ sort: 'closing', dir: 'desc' }))[0]).toBe('Sales Accounts');
    });
  });

  describe('vouchers', () => {
    const numbers = async (o) => (await read(readVouchers, o)).rows.map((r) => r.voucher_number);

    it("lists the day book newest first, in Tally's order within a day, with each voucher's total", async () => {
      const list = await read(readVouchers);
      expect(list.rows.map((r) => r.voucher_number)).toEqual(['1', '2', 'E1', '1']);
      expect(list.rows[0]).toMatchObject({ guid: 'v4', narration: null, party: null });
      expect(list.rows[2]).toEqual({
        guid: 'v2',
        date: '2025-04-03',
        voucher_type: { guid: 'vt-se', name: 'Sales - Export' },
        voucher_number: 'E1',
        party: { guid: 'l-acme', name: 'Acme' },
        narration: 'Export',
        amount_paise: 60000,
        posts: true,
      });
      expect(list.rows[0].posts).toBe(false);
    });

    it('filters by a voucher type, taking in the types built on it', async () => {
      expect(await numbers({ type: 'vt-s' })).toEqual(['E1', '1']);
      expect(await numbers({ type: 'vt-se' })).toEqual(['E1']);
    });

    it('filters by party, dates and text, and sorts', async () => {
      expect(await numbers({ party: 'l-acme' })).toEqual(['E1', '1']);
      expect(await numbers({ from: '2025-04-02', to: '2025-04-03' })).toEqual(['2', 'E1']);
      expect(await numbers({ q: 'export' })).toEqual(['E1']);
      expect(await numbers({ sort: 'amount', dir: 'desc' })).toEqual(['E1', '1', '2', '1']);
    });

    it('lists voucher types with what each is built on and whether it posts', async () => {
      const types = (await read(readVoucherTypes)).rows;
      expect(types.find((t) => t.name === 'Payment')?.numbering_method).toBeNull();
      expect(types.find((t) => t.name === 'Sales - Export')).toEqual({ guid: 'vt-se', name: 'Sales - Export', built_on: { guid: 'vt-s', name: 'Sales' }, base: 'Sales', posts: true, numbering_method: 'Manual', vouchers: 1 });
      expect(types.find((t) => t.name === 'Memorandum')).toMatchObject({ built_on: null, base: 'Memorandum', posts: false });
      const sales = await read(readVoucherType, 'vt-s');
      expect(sales.chain).toEqual([]);
      expect(sales.built_on_it).toEqual([{ guid: 'vt-se', name: 'Sales - Export' }]);
      expect((await read(readVoucherType, 'vt-se')).chain).toEqual([{ guid: 'vt-s', name: 'Sales' }]);
    });
  });

  describe('cost centres', () => {
    it('lists cost centres with their category, parent and totals on posting vouchers', async () => {
      const list = await read(readCostCentres);
      expect(list.rows.find((c) => c.name === 'Mumbai')).toEqual({ guid: 'cc-mum', name: 'Mumbai', parent: { guid: 'cc-in', name: 'India' }, category: { guid: 'cat-1', name: 'Locations' }, allocations: 2, amount_paise: 10000 });
      expect((await read(readCostCentres, { category: 'cat-1' })).total).toBe(2);
      expect(list.categories).toEqual([{ guid: 'cat-1', name: 'Locations' }]);
    });

    it('reads a cost centre with its path, totals by ledger and allocations on their lines', async () => {
      const mumbai = await read(readCostCentre, 'cc-mum');
      expect(mumbai.path).toEqual([{ guid: 'cc-in', name: 'India' }]);
      expect(mumbai.by_ledger).toEqual([
        { ledger: { guid: 'l-sales', name: 'Sales' }, type: 'income', amount_paise: 40000, allocations: 1 },
        { ledger: { guid: 'l-rent', name: 'Rent' }, type: 'expense', amount_paise: -30000, allocations: 1 },
      ]);
      expect(mumbai.allocations.map((a) => [a.date, a.voucher_type.name, a.line, a.ledger.name, a.amount_paise, a.posts])).toEqual([
        ['2025-04-04', 'Memorandum', 1, 'Rent', -5000, false],
        ['2025-04-03', 'Payment', 1, 'Rent', -30000, true],
        ['2025-04-01', 'Sales', 2, 'Sales', 40000, true],
      ]);
      expect((await read(readCostCentre, 'cc-in')).children).toEqual([{ guid: 'cc-mum', name: 'Mumbai' }]);
    });

    it('lists cost categories and reads one with its centres', async () => {
      expect((await read(readCostCategories)).rows).toEqual([{ guid: 'cat-1', name: 'Locations', allocate_revenue: true, allocate_non_revenue: false, centres: 2, allocations: 2 }]);
      expect((await read(readCostCategory, 'cat-1')).centres.map((c) => c.name)).toEqual(['India', 'Mumbai']);
    });
  });
});
