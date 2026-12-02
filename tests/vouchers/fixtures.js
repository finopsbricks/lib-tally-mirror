// A purchase invoice as a line writes it, and the masters it needs.

/**
 * A supplier's invoice for 1,000.00 of professional fees, GST 18% (CGST and SGST 9% each),
 * TDS 10%: party credit 1,080.00, TDS 100.00, against 1,180.00 of debits.
 * @param {Record<string, unknown>} [overrides]
 */
export function purchaseInvoice(overrides = {}) {
  return {
    date: '2025-04-10',
    voucher_type: 'Purchase',
    reference_number: 'ACME/25-26/0042',
    reference_date: '2025-04-08',
    narration: 'Professional fees for April',
    party_ledger: 'Acme Supplies',
    ledger_entries: [
      { ledger: 'Acme Supplies', amount_paise: 108000, bill_allocations: [{ name: 'ACME/25-26/0042', bill_type: 'New Ref', amount_paise: 108000, credit_period_days: 30 }] },
      { ledger: 'Professional Fees', amount_paise: -100000, cost_centre_allocations: [{ cost_centre: 'Head Office', amount_paise: -100000 }] },
      { ledger: 'Input CGST 9%', amount_paise: -9000 },
      { ledger: 'Input SGST 9%', amount_paise: -9000 },
      { ledger: 'TDS Payable 194J', amount_paise: 10000 },
    ],
    ...overrides,
  };
}

/** The masters the checks read, for a company that can take it. */
export function mastersForPurchases() {
  return {
    books_from: '2025-04-01',
    synced_at: '2025-04-11T00:00:00.000Z',
    ledgers: new Set(['Cash', 'Sales', 'Capital', 'Acme Supplies', 'Professional Fees', 'Input CGST 9%', 'Input SGST 9%', 'TDS Payable 194J']),
    voucher_types: new Set(['Journal', 'Purchase']),
    cost_centres: new Map([['Head Office', 'Primary Cost Category'], ['Site 7', 'Sites']]),
    cost_categories: new Set(['Primary Cost Category', 'Sites']),
  };
}
