import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readMasters } from '../../src/vouchers/checks.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

describe.each(DATABASES)('readMasters, on %s', (database) => {
  const mirrors = testMirrors(`masters-${database}`);
  beforeAll(() =>
    mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_ledger: [
          { guid: 'l1', name: 'Acme', parent: '', is_cost_centres_on: 1, gstin: '36AAAAA0000A1Z5', gst_registration_type: 'Regular', mailing_state: 'Telangana', mailing_country: 'India' },
          { guid: 'l2', name: 'Input IGST', parent: '', is_cost_centres_on: 0 },
        ],
        mst_vouchertype: [{ guid: 'vt', name: 'Purchase', parent: 'Purchase' }],
        mst_cost_category: [{ guid: 'cat', name: 'MH' }],
        mst_cost_centre: [{ guid: 'cc', name: 'MH-1', parent: '', category: 'MH' }],
      },
      info: { guid: 'cmp-masters', name: 'Masters Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    }),
  );
  afterAll(() => mirrors.close());

  it('reads what the checks and the XML need, the same on either database', async () => {
    const masters = await mirrors.read(database, 'cmp-masters', readMasters);
    expect(masters.books_from).toBe('2025-04-01');
    expect([...masters.ledgers]).toEqual(expect.arrayContaining(['Acme', 'Input IGST']));
    expect(masters.ledger_details.get('Acme')).toEqual({ cost_centres_on: true, gstin: '36AAAAA0000A1Z5', gst_registration_type: 'Regular', state: 'Telangana', country: 'India' });
    expect(masters.ledger_details.get('Input IGST')?.cost_centres_on).toBe(false);
    expect(masters.cost_centres.get('MH-1')).toBe('MH');
    expect(masters.voucher_types.has('Purchase')).toBe(true);
    expect(masters.cost_categories.has('MH')).toBe(true);
  });
});
