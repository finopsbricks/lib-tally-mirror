import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { getVoucher, listVouchers } from '../../src/api/handlers.js';
import { mergedPage, pendingAsVoucher } from '../../src/api/pending.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

/** @param {string} date @param {Record<string, unknown>} [more] */
const pending = (id, date, more = {}) => ({
  id,
  remote_id: `tsync-${id}`,
  sync_state: 'pending',
  tally_guid: null,
  voucher: {
    date,
    voucher_type: 'Purchase',
    voucher_number: `INV-${id}`,
    reference_number: `INV-${id}`,
    party_ledger: 'Acme',
    cost_centre: 'North',
    ledger_entries: [
      { ledger: 'Acme', amount_paise: 1000, bill_allocations: [{ name: `INV-${id}`, bill_type: 'New Ref', amount_paise: 1000 }] },
      { ledger: 'Rent', amount_paise: -1000 },
    ],
  },
  ...more,
});

describe('pendingAsVoucher', () => {
  it("gives a pending voucher the shape of Tally's, with no GUID or alter id, and its sync state and key", () => {
    expect(pendingAsVoucher(/** @type {any} */ (pending('a', '2025-04-02')))).toEqual({
      guid: null,
      alter_id: null,
      date: '2025-04-02',
      voucher_type: 'Purchase',
      voucher_number: 'INV-a',
      reference_number: 'INV-a',
      reference_date: null,
      narration: null,
      party_ledger: 'Acme',
      party_gstin: null,
      place_of_supply: null,
      is_invoice: true,
      is_accounting_voucher: true,
      is_inventory_voucher: false,
      is_order_voucher: false,
      ledger_entries: [
        { ledger: 'Acme', amount_paise: 1000, amount_forex_paise: null, currency: null, is_deemed_positive: false, is_party_ledger: true, bill_allocations: [{ name: 'INV-a', bill_type: 'New Ref', amount_paise: 1000, due_date: null }], bank_allocations: [], cost_centre_allocations: [] },
        { ledger: 'Rent', amount_paise: -1000, amount_forex_paise: null, currency: null, is_deemed_positive: true, is_party_ledger: false, bill_allocations: [], bank_allocations: [], cost_centre_allocations: [] },
      ],
      sync_state: 'pending',
      remote_id: 'tsync-a',
      pending_voucher: 'a',
      cost_centre: 'North',
    });
  });
});

describe('mergedPage', () => {
  // Tally's vouchers, dated as the list orders them: t1..t5 on days 1, 2, 2, 3, 5.
  const tally = [1, 2, 2, 3, 5].map((day, i) => ({ guid: `t${i + 1}`, date: `2025-04-0${day}` }));
  const options = (shown, page, limit) => ({
    shown,
    tally_total: tally.length,
    page,
    limit,
    countUpTo: async (date) => tally.filter((v) => v.date <= date).length,
    readTally: async (offset, n) => tally.slice(offset, offset + n),
  });
  const ids = (page) => page.vouchers.map((v) => v.guid ?? v.pending_voucher);

  it("puts a pending voucher after Tally's of its day, across pages", async () => {
    const shown = [pending('p2', '2025-04-02'), pending('p4', '2025-04-04')];
    expect(ids(await mergedPage(/** @type {any} */ (options(shown, 1, 3))))).toEqual(['t1', 't2', 't3']);
    expect(ids(await mergedPage(/** @type {any} */ (options(shown, 2, 3))))).toEqual(['p2', 't4', 'p4']);
    const last = await mergedPage(/** @type {any} */ (options(shown, 3, 3)));
    expect(ids(last)).toEqual(['t5']);
    expect(last.total).toBe(7);
  });

  it("marks Tally's vouchers synced", async () => {
    expect((await mergedPage(/** @type {any} */ (options([], 1, 2)))).vouchers.map((v) => v.sync_state)).toEqual(['synced', 'synced']);
  });
});

describe.each(DATABASES)('the voucher reads with pending vouchers, on %s', (database) => {
  const mirrors = testMirrors(`pending-${database}`);
  beforeAll(() =>
    mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_ledger: [{ guid: 'l-acme', name: 'Acme', parent: '' }, { guid: 'l-rent', name: 'Rent', parent: '' }],
        mst_vouchertype: [{ guid: 'vt-p', name: 'Purchase', parent: 'Purchase' }],
        trn_voucher: [
          { guid: 'v1', date: '2025-04-01', voucher_type: 'Purchase', voucher_number: '1', is_accounting_voucher: 1 },
          { guid: 'v-posted', date: '2025-04-03', voucher_type: 'Purchase', voucher_number: 'INV-s', is_accounting_voucher: 1 },
        ],
        trn_accounting: [
          { guid: 'v1', line: 1, ledger: 'Acme', amount: 10 },
          { guid: 'v1', line: 2, ledger: 'Rent', amount: -10 },
          { guid: 'v-posted', line: 1, ledger: 'Acme', amount: 10 },
          { guid: 'v-posted', line: 2, ledger: 'Rent', amount: -10 },
        ],
      },
      info: { guid: 'cmp-pending', name: 'Pending Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    }),
  );
  afterAll(() => mirrors.close());

  const given = [pending('p', '2025-04-02'), pending('s', '2025-04-03', { sync_state: 'synced', tally_guid: 'v-posted' }), pending('later', '2025-04-04', { sync_state: 'synced', tally_guid: 'not-yet-in-the-mirror' })];
  const list = (query) => mirrors.read(database, 'cmp-pending', (db) => listVouchers(db, { search: new URLSearchParams(query), pending: /** @type {any} */ (given) }));

  it("lists the pending vouchers among Tally's, each with its sync state, and Tally's copy of one it holds", async () => {
    const answer = /** @type {any} */ (await list(''));
    expect(answer.data.map((v) => [v.guid ?? v.pending_voucher, v.sync_state])).toEqual([
      ['v1', 'synced'],
      ['p', 'pending'],
      ['v-posted', 'synced'],
      ['later', 'synced'],
    ]);
    expect(answer.page_context.total).toBe(4);
  });

  it('filters the pending vouchers as it filters Tally’s', async () => {
    expect((/** @type {any} */ (await list('date_from=2025-04-02&date_to=2025-04-02'))).data.map((v) => v.pending_voucher)).toEqual(['p']);
    expect((/** @type {any} */ (await list('ledger=Nobody'))).data).toEqual([]);
  });

  it('gives one of Tally’s vouchers with our key when a line wrote it', async () => {
    const answer = /** @type {any} */ (await mirrors.read(database, 'cmp-pending', (db) => getVoucher(db, { search: new URLSearchParams(), guid: 'v-posted', pending: /** @type {any} */ (given) })));
    expect(answer.data).toMatchObject({ guid: 'v-posted', sync_state: 'synced', remote_id: 'tsync-s', pending_voucher: 's' });
  });

  it('answers as before without pending vouchers', async () => {
    const answer = /** @type {any} */ (await mirrors.read(database, 'cmp-pending', (db) => listVouchers(db, { search: new URLSearchParams() })));
    expect(answer.data.map((v) => v.guid)).toEqual(['v1', 'v-posted']);
    expect(answer.data[0].sync_state).toBeUndefined();
  });
});
