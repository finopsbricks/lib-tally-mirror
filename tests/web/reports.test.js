import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { financialYearStart, readBalanceSheet, readCashFlow, readProfitAndLoss, readTrialBalance } from '../../src/web/reports.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const guid = 'cmp-reports';

/** A primary group with Tally's flags for its kind. */
const primary = (name, sort_position, flags) => ({ guid: `g:${name}`, name, parent: '', reserved_name: name, sort_position, is_revenue: 0, is_deemed_positive: 0, affects_gross_profit: 0, ...flags });
const group = (name, parent, reserved_name = '') => ({ guid: `g:${name}`, name, parent, reserved_name, sort_position: 0 });
// Tally's sign: negative is a debit. Amounts are in rupees, as a pull carries them.
const ledger = (name, parent, opening_balance, closing_balance, flags = {}) => ({ guid: `l:${name}`, name, parent, opening_balance, closing_balance, is_revenue: 0, ...flags });

const groups = [
  primary('Capital Account', 10, {}),
  primary('Current Liabilities', 30, {}),
  group('Sundry Creditors', 'Current Liabilities', 'Sundry Creditors'),
  group('Duties & Taxes', 'Current Liabilities', 'Duties & Taxes'),
  primary('Current Assets', 60, { is_deemed_positive: 1 }),
  group('Bank Accounts', 'Current Assets', 'Bank Accounts'),
  group('Cash-in-Hand', 'Current Assets', 'Cash-in-Hand'),
  primary('Sales Accounts', 200, { is_revenue: 1, affects_gross_profit: 1 }),
  primary('Purchase Accounts', 210, { is_revenue: 1, is_deemed_positive: 1, affects_gross_profit: 1 }),
  primary('Indirect Expenses', 280, { is_revenue: 1, is_deemed_positive: 1 }),
];

// The books start on 1 March 2025, a month before the financial year 2025-26: a sale of 300 in
// March is last year's profit, carried in Profit & Loss A/c from 1 April.
const ledgers = [
  ledger('Capital', 'Capital Account', 1000, 1000),
  ledger('Acme Supplies', 'Sundry Creditors', 0, 100),
  ledger('TDS Payable', 'Duties & Taxes', 0, 5),
  ledger('HDFC Bank', 'Bank Accounts', -1000, -1435),
  ledger('Cash', 'Cash-in-Hand', 0, -20),
  ledger('Sales', 'Sales Accounts', 0, 500, { is_revenue: 1 }),
  ledger('Purchases', 'Purchase Accounts', 0, -100, { is_revenue: 1 }),
  ledger('Rent', 'Indirect Expenses', 0, -50, { is_revenue: 1 }),
  ledger('Profit & Loss A/c', '', 0, 350),
];

const vouchers = [
  { guid: 'v1', date: '2025-03-10', voucher_type: 'Receipt' },
  { guid: 'v2', date: '2025-04-05', voucher_type: 'Purchase' },
  { guid: 'v3', date: '2025-04-10', voucher_type: 'Payment' },
  { guid: 'v4', date: '2025-04-15', voucher_type: 'Contra' },
  { guid: 'v5', date: '2025-04-20', voucher_type: 'Memorandum' },
  { guid: 'v6', date: '2025-05-01', voucher_type: 'Receipt' },
];

const lines = [
  ['v1', 'HDFC Bank', -300], ['v1', 'Sales', 300],
  ['v2', 'Purchases', -100], ['v2', 'Acme Supplies', 100],
  // Rent of 50, paid 45 with 5 held back as TDS.
  ['v3', 'Rent', -50], ['v3', 'TDS Payable', 5], ['v3', 'HDFC Bank', 45],
  ['v4', 'Cash', -20], ['v4', 'HDFC Bank', 20],
  ['v5', 'Rent', -999], ['v5', 'HDFC Bank', 999],
  ['v6', 'HDFC Bank', -200], ['v6', 'Sales', 200],
].map(([voucher, name, amount], i) => ({ guid: voucher, line: i + 1, ledger: name, amount, amount_forex: 0, currency: '₹' }));

const names = (nodes) => nodes.map((n) => [n.name, n.closing_paise / 100]);

const mirrors = testMirrors('reports');
afterAll(() => mirrors.close());

describe.each(DATABASES)('reports, on %s', (database) => {
  /** Runs a reader on the test company's mirror. */
  const read = (reader, ...args) => mirrors.read(database, guid, (db) => reader(db, ...args));

  beforeAll(async () => {
    await mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_group: groups,
        mst_ledger: ledgers,
        mst_vouchertype: ['Receipt', 'Purchase', 'Payment', 'Contra', 'Memorandum'].map((name) => ({ guid: `vt:${name}`, name, parent: name })),
        trn_voucher: vouchers.map((v) => ({ is_accounting_voucher: 1, voucher_number: '1', narration: '', ...v })),
        trn_accounting: lines,
      },
      info: { guid, name: 'Reports Co', books_from: '2025-03-01', last_voucher_date: '2025-05-01', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-02T00:00:00Z', tie_out: null },
    });
  });

  it('starts the financial year on 1 April', async () => {
    expect(financialYearStart('2025-04-01')).toBe('2025-04-01');
    expect(financialYearStart('2026-03-31')).toBe('2025-04-01');
    expect(financialYearStart('2026-01-15')).toBe('2025-04-01');
  });

  describe('trial balance', () => {
    it("takes this year's income and expenses, carries last year's profit in Profit & Loss A/c, and agrees", async () => {
      const tb = await read(readTrialBalance, { date: '2025-04-30' });
      expect(tb.date).toBe('2025-04-30');
      expect(tb.year_start).toBe('2025-04-01');
      expect(tb.books_from).toBe('2025-03-01');
      // Sales had 300 in March, last year: nothing this year to 30 April, so it is left out.
      expect(names(tb.tree)).toEqual([
        ['Capital Account', 1000],
        ['Current Liabilities', 105],
        ['Current Assets', -1255],
        ['Purchase Accounts', -100],
        ['Indirect Expenses', -50],
        ['Profit & Loss A/c', 300],
      ]);
      expect(tb.debit_paise).toBe(-140500);
      expect(tb.credit_paise).toBe(140500);
    });

    it('opens each group to its ledgers', async () => {
      const tb = await read(readTrialBalance, { date: '2025-04-30' });
      const assets = tb.tree.find((n) => n.name === 'Current Assets');
      expect(assets.children.map((g) => [g.name, g.children.map((l) => [l.name, l.closing_paise / 100])])).toEqual([
        ['Bank Accounts', [['HDFC Bank', -1235]]],
        ['Cash-in-Hand', [['Cash', -20]]],
      ]);
    });
  });

  describe('balance sheet', () => {
    it("puts Capital Account and Profit & Loss A/c on the liabilities side, with the year's profit to the date, and balances", async () => {
      const bs = await read(readBalanceSheet, { date: '2025-04-30' });
      expect(names(bs.liabilities)).toEqual([['Capital Account', 1000], ['Current Liabilities', 105]]);
      expect(names(bs.assets)).toEqual([['Current Assets', -1255]]);
      expect(bs.profit_and_loss).toEqual({ guid: 'l:Profit & Loss A/c', opening_paise: 30000, current_paise: -15000, closing_paise: 15000 });
      expect(bs.liabilities_paise).toBe(125500);
      expect(bs.assets_paise).toBe(-125500);
      expect(bs.difference_paise).toBe(0);
    });

    it("at the last voucher, Profit & Loss A/c is Tally's closing", async () => {
      expect((await read(readBalanceSheet, { date: '2025-05-01' })).profit_and_loss.closing_paise).toBe(35000);
    });
  });

  describe('profit and loss', () => {
    it('splits the trading account from indirect items, leaving out what does not post', async () => {
      const pl = await read(readProfitAndLoss, { date_from: '2025-04-01', date_to: '2025-05-31' });
      expect([pl.date_from, pl.date_to]).toEqual(['2025-04-01', '2025-05-31']);
      expect(names(pl.trading.income)).toEqual([['Sales Accounts', 200]]);
      expect(names(pl.trading.expense)).toEqual([['Purchase Accounts', -100]]);
      expect(names(pl.indirect.income)).toEqual([]);
      expect(names(pl.indirect.expense)).toEqual([['Indirect Expenses', -50]]);
      expect(pl.gross_profit_paise).toBe(10000);
      expect(pl.net_profit_paise).toBe(5000);
    });
  });

  describe('cash flow', () => {
    it("shows each other side's line as cash in or out, nets transfers between cash and bank, and ends at the closing cash", async () => {
      const cf = await read(readCashFlow, { date_from: '2025-04-01', date_to: '2025-04-30' });
      expect([cf.date_from, cf.date_to]).toEqual(['2025-04-01', '2025-04-30']);
      expect(cf.accounts).toEqual([
        { ledger: { guid: 'l:Cash', name: 'Cash' }, opening_paise: 0, closing_paise: -2000 },
        { ledger: { guid: 'l:HDFC Bank', name: 'HDFC Bank' }, opening_paise: -130000, closing_paise: -123500 },
      ]);
      expect(cf.groups).toEqual([
        { group: { guid: 'g:Duties & Taxes', name: 'Duties & Taxes' }, inflow_paise: 500, outflow_paise: 0, ledgers: [{ ledger: { guid: 'l:TDS Payable', name: 'TDS Payable' }, inflow_paise: 500, outflow_paise: 0 }] },
        { group: { guid: 'g:Indirect Expenses', name: 'Indirect Expenses' }, inflow_paise: 0, outflow_paise: -5000, ledgers: [{ ledger: { guid: 'l:Rent', name: 'Rent' }, inflow_paise: 0, outflow_paise: -5000 }] },
      ]);
      expect([cf.opening_paise, cf.inflow_paise, cf.outflow_paise, cf.closing_paise]).toEqual([-130000, 500, -5000, -125500]);
    });
  });

  it('is null for a company with no mirror', async () => {
    expect(await mirrors.read(database, 'no-such-company', (db) => readTrialBalance(db, { date: '2025-04-30' }))).toBeNull();
  });
});
