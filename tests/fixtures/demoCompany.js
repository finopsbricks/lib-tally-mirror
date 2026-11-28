// @ts-check
// A demo company's mirror: made-up books (not a client's) with every object the spec names and
// every kind of allocation, for the readers' tests and the API's contract tests, on both
// databases (tests/helpers/mirrors.js). Tally's sign: negative is a debit. Amounts in rupees, as the
// pull gives them; the mirror stores paise.

import { MIRROR_TABLES } from '../../src/shape/schema.js';

export const DEMO_COMPANY_GUID = 'demo-traders-guid';
export const DEMO_COMPANY_NAME = 'Demo Traders Pvt Ltd';
export const DEMO_SYNCED_AT = '2026-07-01T06:30:00.000Z';

/** @param {string} name @param {string} parent @param {Record<string, unknown>} [flags] */
const group = (name, parent, flags = {}) => ({
  guid: `demo-g-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
  name,
  parent,
  primary_group: parent ? '' : name,
  is_revenue: 0,
  is_deemed_positive: 0,
  is_reserved: 1,
  reserved_name: name,
  affects_gross_profit: 0,
  sort_position: 0,
  ...flags,
});

const GROUPS = [
  group('Capital Account', '', { sort_position: 10 }),
  group('Current Liabilities', '', { sort_position: 20 }),
  group('Sundry Creditors', 'Current Liabilities', { primary_group: 'Current Liabilities' }),
  group('Duties & Taxes', 'Current Liabilities', { primary_group: 'Current Liabilities' }),
  group('Current Assets', '', { is_deemed_positive: 1, sort_position: 30 }),
  group('Bank Accounts', 'Current Assets', { primary_group: 'Current Assets', is_deemed_positive: 1 }),
  group('Cash-in-Hand', 'Current Assets', { primary_group: 'Current Assets', is_deemed_positive: 1 }),
  group('Sundry Debtors', 'Current Assets', { primary_group: 'Current Assets', is_deemed_positive: 1 }),
  group('Sales Accounts', '', { is_revenue: 1, affects_gross_profit: 1, sort_position: 40 }),
  group('Purchase Accounts', '', { is_revenue: 1, is_deemed_positive: 1, affects_gross_profit: 1, sort_position: 50 }),
  group('Indirect Expenses', '', { is_revenue: 1, is_deemed_positive: 1, sort_position: 60 }),
];

/** @param {string} name @param {string} parent @param {number} opening_balance @param {Record<string, unknown>} [fields] */
const ledger = (name, parent, opening_balance, fields = {}) => ({
  guid: `demo-l-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
  name,
  parent,
  opening_balance,
  is_revenue: GROUPS.find((g) => g.name === parent)?.is_revenue ?? 0,
  is_deemed_positive: opening_balance < 0 ? 1 : 0,
  is_bill_wise: 0,
  is_cost_centres_on: 0,
  bill_credit_period: 0,
  ...fields,
});

const LEDGERS = [
  ledger('Capital', 'Capital Account', 1000000),
  ledger('Cash', 'Cash-in-Hand', -50000),
  ledger('HDFC Current A/c', 'Bank Accounts', -970000, {
    bank_account_holder: 'Demo Traders Pvt Ltd',
    bank_account_number: '50200012345678',
    bank_ifsc: 'HDFC0000123',
    bank_name: 'HDFC Bank',
    bank_branch: 'Andheri East',
  }),
  ledger('Acme Logistics', 'Sundry Creditors', 20000, {
    is_bill_wise: 1,
    mailing_name: 'Acme Logistics LLP',
    mailing_address: '12 Dock Road\nMumbai',
    mailing_state: 'Maharashtra',
    mailing_country: 'India',
    mailing_pincode: '400001',
    email: 'accounts@acme.example',
    pan: 'AAAFA1234B',
    gstin: '27AAAFA1234B1Z5',
    gst_registration_type: 'Regular',
    bill_credit_period: 30,
  }),
  ledger('Bharat Retail', 'Sundry Debtors', 0, { alias: 'BR Stores', is_bill_wise: 1, gstin: '27AAACB5678C1Z2', gst_registration_type: 'Regular', mailing_state: 'Maharashtra' }),
  ledger('Output GST', 'Duties & Taxes', 0, { gst_duty_head: 'Integrated Tax' }),
  ledger('Sales', 'Sales Accounts', 0),
  ledger('Purchases', 'Purchase Accounts', 0),
  ledger('Courier Charges', 'Indirect Expenses', 0, { is_cost_centres_on: 1 }),
  ledger('Profit & Loss A/c', '', 0),
];

const VOUCHER_TYPES = [
  ['Payment', 'Payment'],
  ['Receipt', 'Receipt'],
  ['Sales', 'Sales'],
  ['Purchase', 'Purchase'],
  ['Journal', 'Journal'],
  ['Memorandum', 'Memorandum'],
  ['Bank Payment', 'Payment'],
].map(([name, parent]) => ({ guid: `demo-vt-${name.toLowerCase().replace(/ /g, '-')}`, name, parent, numbering_method: 'Automatic', is_deemed_positive: 0, affects_stock: 0 }));

/**
 * @typedef {Object} DemoLine
 * @property {string} ledger
 * @property {number} amount - rupees, negative is a debit
 * @property {{name: string|null, bill_type: string, amount: number, due_date?: string}[]} [bills]
 * @property {Record<string, unknown>[]} [bank]
 * @property {{category: string, cost_centre: string, amount: number}[]} [cost_centres]
 */

/** @type {{guid: string, alter_id: number, date: string, voucher_type: string, voucher_number: string, party_ledger?: string, narration?: string, reference_number?: string, reference_date?: string, is_invoice?: number, lines: DemoLine[]}[]} */
const VOUCHERS = [
  {
    guid: 'demo-v-sales-1',
    alter_id: 101,
    date: '2026-04-05',
    voucher_type: 'Sales',
    voucher_number: 'S-1',
    party_ledger: 'Bharat Retail',
    narration: 'Goods sold on credit',
    reference_number: 'PO-4411',
    reference_date: '2026-04-01',
    is_invoice: 1,
    lines: [
      { ledger: 'Bharat Retail', amount: -118000, bills: [{ name: 'S-1', bill_type: 'New Ref', amount: -118000, due_date: '2026-05-05' }] },
      { ledger: 'Sales', amount: 100000 },
      { ledger: 'Output GST', amount: 18000 },
    ],
  },
  {
    guid: 'demo-v-purchase-1',
    alter_id: 102,
    date: '2026-04-10',
    voucher_type: 'Purchase',
    voucher_number: 'P-1',
    party_ledger: 'Acme Logistics',
    narration: 'Packing material',
    lines: [
      { ledger: 'Purchases', amount: -50000 },
      { ledger: 'Acme Logistics', amount: 50000, bills: [{ name: 'P-77', bill_type: 'New Ref', amount: 50000, due_date: '2026-05-10' }] },
    ],
  },
  {
    guid: 'demo-v-payment-1',
    alter_id: 103,
    date: '2026-04-15',
    voucher_type: 'Bank Payment',
    voucher_number: '1',
    party_ledger: 'Acme Logistics',
    narration: 'NEFT to Acme Logistics',
    lines: [
      {
        ledger: 'Acme Logistics',
        amount: -70000,
        bills: [
          { name: 'OB-1', bill_type: 'Agst Ref', amount: -20000 },
          { name: 'P-77', bill_type: 'Agst Ref', amount: -50000 },
        ],
      },
      {
        ledger: 'HDFC Current A/c',
        amount: 70000,
        bank: [
          {
            transaction_type: 'Inter Bank Transfer',
            transfer_mode: 'NEFT',
            instrument_number: '000123',
            instrument_date: '2026-04-15',
            utr: 'HDFCN52026041500001',
            payment_favouring: 'Acme Logistics LLP',
            bank_name: 'HDFC Bank',
            bankers_date: '2026-04-16',
            amount: 70000,
          },
        ],
      },
    ],
  },
  {
    guid: 'demo-v-receipt-1',
    alter_id: 104,
    date: '2026-05-02',
    voucher_type: 'Receipt',
    voucher_number: '1',
    party_ledger: 'Bharat Retail',
    lines: [
      { ledger: 'HDFC Current A/c', amount: -118000, bank: [{ transaction_type: 'Inter Bank Transfer', transfer_mode: 'RTGS', instrument_date: '2026-05-02', amount: -118000 }] },
      { ledger: 'Bharat Retail', amount: 118000, bills: [{ name: 'S-1', bill_type: 'Agst Ref', amount: 118000 }] },
    ],
  },
  {
    guid: 'demo-v-payment-2',
    alter_id: 105,
    date: '2026-05-20',
    voucher_type: 'Payment',
    voucher_number: '2',
    narration: 'Courier charges for May',
    lines: [
      {
        ledger: 'Courier Charges',
        amount: -3174,
        cost_centres: [
          { category: 'Primary Cost Category', cost_centre: 'Mumbai', amount: -2000 },
          { category: 'Primary Cost Category', cost_centre: 'Delhi', amount: -1174 },
        ],
      },
      { ledger: 'Cash', amount: 3174 },
    ],
  },
  {
    guid: 'demo-v-journal-1',
    alter_id: 106,
    date: '2026-06-01',
    voucher_type: 'Journal',
    voucher_number: '1',
    narration: 'Courier charges billed by Acme',
    lines: [
      { ledger: 'Courier Charges', amount: -500, cost_centres: [{ category: 'Primary Cost Category', cost_centre: 'Andheri', amount: -500 }] },
      { ledger: 'Acme Logistics', amount: 500, bills: [{ name: null, bill_type: 'On Account', amount: 500 }] },
    ],
  },
  {
    guid: 'demo-v-memo-1',
    alter_id: 107,
    date: '2026-06-10',
    voucher_type: 'Memorandum',
    voucher_number: '1',
    narration: 'Expected sale, not booked',
    lines: [
      { ledger: 'Cash', amount: -1000 },
      { ledger: 'Sales', amount: 1000 },
    ],
  },
];

/** The demo company's rows per mirror table, as the pull gives them. */
export function demoRows() {
  const posting = VOUCHERS.filter((v) => v.voucher_type !== 'Memorandum');
  const moved = (/** @type {string} */ name) => posting.flatMap((v) => v.lines).filter((l) => l.ledger === name).reduce((sum, l) => sum + l.amount, 0);
  /** @param {(v: typeof VOUCHERS[number], l: DemoLine, line: number) => Record<string, unknown>[]} rowsOf */
  const perLine = (rowsOf) => VOUCHERS.flatMap((v) => v.lines.flatMap((l, i) => rowsOf(v, l, i + 1)));
  return {
    mst_group: GROUPS,
    mst_ledger: LEDGERS.map((l) => ({ ...l, closing_balance: l.opening_balance + moved(l.name) })),
    mst_vouchertype: VOUCHER_TYPES,
    mst_cost_category: [{ guid: 'demo-cc-primary', name: 'Primary Cost Category', allocate_revenue: 1, allocate_non_revenue: 0 }],
    mst_cost_centre: [
      { guid: 'demo-c-mumbai', name: 'Mumbai', parent: '', category: 'Primary Cost Category' },
      { guid: 'demo-c-delhi', name: 'Delhi', parent: '', category: 'Primary Cost Category' },
      { guid: 'demo-c-andheri', name: 'Andheri', parent: 'Mumbai', category: 'Primary Cost Category' },
    ],
    mst_opening_bill_allocation: [{ ledger: 'Acme Logistics', name: 'OB-1', bill_date: '2026-03-20', due_date: '2026-04-19', opening_balance: 20000, is_advance: 0 }],
    trn_voucher: VOUCHERS.map(({ lines: _lines, ...v }) => ({ is_invoice: 0, is_accounting_voucher: 1, is_inventory_voucher: 0, is_order_voucher: 0, ...v })),
    trn_accounting: perLine((v, l, line) => [
      { guid: v.guid, line, ledger: l.ledger, amount: l.amount, amount_forex: l.amount, currency: '₹', is_deemed_positive: l.amount < 0 ? 1 : 0, is_party_ledger: l.ledger === v.party_ledger ? 1 : 0 },
    ]),
    trn_bill: perLine((v, l, line) => (l.bills ?? []).map((b) => ({ guid: v.guid, line, ledger: l.ledger, ...b }))),
    trn_bank: perLine((v, l, line) => (l.bank ?? []).map((b) => ({ guid: v.guid, line, ledger: l.ledger, ...b }))),
    trn_cost_centre: perLine((v, l, line) => (l.cost_centres ?? []).map((c) => ({ guid: v.guid, line, ledger: l.ledger, ...c }))),
  };
}

/** The demo sync's tie-out: every ledger matches, the memorandum voucher is left out. */
export const DEMO_TIE_OUT = { matched: true, ledgers: LEDGERS.length, differences: [], profit_and_loss: null, vouchers_left_out: 1 };

/**
 * The demo company's mirror, as replaceMirror (and testMirrors().write) takes it.
 * @returns {import('../helpers/mirrors.js').Mirror}
 */
export function demoMirror() {
  return {
    tables: MIRROR_TABLES,
    rows: demoRows(),
    info: { guid: DEMO_COMPANY_GUID, name: DEMO_COMPANY_NAME, books_from: '2026-04-01', last_voucher_date: '2026-06-10', alter_id_master: 50, alter_id_transaction: 107 },
    sync: { run_id: 1, synced_at: DEMO_SYNCED_AT, tie_out: DEMO_TIE_OUT },
  };
}
