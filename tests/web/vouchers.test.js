import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readVoucher } from '../../src/web/vouchers.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const guid = 'cmp-refs';
const mirrors = testMirrors('vouchers');
beforeAll(() =>
  mirrors.write({
    tables: MIRROR_TABLES,
    rows: {
      mst_group: [{ guid: 'g-sa', name: 'Sales Accounts', parent: '', reserved_name: 'Sales Accounts', is_revenue: 1 }],
      mst_ledger: [
        { guid: 'l-cash', name: 'Cash', parent: 'Sales Accounts' },
        { guid: 'l-sales', name: 'Sales', parent: 'Sales Accounts' },
      ],
      mst_vouchertype: [
        { guid: 'vt-j', name: 'Journal', parent: 'Journal' },
        { guid: 'vt-m', name: 'Memorandum', parent: 'Memorandum' },
      ],
      mst_cost_centre: [{ guid: 'cc-n', name: 'North', parent: '', category: 'Primary Cost Category' }],
      trn_voucher: [
        { guid: 'v1', date: '2025-04-01', voucher_type: 'Journal', voucher_number: '1', party_ledger: 'Cash', is_accounting_voucher: 1 },
        { guid: 'v2', date: '2025-04-02', voucher_type: 'Memorandum', voucher_number: '1', is_accounting_voucher: 1 },
        { guid: 'v3', date: '2025-04-03', voucher_type: 'Journal', voucher_number: '2', is_accounting_voucher: 0 },
      ],
      // Two lines on Sales, each with its own cost centre; South isn't in the mirror's masters.
      trn_accounting: [
        { guid: 'v1', line: 1, ledger: 'Cash', amount: -300 },
        { guid: 'v1', line: 2, ledger: 'Sales', amount: 100 },
        { guid: 'v1', line: 3, ledger: 'Sales', amount: 200 },
      ],
      trn_cost_centre: [
        { guid: 'v1', line: 2, ledger: 'Sales', category: 'Regions', cost_centre: 'North', amount: 100 },
        { guid: 'v1', line: 3, ledger: 'Sales', category: 'Regions', cost_centre: 'South', amount: 200 },
      ],
    },
    info: { guid, name: 'Refs Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
    sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
  }),
);
afterAll(() => mirrors.close());

describe.each(DATABASES)("reading a voucher's references, on %s", (database) => {
  const read = (voucher_guid) => mirrors.read(database, guid, (db) => readVoucher(db, voucher_guid));

  it('returns null for a voucher the mirror has not', async () => {
    expect(await read('missing')).toBeNull();
  });

  it('keeps each cost-centre allocation inside the entry it splits, and gives the GUIDs of the masters it names', async () => {
    const { voucher, derived } = await read('v1');
    expect(voucher.ledger_entries.map((e) => [e.ledger, e.cost_centre_allocations])).toEqual([
      ['Cash', []],
      ['Sales', [{ category: 'Regions', cost_centre: 'North', amount_paise: 10000 }]],
      ['Sales', [{ category: 'Regions', cost_centre: 'South', amount_paise: 20000 }]],
    ]);
    expect(derived.guids).toEqual({ voucher_types: { Journal: 'vt-j' }, ledgers: { Cash: 'l-cash', Sales: 'l-sales' }, cost_centres: { North: 'cc-n' } });
  });

  it('has no party ledger when the voucher has none', async () => {
    expect((await read('v2')).voucher.party_ledger).toBeNull();
  });

  it('says whether the voucher reaches the books, beside the voucher', async () => {
    expect((await read('v1')).derived.posts).toBe(true);
    expect((await read('v2')).derived.posts).toBe(false); // Memorandum
    expect((await read('v3')).derived.posts).toBe(false); // not an accounting voucher
  });
});
