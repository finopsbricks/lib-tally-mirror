import { describe, it, expect } from '@jest/globals';
import { validateVoucherProposal } from '../../src/vouchers/proposal.js';
import { purchaseInvoice } from './fixtures.js';

describe('validateVoucherProposal', () => {
  it('finds nothing wrong with a well-formed voucher', () => {
    expect(validateVoucherProposal(purchaseInvoice())).toEqual([]);
  });

  it('refuses a field it would not send to Tally, rather than dropping it', () => {
    const errors = validateVoucherProposal(purchaseInvoice({ gst_rate: 18 }));
    expect(errors).toEqual(['content.gst_rate is not a field we can send to Tally']);
  });

  it('refuses amounts in rupees, fractions of a paisa and zero lines', () => {
    const voucher = purchaseInvoice();
    voucher.ledger_entries[1].amount_paise = -1000.5;
    voucher.ledger_entries[2].amount_paise = 0;
    expect(validateVoucherProposal(voucher)).toEqual([
      'content.ledger_entries[1].amount_paise must be a whole number of paise, not zero',
      'content.ledger_entries[2].amount_paise must be a whole number of paise, not zero',
    ]);
  });

  it('takes the fields Citara books a purchase with, and refuses an invoice with no party', () => {
    expect(validateVoucherProposal(purchaseInvoice({ voucher_number: 'X/1', cost_centre: 'Site 7', place_of_supply: 'Uttar Pradesh', entry_mode: 'accounting_invoice' }))).toEqual([]);
    expect(validateVoucherProposal(purchaseInvoice({ entry_mode: 'item_invoice' }))).toEqual(['content.entry_mode must be one of accounting_invoice, as_voucher']);
    expect(validateVoucherProposal(purchaseInvoice({ party_ledger: null, entry_mode: 'accounting_invoice' }))).toEqual(['content.entry_mode accounting_invoice needs a party_ledger']);
  });

  it('refuses a date that is not a real ISO date', () => {
    expect(validateVoucherProposal(purchaseInvoice({ date: '2025-02-30' }))).toEqual(['content.date must be an ISO date (yyyy-mm-dd)']);
  });

  it('needs a bill name except on account', () => {
    const voucher = purchaseInvoice();
    voucher.ledger_entries[0].bill_allocations = [{ name: null, bill_type: 'New Ref', amount_paise: 108000 }];
    expect(validateVoucherProposal(voucher)).toEqual(['content.ledger_entries[0].bill_allocations[0].name must name the bill (null only for On Account)']);
    voucher.ledger_entries[0].bill_allocations = [{ name: null, bill_type: 'On Account', amount_paise: 108000 }];
    expect(validateVoucherProposal(voucher)).toEqual([]);
  });

  it('needs at least two lines', () => {
    expect(validateVoucherProposal(purchaseInvoice({ ledger_entries: [] }))).toEqual(['content.ledger_entries must list at least two lines']);
  });
});
