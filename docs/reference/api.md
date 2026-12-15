# The API

`src/api/handlers.js` has a handler per resource of a company. Each mirror mounts them under
its base: `/api/v1/companies/:guid` locally, `/api/v1` on the cloud. So the paths below are the
same on both.

- Answers are `{data, as_of}`. A list adds `page_context`.
- Errors are `{error: {code, message}}` (`src/api/envelope.js`).
- A path under the base that is not a resource answers `404 NOT_FOUND` with `unknownResource()`'s body, on both mirrors.

## Resources

| Resource | Parameters |
|----------|------------|
| `company` | |
| `groups`, `ledgers`, `voucher-types`, `cost-centres` | `q`: part of the name, in any case (a ledger's alias too); `parent`: the parent's exact name (a voucher type's is the type it's built on; a built-in type is its own); `page`, `limit` |
| `cost-categories` | `q`, `page`, `limit` |
| `groups/:guid`, `ledgers/:guid`, `vouchers/:guid` | |
| `chart` | |
| `vouchers` | `date_from`, `date_to` (inclusive), `voucher_type`, `ledger` (exact names), `page`, `limit` |
| `reports/trial-balance`, `reports/balance-sheet` | `date` (default today) |
| `reports/profit-loss`, `reports/cash-flow` | `date_from`, `date_to` (default the financial year to date) |

## Pending vouchers

A mirror that keeps pending vouchers passes them in the request (`pending`, `src/api/pending.js`'s
`PendingVoucher`). Then:

- `vouchers` merges the approved ones Tally hasn't got into the list in date order, after Tally's
  of the same day. Each is in Tally's voucher shape, with no GUID.
- Every voucher carries `sync_state`: `pending` or `synced`. One the agent has posted shows as
  Tally's copy once the mirror holds its GUID.
- `vouchers/:guid` adds `sync_state`, `remote_id` and `pending_voucher`.

Without `pending`, both answer as before.

## Amounts

Every amount is integer paise in **Tally's sign: a debit is negative, a credit positive**, in the
views as in the objects. A page may show a figure as Dr/Cr, or as a positive amount on its side;
the answer does not.

| View | Amounts |
|------|---------|
| `chart` | each node's `opening_paise` and `closing_paise` (a group's are the sums under it); `closing_net_paise`, every ledger's closing summed; `profit_paise`, the income and expense ledgers' movement (a profit is positive) |
| `ledgers/:guid` | each entry's `amount_paise` and `running_paise`; `totals`: `opening_paise`, `debit_paise` (the posting debits, negative), `credit_paise` (positive), `closing_paise` (Tally's own). `opening + debit + credit` is the last running balance |
| `reports/trial-balance` | each node's `opening_paise` and `closing_paise`; `debit_paise`, the primary groups' debit balances summed (negative), `credit_paise` their credits (positive): `debit_paise + credit_paise` is 0 when they agree |
| `reports/balance-sheet` | each node's figures; `profit_and_loss`'s `opening_paise`, `current_paise`, `closing_paise` (a profit is positive); `liabilities_paise` (a credit, positive), `assets_paise` (a debit, negative); `difference_paise` = `liabilities_paise + assets_paise`, 0 when the sides agree |
| `reports/profit-loss` | each node's `closing_paise`, its movement in the period (income positive, expenses negative); `gross_profit_paise`, `net_profit_paise` (a profit is positive, a loss negative) |
| `reports/cash-flow` | `accounts[]`' `opening_paise` and `closing_paise`, and the totals `opening_paise` and `closing_paise`: cash and bank balances (money held is a debit, negative). `inflow_paise` and `outflow_paise`, on each group, each of its ledgers and in total, are the other side's lines on vouchers that move cash: its credits (money in, positive) and its debits (money out, negative). So `closing_paise = opening_paise - (inflow_paise + outflow_paise)` |

Counts are integers named for what they count: `lines` (posting lines), `ledger_count` (ledgers
at and under a node), and the chart's `group_count`, `ledger_count`, `ungrouped_count`.

## Report trees

The chart's `tree` and the node lists of the trial balance, balance sheet and profit and loss
share one node shape: `kind` (`'group'` or `'ledger'`, and `'ungrouped'` for the node that holds
what lost its group), `guid`, `name`, `parent`, `type`, `primary`, `opening_paise`,
`closing_paise`, `lines`, `ledger_count`, `sort_position`, and `children` (groups in Tally's
order, then ledgers by name; empty on a ledger).

Cash flow is not a tree. Its `groups[]` each hold `group` (a `{guid, name}`), their flows, and
`ledgers`, a list of `{ledger, inflow_paise, outflow_paise}`.

A report over a period answers `date_from` and `date_to`, as it takes them. A report at a date
answers `date`. Empty values are `null`, never `''`, in the API and in the page-only readers.

## Related Notes

- [Exports](exports.md)
- [Run the contract suite](../guides/run-the-contract-suite.md)
