// The mirror's contract: what the API answers for the demo company (tests/fixtures/demoCompany.js).
// Both mirrors must give these answers for the same company (tally-sync docs/wip/mirror-spec.md,
// Phase 3), so the requests are a company's resource paths, the same on both, and only the
// client differs:
//
//   - by default, the package's handlers (src/api/handlers.js) in process, over the demo company
//     in a SQLite company file and loaded into Postgres under an org: the same requests and the
//     same expected answers on each
//   - with MIRROR_API_URL set, any running mirror over HTTP: the company's API base, e.g.
//     http://127.0.0.1:7780/api/v1/companies/demo-traders-guid locally, or the cloud's
//     https://<host>/api/v1 (with MIRROR_API_KEY and MIRROR_API_SECRET for its api-key headers).
//     The company is a resource like the others, `/company` under the base, on both.

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import * as handlers from '../../src/api/handlers.js';
import { answerOf, unknownResource } from '../../src/api/envelope.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';
import { DEMO_COMPANY_GUID, DEMO_COMPANY_NAME, DEMO_SYNCED_AT, demoMirror } from '../fixtures/demoCompany.js';

const REMOTE = process.env.MIRROR_API_URL ?? '';

/** A company's resources and the handler that answers each, with whether the path ends in an object's GUID. */
const ROUTES = [
  [/^\/company$/, handlers.getCompany],
  [/^\/groups$/, handlers.listGroups],
  [/^\/groups\/([^/]+)$/, handlers.getGroup],
  [/^\/ledgers$/, handlers.listLedgers],
  [/^\/ledgers\/([^/]+)$/, handlers.getLedger],
  [/^\/voucher-types$/, handlers.listVoucherTypes],
  [/^\/cost-categories$/, handlers.listCostCategories],
  [/^\/cost-centres$/, handlers.listCostCentres],
  [/^\/chart$/, handlers.getChart],
  [/^\/vouchers$/, handlers.listVouchers],
  [/^\/vouchers\/([^/]+)$/, handlers.getVoucher],
  [/^\/reports\/trial-balance$/, handlers.getTrialBalance],
  [/^\/reports\/balance-sheet$/, handlers.getBalanceSheet],
  [/^\/reports\/profit-loss$/, handlers.getProfitAndLoss],
  [/^\/reports\/cash-flow$/, handlers.getCashFlow],
];

/** The health a mirror reads its own way; the contract only needs one. */
const HEALTH = { tally_reachable: true, loaded_in_tally: true, last_checked_at: DEMO_SYNCED_AT, last_sync: null };

const mirrors = REMOTE ? null : testMirrors('contract');
beforeAll(async () => mirrors && (await mirrors.write(demoMirror())));
afterAll(async () => mirrors && (await mirrors.close()));

/**
 * Answers a resource with the package's handlers, over the demo company in one database.
 * @param {import('../helpers/mirrors.js').Database} database
 * @param {string} resource - e.g. "/vouchers?date_from=2026-04-01"
 */
async function callHandlers(database, resource) {
  const url = new URL(`http://mirror${resource}`, 'http://mirror');
  const [sub] = resource.split('?');
  for (const [pattern, handler] of ROUTES) {
    const m = sub.match(pattern);
    if (!m) continue;
    const request = { search: url.searchParams, guid: m[1] ? decodeURIComponent(m[1]) : undefined, health: HEALTH };
    const answer = await mirrors.read(database, DEMO_COMPANY_GUID, (db) => handlers.answer(db, handler, request));
    // What a route does with an answer: its body as JSON.
    return { status: answer.status, body: JSON.parse(JSON.stringify(answer.body)) };
  }
  // What a mirror answers for a path that isn't a resource.
  return answerOf(unknownResource(), null);
}

/**
 * Calls a running mirror over HTTP.
 * @param {string} resource
 */
async function callRemote(resource) {
  const headers = process.env.MIRROR_API_KEY ? { 'api-key': process.env.MIRROR_API_KEY, 'api-secret': process.env.MIRROR_API_SECRET ?? '' } : {};
  const response = await fetch(`${REMOTE.replace(/\/$/, '')}${resource}`, { headers });
  return { status: response.status, body: await response.json() };
}

const AS_OF = { synced_at: DEMO_SYNCED_AT, tie_out: { matched: true, differences: [] } };

/** A page_context for a list that fits on one page. */
const onePage = (total, per_page = 100) => ({ count: total, page: 1, per_page, total, has_more: false });

describe.each(REMOTE ? ['http'] : DATABASES)('on %s', (database) => {
  /** GET one of the demo company's resources. @param {string} resource */
  const api = (resource) => (REMOTE ? callRemote(resource) : callHandlers(/** @type {any} */ (database), resource));

  describe('the mirror API contract', () => {
    describe('every answer', () => {
      it.each([
        '/company',
        '/groups',
        '/groups/demo-g-current-assets',
        '/ledgers',
        '/ledgers/demo-l-acme-logistics',
        '/voucher-types',
        '/cost-categories',
        '/cost-centres',
        '/chart',
        '/vouchers',
        '/vouchers/demo-v-payment-1',
        '/reports/trial-balance?date=2026-06-30',
        '/reports/balance-sheet?date=2026-06-30',
        '/reports/profit-loss?date_from=2026-04-01&date_to=2026-06-30',
        '/reports/cash-flow?date_from=2026-04-01&date_to=2026-06-30',
      ])('%s carries data and as_of: when it was synced, and whether it tied out', async (resource) => {
        const { status, body } = await api(resource);
        expect(status).toBe(200);
        expect(body.data).toBeDefined();
        expect(body.as_of).toEqual(AS_OF);
      });
    });

    describe('company', () => {
      it('gives the company and its health', async () => {
        const { body } = await api('/company');
        expect(body.data.company).toEqual({ guid: DEMO_COMPANY_GUID, name: DEMO_COMPANY_NAME, books_from: '2026-04-01', last_voucher_date: '2026-06-10' });
        expect(body.data.health).toEqual(expect.any(Object));
      });
    });

    describe('masters', () => {
      it('lists groups by name as Tally has them, null for an empty parent', async () => {
        const { body } = await api('/groups');
        expect(body.page_context).toEqual(onePage(11));
        expect(body.data.map((g) => g.name)).toEqual([
          'Bank Accounts',
          'Capital Account',
          'Cash-in-Hand',
          'Current Assets',
          'Current Liabilities',
          'Duties & Taxes',
          'Indirect Expenses',
          'Purchase Accounts',
          'Sales Accounts',
          'Sundry Creditors',
          'Sundry Debtors',
        ]);
        expect(body.data.find((g) => g.name === 'Sales Accounts')).toEqual({
          guid: 'demo-g-sales-accounts',
          name: 'Sales Accounts',
          parent: null,
          primary_group: 'Sales Accounts',
          is_revenue: true,
          is_deemed_positive: false,
          is_reserved: true,
          reserved_name: 'Sales Accounts',
          affects_gross_profit: true,
          sort_position: 40,
        });
      });

      it('gives one group with the groups and ledgers directly under it', async () => {
        const { body } = await api('/groups/demo-g-current-assets');
        expect(body.data.group.name).toBe('Current Assets');
        expect(body.data.groups.map((g) => g.name)).toEqual(['Bank Accounts', 'Cash-in-Hand', 'Sundry Debtors']);
        expect(body.data.ledgers).toEqual([]);
        expect((await api('/groups/demo-g-bank-accounts')).body.data.ledgers.map((l) => l.name)).toEqual(['HDFC Current A/c']);
      });

      it('lists ledgers with their opening bills inside them, in paise, null for empty', async () => {
        const { body } = await api('/ledgers');
        expect(body.page_context).toEqual(onePage(10));
        expect(body.data.find((l) => l.name === 'Acme Logistics')).toEqual({
          guid: 'demo-l-acme-logistics',
          name: 'Acme Logistics',
          parent: 'Sundry Creditors',
          alias: null,
          description: null,
          notes: null,
          is_revenue: false,
          is_deemed_positive: false,
          is_bill_wise: true,
          is_cost_centres_on: false,
          opening_balance_paise: 2000000,
          closing_balance_paise: 50000,
          mailing_name: 'Acme Logistics LLP',
          mailing_address: '12 Dock Road\nMumbai',
          mailing_state: 'Maharashtra',
          mailing_country: 'India',
          mailing_pincode: '400001',
          email: 'accounts@acme.example',
          mobile: null,
          pan: 'AAAFA1234B',
          gstin: '27AAAFA1234B1Z5',
          gst_registration_type: 'Regular',
          gst_supply_type: null,
          gst_duty_head: null,
          bank_account_holder: null,
          bank_account_number: null,
          bank_ifsc: null,
          bank_swift: null,
          bank_name: null,
          bank_branch: null,
          bill_credit_period: 30,
          opening_bills: [{ name: 'OB-1', bill_date: '2026-03-20', due_date: '2026-04-19', opening_balance_paise: 2000000, is_advance: false }],
        });
        expect(body.data.find((l) => l.name === 'Profit & Loss A/c').parent).toBeNull();
        // Tally gives no credit period as 0: none.
        expect(body.data.find((l) => l.name === 'Cash').bill_credit_period).toBeNull();
      });

      it('gives one ledger with its entries, oldest first, and a running balance over what reaches the books', async () => {
        const { body } = await api('/ledgers/demo-l-cash');
        expect(body.data.ledger.name).toBe('Cash');
        expect(body.data.totals).toEqual({ opening_paise: -5000000, debit_paise: 0, credit_paise: 317400, closing_paise: -4682600, lines: 2 });
        expect(body.data.entries).toEqual([
          { voucher_guid: 'demo-v-payment-2', line: 2, date: '2026-05-20', voucher_type: 'Payment', voucher_number: '2', narration: 'Courier charges for May', amount_paise: 317400, posts: true, running_paise: -4682600 },
          { voucher_guid: 'demo-v-memo-1', line: 1, date: '2026-06-10', voucher_type: 'Memorandum', voucher_number: '1', narration: 'Expected sale, not booked', amount_paise: -100000, posts: false, running_paise: -4682600 },
        ]);
      });

      it('lists voucher types, cost categories and cost centres', async () => {
        const types = (await api('/voucher-types')).body;
        expect(types.page_context).toEqual(onePage(7));
        expect(types.data.find((t) => t.name === 'Bank Payment')).toEqual({ guid: 'demo-vt-bank-payment', name: 'Bank Payment', parent: 'Payment', numbering_method: 'Automatic', is_deemed_positive: false, affects_stock: false });
        expect((await api('/cost-categories')).body.data).toEqual([{ guid: 'demo-cc-primary', name: 'Primary Cost Category', allocate_revenue: true, allocate_non_revenue: false }]);
        expect((await api('/cost-centres')).body.data).toEqual([
          { guid: 'demo-c-andheri', name: 'Andheri', parent: 'Mumbai', category: 'Primary Cost Category' },
          { guid: 'demo-c-delhi', name: 'Delhi', parent: null, category: 'Primary Cost Category' },
          { guid: 'demo-c-mumbai', name: 'Mumbai', parent: null, category: 'Primary Cost Category' },
        ]);
      });

      it('filters a master list by part of its name, in any case, and a ledger by its alias too', async () => {
        const names = async (/** @type {string} */ resource) => (await api(resource)).body.data.map((o) => o.name);
        expect(await names('/groups?q=ACCOUNT')).toEqual(['Bank Accounts', 'Capital Account', 'Purchase Accounts', 'Sales Accounts']);
        expect(await names('/ledgers?q=retail')).toEqual(['Bharat Retail']);
        expect(await names('/ledgers?q=br%20stores')).toEqual(['Bharat Retail']);
        expect(await names('/ledgers?q=a%2Fc')).toEqual(['HDFC Current A/c', 'Profit & Loss A/c']);
        expect(await names('/ledgers?q=100%25')).toEqual([]);
        expect(await names('/cost-centres?q=mum')).toEqual(['Mumbai']);
        expect(await names('/voucher-types?q=bank')).toEqual(['Bank Payment']);
        const { body } = await api('/groups?q=accounts&limit=2');
        expect(body.page_context).toEqual({ count: 2, page: 1, per_page: 2, total: 3, has_more: true });
      });

      it("filters a master list by its parent's exact name", async () => {
        const names = async (/** @type {string} */ resource) => (await api(resource)).body.data.map((o) => o.name);
        expect(await names('/groups?parent=Current%20Assets')).toEqual(['Bank Accounts', 'Cash-in-Hand', 'Sundry Debtors']);
        expect(await names('/groups?parent=current%20assets')).toEqual([]);
        expect(await names('/ledgers?parent=Sundry%20Creditors')).toEqual(['Acme Logistics']);
        expect(await names('/cost-centres?parent=Mumbai')).toEqual(['Andheri']);
        // A built-in type is its own parent, as in Tally.
        expect(await names('/voucher-types?parent=Payment')).toEqual(['Bank Payment', 'Payment']);
        expect(await names('/ledgers?parent=Sundry%20Debtors&q=bharat')).toEqual(['Bharat Retail']);
      });

      it('pages a list with page and limit, names in byte order', async () => {
        const { body } = await api('/ledgers?page=2&limit=4');
        expect(body.page_context).toEqual({ count: 4, page: 2, per_page: 4, total: 10, has_more: true });
        expect(body.data.map((l) => l.name)).toEqual(['Courier Charges', 'HDFC Current A/c', 'Output GST', 'Profit & Loss A/c']);
      });
    });

    describe('chart', () => {
      it("gives the chart of accounts: primary groups by nature, in Tally's order, then Profit & Loss A/c", async () => {
        const { body } = await api('/chart');
        expect([body.data.group_count, body.data.ledger_count, body.data.ungrouped_count]).toEqual([11, 10, 0]);
        expect(body.data.counts).toBeUndefined();
        expect(body.data.tree[0]).toMatchObject({ kind: 'group', ledger_count: expect.any(Number) });
        expect(body.data.tree[0].ledgers).toBeUndefined();
        expect(body.data.tree.map((n) => [n.name, n.type])).toEqual([
          ['Capital Account', 'liability'],
          ['Current Liabilities', 'liability'],
          ['Current Assets', 'asset'],
          ['Sales Accounts', 'income'],
          ['Purchase Accounts', 'expense'],
          ['Indirect Expenses', 'expense'],
          ['Profit & Loss A/c', null],
        ]);
      });

      it('gives null where a node has no value: no parent, no primary group, no sort position', async () => {
        const { body } = await api('/chart');
        const capital = body.data.tree[0];
        expect(capital).toMatchObject({ kind: 'group', name: 'Capital Account', parent: null, primary: 'Capital Account' });
        expect(capital.children[0]).toMatchObject({ kind: 'ledger', parent: 'Capital Account', sort_position: null });
        expect(body.data.tree.at(-1)).toMatchObject({ kind: 'ledger', name: 'Profit & Loss A/c', parent: null, primary: null });
        expect(body.data.rows.find((r) => r.name === 'Current Assets').parent).toBeNull();
      });
    });

    describe('vouchers', () => {
      it('gives one voucher with its ledger entries inside it, and each entry its bill and bank allocations', async () => {
        const { body } = await api('/vouchers/demo-v-payment-1');
        expect(body.data).toEqual({
          guid: 'demo-v-payment-1',
          alter_id: 103,
          date: '2026-04-15',
          voucher_type: 'Bank Payment',
          voucher_number: '1',
          reference_number: null,
          reference_date: null,
          narration: 'NEFT to Acme Logistics',
          party_ledger: 'Acme Logistics',
          party_gstin: null,
          place_of_supply: null,
          is_invoice: false,
          is_accounting_voucher: true,
          is_inventory_voucher: false,
          is_order_voucher: false,
          ledger_entries: [
            {
              ledger: 'Acme Logistics',
              amount_paise: -7000000,
              amount_forex_paise: null,
              currency: '₹',
              is_deemed_positive: true,
              is_party_ledger: true,
              bill_allocations: [
                { name: 'OB-1', bill_type: 'Agst Ref', amount_paise: -2000000, due_date: null },
                { name: 'P-77', bill_type: 'Agst Ref', amount_paise: -5000000, due_date: null },
              ],
              bank_allocations: [],
              cost_centre_allocations: [],
            },
            {
              ledger: 'HDFC Current A/c',
              amount_paise: 7000000,
              amount_forex_paise: null,
              currency: '₹',
              is_deemed_positive: false,
              is_party_ledger: false,
              bill_allocations: [],
              bank_allocations: [
                {
                  transaction_type: 'Inter Bank Transfer',
                  transfer_mode: 'NEFT',
                  instrument_number: '000123',
                  instrument_date: '2026-04-15',
                  utr: 'HDFCN52026041500001',
                  payment_favouring: 'Acme Logistics LLP',
                  bank_name: 'HDFC Bank',
                  bankers_date: '2026-04-16',
                  bank_status: null,
                  amount_paise: 7000000,
                },
              ],
              cost_centre_allocations: [],
            },
          ],
        });
      });

      it('puts cost-centre allocations inside their entry, each with its category', async () => {
        const { body } = await api('/vouchers/demo-v-payment-2');
        expect(body.data.ledger_entries[0].cost_centre_allocations).toEqual([
          { category: 'Primary Cost Category', cost_centre: 'Mumbai', amount_paise: -200000 },
          { category: 'Primary Cost Category', cost_centre: 'Delhi', amount_paise: -117400 },
        ]);
      });

      it("gives an On Account bill a null name", async () => {
        const { body } = await api('/vouchers/demo-v-journal-1');
        expect(body.data.ledger_entries[1].bill_allocations).toEqual([{ name: null, bill_type: 'On Account', amount_paise: 50000, due_date: null }]);
      });

      it("lists vouchers in date order, Memorandum included, each with its entries inside it", async () => {
        const { body } = await api('/vouchers');
        expect(body.page_context).toEqual(onePage(7));
        expect(body.data.map((v) => v.guid)).toEqual(['demo-v-sales-1', 'demo-v-purchase-1', 'demo-v-payment-1', 'demo-v-receipt-1', 'demo-v-payment-2', 'demo-v-journal-1', 'demo-v-memo-1']);
        expect(body.data[0].ledger_entries.map((e) => [e.ledger, e.amount_paise])).toEqual([
          ['Bharat Retail', -11800000],
          ['Sales', 10000000],
          ['Output GST', 1800000],
        ]);
      });

      it('filters by dates (inclusive), voucher type and ledger, all by name', async () => {
        const guids = async (query) => (await api(`/vouchers?${query}`)).body.data.map((v) => v.guid);
        expect(await guids('date_from=2026-04-15&date_to=2026-05-20')).toEqual(['demo-v-payment-1', 'demo-v-receipt-1', 'demo-v-payment-2']);
        expect(await guids('voucher_type=Payment')).toEqual(['demo-v-payment-2']);
        expect(await guids('ledger=Acme%20Logistics')).toEqual(['demo-v-purchase-1', 'demo-v-payment-1', 'demo-v-journal-1']);
        expect(await guids('ledger=Cash&date_from=2026-06-01')).toEqual(['demo-v-memo-1']);
      });

      it('pages vouchers', async () => {
        const { body } = await api('/vouchers?limit=3&page=3');
        expect(body.page_context).toEqual({ count: 1, page: 3, per_page: 3, total: 7, has_more: false });
        expect(body.data.map((v) => v.guid)).toEqual(['demo-v-memo-1']);
      });
    });

    describe('reports', () => {
      it('gives the trial balance at a date, its debits equal to its credits', async () => {
        const { body } = await api('/reports/trial-balance?date=2026-06-30');
        expect(body.data.date).toBe('2026-06-30');
        expect(body.data.as_of).toBeUndefined();
        expect(body.data.tree[0].parent).toBeNull();
        expect(body.data.debit_paise).toBe(-111850000);
        expect(body.data.credit_paise).toBe(111850000);
      });

      it('gives the balance sheet at a date, its sides agreeing', async () => {
        const { body } = await api('/reports/balance-sheet?date=2026-06-30');
        expect(body.data.date).toBe('2026-06-30');
        expect(body.data.difference_paise).toBe(0);
        expect(body.data.assets_paise).toBeLessThan(0);
        expect(body.data.liabilities_paise + body.data.assets_paise).toBe(0);
        expect(body.data.assets.map((n) => n.name)).toEqual(['Current Assets']);
      });

      it('gives profit and loss for a period', async () => {
        const { body } = await api('/reports/profit-loss?date_from=2026-04-01&date_to=2026-06-30');
        expect([body.data.date_from, body.data.date_to]).toEqual(['2026-04-01', '2026-06-30']);
        expect(body.data.from).toBeUndefined();
        expect(body.data.gross_profit_paise).toBe(5000000);
        expect(body.data.net_profit_paise).toBe(5000000 - 367400);
      });

      it('gives the cash flow for a period, ending at cash and bank on its last day', async () => {
        const { body } = await api('/reports/cash-flow?date_from=2026-04-01&date_to=2026-06-30');
        expect([body.data.date_from, body.data.date_to]).toEqual(['2026-04-01', '2026-06-30']);
        expect(body.data.opening_paise).toBe(-102000000);
        expect(body.data.closing_paise).toBe(-106482600);
        expect(body.data.closing_paise).toBe(body.data.opening_paise - body.data.inflow_paise - body.data.outflow_paise);
        expect(body.data.outflow_paise).toBeLessThanOrEqual(0);
      });
    });

    describe('errors', () => {
      it.each([
        ['/vouchers/no-such-voucher', 'Voucher not found'],
        ['/ledgers/no-such-ledger', 'Ledger not found'],
        ['/groups/no-such-group', 'Group not found'],
        ['/no-such-resource', 'No such resource'],
        ['/reports/no-such-report', 'No such resource'],
      ])('%s is 404 NOT_FOUND', async (resource, message) => {
        expect(await api(resource)).toEqual({ status: 404, body: { error: { code: 'NOT_FOUND', message } } });
      });

      it.each([
        ['/vouchers?date_from=2026-02-30', 'date_from expects a date in YYYY-MM-DD form'],
        ['/vouchers?date_from=2026-05-01&date_to=2026-04-01', 'date_from must be on or before date_to'],
        ['/reports/trial-balance?date=yesterday', 'date expects a date in YYYY-MM-DD form'],
        ['/reports/cash-flow?date_from=2026-06-30&date_to=2026-04-01', 'date_from must be on or before date_to'],
      ])('%s is 400 VALIDATION_ERROR', async (resource, message) => {
        expect(await api(resource)).toEqual({ status: 400, body: { error: { code: 'VALIDATION_ERROR', message } } });
      });
    });
  });
});
