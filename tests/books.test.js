import { describe, it, expect } from '@jest/globals';
import { nonPostingVoucherTypes } from '../src/books.js';

describe('vouchers that do not post', () => {
  const voucher_types = [
    { name: 'Journal', parent: 'Journal' },
    { name: 'Memorandum', parent: 'Memorandum' },
    { name: 'Provisional Entry', parent: 'Memorandum' },
    { name: 'Provisional (Sales)', parent: 'Provisional Entry' },
    { name: 'Reversing Journal', parent: 'Reversing Journal' },
    { name: 'Expenses', parent: 'Purchase' },
  ];

  it('finds types built on Memorandum or Reversing Journal, through custom types', () => {
    expect([...nonPostingVoucherTypes(voucher_types)].sort()).toEqual(['Memorandum', 'Provisional (Sales)', 'Provisional Entry', 'Reversing Journal']);
  });
});
