// @ts-check
// The books' rules the readers and tally-sync's tie-out share: which vouchers reach the books,
// and the ledger that carries the period's profit. The tie-out itself stays in tally-sync (the
// pull checks it); what it records is read back here, so its shape is typed here too.

/** Tally's reserved name for the ledger that carries the period's profit. */
export const PROFIT_AND_LOSS = 'Profit & Loss A/c';

/**
 * Base voucher types that never reach the books: Memorandum vouchers sit in their own
 * register, and Reversing Journals affect scenario reports only. $$IsAccountingVch counts
 * both as accounting vouchers, so they're left out by type.
 */
export const NON_POSTING_BASE_TYPES = ['Memorandum', 'Reversing Journal'];

/**
 * Names of the voucher types whose base type doesn't post. A built-in type is its own parent;
 * a company's own type points at the type it's built on, possibly through other custom types.
 * @param {Record<string, unknown>[]} voucher_types - mst_vouchertype rows
 * @returns {Set<string>}
 */
export function nonPostingVoucherTypes(voucher_types) {
  const parent_of = new Map(voucher_types.map((t) => [String(t.name), String(t.parent ?? '')]));
  /** @param {string} name */
  const baseOf = (name) => {
    const seen = new Set();
    let current = name;
    while (parent_of.has(current) && parent_of.get(current) !== current && parent_of.get(current) !== '' && !seen.has(current)) {
      seen.add(current);
      current = /** @type {string} */ (parent_of.get(current));
    }
    return current;
  };
  return new Set([...parent_of.keys()].filter((name) => NON_POSTING_BASE_TYPES.includes(baseOf(name))));
}

/**
 * @typedef {Object} LedgerDifference
 * @property {string} ledger
 * @property {number} ours_paise
 * @property {number} tally_paise
 */

/**
 * @typedef {Object} TieOut
 * @property {boolean} matched - every ledger except Profit & Loss A/c matched
 * @property {number} ledgers - ledgers checked
 * @property {number} vouchers_left_out - accounting vouchers of a type that doesn't post (Memorandum, Reversing Journal)
 * @property {LedgerDifference[]} differences
 * @property {{ours_paise: number, tally_paise: number, matched: boolean}|null} profit_and_loss
 *   Tally's Profit & Loss A/c closing also carries the period's profit and the change in stock.
 *   Stock isn't synced, so this ledger is reported apart and doesn't decide `matched`.
 */
