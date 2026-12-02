import { describe, it, expect } from '@jest/globals';
import { categoryOf, checkVoucher } from '../../src/vouchers/checks.js';
import { mastersForPurchases, purchaseInvoice } from './fixtures.js';

describe('checkVoucher', () => {
  it('passes a balanced voucher whose masters are all in the mirror', () => {
    expect(checkVoucher(purchaseInvoice(), mastersForPurchases())).toEqual([]);
  });

  it('finds debits and credits that differ, in rupees', () => {
    const voucher = purchaseInvoice();
    voucher.ledger_entries[4].amount_paise = 9000;
    expect(checkVoucher(voucher, mastersForPurchases())).toEqual([{ code: 'UNBALANCED', message: 'Debits (1,180.00) and credits (1,170.00) differ by 10.00' }]);
  });

  it('names each ledger, voucher type and cost centre missing from Tally', () => {
    const voucher = purchaseInvoice({ voucher_type: 'Expenses' });
    voucher.ledger_entries[1].ledger = 'Legal Fees';
    voucher.ledger_entries[1].cost_centre_allocations = [{ cost_centre: 'Branch', amount_paise: -100000 }];
    expect(checkVoucher(voucher, mastersForPurchases()).map((p) => p.message)).toEqual([
      'Voucher type "Expenses" is not in Tally',
      'Ledger "Legal Fees" is not in Tally',
      'Cost centre "Branch" is not in Tally',
    ]);
  });

  it("finds allocations that don't add up to their line", () => {
    const voucher = purchaseInvoice();
    voucher.ledger_entries[0].bill_allocations[0].amount_paise = 118000;
    expect(checkVoucher(voucher, mastersForPurchases())).toEqual([{ code: 'ALLOCATIONS_DONT_ADD_UP', message: 'Line 1 (Acme Supplies): its bill allocations total 1,180.00, the line is 1,080.00' }]);
  });

  it('refuses a date before the books begin', () => {
    expect(checkVoucher(purchaseInvoice({ date: '2025-03-31' }), mastersForPurchases())).toEqual([{ code: 'DATE_BEFORE_BOOKS', message: "2025-03-31 is before the company's books begin (2025-04-01)" }]);
  });

  it('needs the party ledger on one of the lines', () => {
    const problems = checkVoucher(purchaseInvoice({ party_ledger: 'Cash' }), mastersForPurchases());
    expect(problems).toEqual([{ code: 'PARTY_NOT_ON_A_LINE', message: 'The party ledger "Cash" is not on any line' }]);
  });

  it('cannot pass anything before the company has synced', () => {
    expect(checkVoucher(purchaseInvoice(), null)).toEqual([expect.objectContaining({ code: 'MIRROR_NOT_READY' })]);
  });

  it("finds a cost centre named under a category it isn't in", () => {
    const voucher = purchaseInvoice();
    voucher.ledger_entries[1].cost_centre_allocations[0].category = 'Projects';
    const masters = mastersForPurchases();
    masters.cost_categories.add('Projects');
    expect(checkVoucher(voucher, masters)).toEqual([{ code: 'COST_CENTRE_NOT_IN_CATEGORY', message: 'Cost centre "Head Office" is in the category "Primary Cost Category", not "Projects"' }]);
  });
});

describe("checkVoucher, the voucher's own cost centre", () => {
  it('must be in Tally', () => {
    expect(checkVoucher(/** @type {any} */ (purchaseInvoice({ cost_centre: 'Nowhere' })), /** @type {any} */ (mastersForPurchases()))).toEqual([{ code: 'COST_CENTRE_MISSING', message: 'Cost centre "Nowhere" is not in Tally' }]);
  });
});

describe('categoryOf', () => {
  it("takes the category given, else the cost centre's own, else Tally's primary one", () => {
    const masters = mastersForPurchases();
    masters.cost_centres.set('Site 7', 'Sites');
    expect(categoryOf({ cost_centre: 'Site 7', category: 'Other' }, masters)).toBe('Other');
    expect(categoryOf({ cost_centre: 'Site 7' }, masters)).toBe('Sites');
    expect(categoryOf({ cost_centre: 'Nowhere' }, masters)).toBe('Primary Cost Category');
  });
});
