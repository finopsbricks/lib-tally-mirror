import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { checkLedger, ledgerBefore, readLedgerMasters } from '../../src/ledgers/checks.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const koolPack = { gstin: '02AKOPM3010A1Z\\', pan: 'AKOPM3010A', gst_registration_type: 'Regular', mailing_state: 'Himachal Pradesh', mailing_country: 'India', mailing_pincode: '', mailing_address: '', mailing_name: 'KOOL PACK', email: '', mobile: '' };

/** Masters as readLedgerMasters gives them. */
const masters = () => ({
  groups: new Set(['Sundry Creditors', 'Project Payables - Msme']),
  ledgers: new Map([
    ['g-kool', { guid: 'g-kool', fields: { name: 'KOOL PACK ALLIED INDUSTRIES', parent: 'Project Payables - Msme', ...koolPack, mailing_pincode: null, mailing_address: null, email: null, mobile: null, is_bill_wise: true, is_cost_centres_on: false } }],
    ['g-acme', { guid: 'g-acme', fields: { name: 'Acme', parent: 'Sundry Creditors', pan: null, gstin: null } }],
  ]),
});

describe('checkLedger', () => {
  it('passes a new ledger under a group Tally has, named as no ledger is', () => {
    expect(checkLedger({ action: 'create', ledger: { name: 'New Vendor', parent: 'Sundry Creditors' } }, masters())).toEqual([]);
  });

  it("finds a group Tally hasn't, and a name a ledger has already, whatever its case", () => {
    expect(checkLedger({ action: 'create', ledger: { name: 'ACME', parent: 'Creditors' } }, masters())).toEqual([
      { code: 'GROUP_MISSING', message: 'Group "Creditors" is not in Tally' },
      { code: 'LEDGER_NAME_TAKEN', message: 'Tally has a ledger named "Acme" already' },
    ]);
  });

  it('passes the correction of a ledger Tally has, and finds one it has not', () => {
    const fix = { action: 'alter', ledger_guid: 'g-kool', ledger: { gstin: '02AKOPM3010A1Z0' } };
    expect(checkLedger(fix, masters(), ledgerBefore(fix, masters()))).toEqual([]);
    expect(checkLedger({ ...fix, ledger_guid: 'g-gone' }, masters())).toEqual([{ code: 'LEDGER_MISSING', message: 'No ledger in Tally has the GUID g-gone' }]);
  });

  it('lets an alter keep its own name, but not take another ledger’s', () => {
    expect(checkLedger({ action: 'alter', ledger_guid: 'g-acme', ledger: { name: 'acme' } }, masters())).toEqual([]);
    expect(checkLedger({ action: 'alter', ledger_guid: 'g-acme', ledger: { name: 'Kool Pack Allied Industries' } }, masters())[0].code).toBe('LEDGER_NAME_TAKEN');
  });

  it('finds that Tally moved on since the change was proposed', () => {
    const fix = { action: 'alter', ledger_guid: 'g-kool', ledger: { gstin: '02AKOPM3010A1Z0' } };
    expect(checkLedger(fix, masters(), { gstin: '02AKOPM3010A1Z9' })).toEqual([
      { code: 'CHANGED_IN_TALLY', message: 'Tally\'s ledger "KOOL PACK ALLIED INDUSTRIES" changed since this was proposed: gstin was "02AKOPM3010A1Z9", is "02AKOPM3010A1Z\\\\"' },
    ]);
  });

  it("finds a GSTIN that doesn't carry the PAN the ledger has in Tally", () => {
    expect(checkLedger({ action: 'alter', ledger_guid: 'g-kool', ledger: { gstin: '27AAPFU0939F1ZV' } }, masters())).toEqual([
      { code: 'GSTIN_PAN_MISMATCH', message: "The GSTIN 27AAPFU0939F1ZV carries the PAN AAPFU0939F, but the ledger's PAN is AKOPM3010A" },
    ]);
  });

  it('checks nothing against a mirror with no sync yet', () => {
    expect(checkLedger({ action: 'create', ledger: { name: 'x', parent: 'y' } }, null)).toEqual([{ code: 'MIRROR_NOT_READY', message: "This company's mirror has no sync yet, so nothing can be checked against it" }]);
  });
});

describe('ledgerBefore', () => {
  it("gives the fields an alter changes as the mirror has them, null for a ledger it hasn't", () => {
    expect(ledgerBefore({ action: 'alter', ledger_guid: 'g-kool', ledger: { gstin: 'x', email: 'a@b.in' } }, masters())).toEqual({ gstin: '02AKOPM3010A1Z\\', email: null });
    expect(ledgerBefore({ action: 'alter', ledger_guid: 'g-gone', ledger: { gstin: 'x' } }, masters())).toBeNull();
  });
});

describe.each(DATABASES)('readLedgerMasters, on %s', (database) => {
  const mirrors = testMirrors(`ledger-masters-${database}`);
  beforeAll(() =>
    mirrors.write({
      tables: MIRROR_TABLES,
      rows: {
        mst_group: [{ guid: 'gr1', name: 'Project Payables - Msme', parent: 'Sundry Creditors' }, { guid: 'gr2', name: 'Sundry Creditors', parent: '' }],
        mst_ledger: [{ guid: 'g-kool', name: 'KOOL PACK ALLIED INDUSTRIES', parent: 'Project Payables - Msme', ...koolPack, is_bill_wise: 1, is_cost_centres_on: 0 }],
      },
      info: { guid: 'cmp-ledgers', name: 'Ledgers Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    }),
  );
  afterAll(() => mirrors.close());

  it('reads the groups by name and each ledger by GUID in a proposal’s terms, the same on either database', async () => {
    const read = await mirrors.read(database, 'cmp-ledgers', readLedgerMasters);
    expect([...read.groups].sort()).toEqual(['Project Payables - Msme', 'Sundry Creditors']);
    expect(read.ledgers.get('g-kool')).toEqual({
      guid: 'g-kool',
      fields: { name: 'KOOL PACK ALLIED INDUSTRIES', parent: 'Project Payables - Msme', ...koolPack, mailing_pincode: null, mailing_address: null, email: null, mobile: null, is_bill_wise: true, is_cost_centres_on: false },
    });
  });
});
