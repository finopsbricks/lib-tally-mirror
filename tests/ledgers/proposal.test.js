import { describe, it, expect } from '@jest/globals';
import { gstinProblem, validateLedgerProposal } from '../../src/ledgers/proposal.js';

/** A new vendor's ledger, as VL-CT2 drafts one from an invoice. */
const create = (ledger = {}) => ({
  action: 'create',
  ledger: { name: "OMJEE'S CINE WORLD", parent: 'Distributor Payable-Other', pan: 'AKOPM3010A', gstin: '02AKOPM3010A1Z0', gst_registration_type: 'Regular', mailing_state: 'Himachal Pradesh', mailing_country: 'India', mailing_pincode: '176001', is_bill_wise: true, ...ledger },
});

describe('validateLedgerProposal', () => {
  it('finds nothing wrong with a whole new ledger or a one-field correction', () => {
    expect(validateLedgerProposal(create())).toEqual([]);
    expect(validateLedgerProposal({ action: 'alter', ledger_guid: 'g-1', ledger: { gstin: '02AKOPM3010A1Z0' } })).toEqual([]);
  });

  it('refuses a field it would not send to Tally, rather than dropping it', () => {
    expect(validateLedgerProposal(create({ opening_balance_paise: 100, bank_ifsc: 'X' }))).toEqual([
      'ledger.opening_balance_paise is not a field we can send to Tally',
      'ledger.bank_ifsc is not a field we can send to Tally',
    ]);
    expect(validateLedgerProposal({ ...create(), before: {} })).toEqual(['before is not a field of a ledger proposal']);
  });

  it('needs a name and a group for a new ledger, and no GUID', () => {
    expect(validateLedgerProposal({ action: 'create', ledger_guid: 'g-1', ledger: { gstin: null } })).toEqual([
      'ledger_guid is for alter only: a new ledger has none yet',
      'ledger.name is needed for a new ledger',
      'ledger.parent is needed for a new ledger',
    ]);
  });

  it('needs the GUID of the ledger an alter changes, and something to change', () => {
    expect(validateLedgerProposal({ action: 'alter', ledger: {} })).toEqual(['ledger_guid must be the GUID of the ledger it changes', 'ledger must name at least one field to change']);
    expect(validateLedgerProposal({ action: 'rename', ledger: { name: 'x' } })).toEqual(['action must be one of create, alter']);
  });

  it('lets an alter clear a field, but not the name or the group', () => {
    expect(validateLedgerProposal({ action: 'alter', ledger_guid: 'g-1', ledger: { email: null, name: null } })).toEqual(['ledger.name must be the name, not empty']);
  });

  it('refuses a mistyped GSTIN, as KOOL PACK has in Tally', () => {
    expect(validateLedgerProposal(create({ gstin: '02AKOPM3010A1Z\\' }))).toEqual([
      'ledger.gstin must be 15 characters: a state code, the PAN, an entity number, Z and a check character',
    ]);
  });

  it("refuses a GSTIN whose PAN isn't the ledger's PAN", () => {
    expect(validateLedgerProposal(create({ pan: 'AKOPM3011A' }))).toEqual(['ledger.gstin carries the PAN AKOPM3010A, not ledger.pan AKOPM3011A']);
  });

  it('takes booleans as booleans and a PAN as a PAN', () => {
    expect(validateLedgerProposal(create({ is_bill_wise: 'Yes', pan: 'akopm3010a', gstin: null }))).toEqual([
      'ledger.pan must be 10 characters: five letters, four digits, a letter',
      'ledger.is_bill_wise must be true or false',
    ]);
  });
});

describe('gstinProblem', () => {
  it.each([['02AKOPM3010A1Z0'], ['27AAPFU0939F1ZV'], ['29AAGCB7383J1Z4']])('passes %s', (gstin) => {
    expect(gstinProblem(gstin)).toBeNull();
  });

  it('finds a state code that is none, and a check character that is wrong', () => {
    expect(gstinProblem('42AKOPM3010A1Z0')).toBe('has no such state code (42)');
    expect(gstinProblem('02AKOPM3010A1Z1')).toBe('has the wrong check character (1): mistyped?');
  });
});
