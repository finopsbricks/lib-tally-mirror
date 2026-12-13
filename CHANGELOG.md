# Changelog

All notable changes to this package are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.8.0] - 2026-12-13

No shape change: `MIRROR_SCHEMA_VERSION` stays 6.

### Added

- `ledgers/proposal.js`: the typed ledger a line proposes for Tally (tally.finopsbricks.com decision 0002), `create` (the whole ledger: name and parent at least) or `alter` (a ledger's GUID and only the fields that change), and `validateLedgerProposal`. Its fields are mst_ledger's: name, parent, mailing details, PAN, GSTIN, registration type, bill-wise, cost centres, email, mobile; any other is refused. `gstinProblem` checks a GSTIN's form: its pattern, state code and check character.
- `ledgers/checks.js`: the checks on a pending ledger against a company's mirror, for the cloud and the agent alike. `readLedgerMasters(db)` reads the groups and ledgers from either database; `checkLedger` finds a missing group (`GROUP_MISSING`), a name another ledger has, whatever its case (`LEDGER_NAME_TAKEN`), an alter's missing ledger (`LEDGER_MISSING`), a ledger Tally changed since the alter was proposed (`CHANGED_IN_TALLY`, against `ledgerBefore`'s values) and a GSTIN without the ledger's PAN (`GSTIN_PAN_MISMATCH`).

## [0.7.0] - 2026-12-12

No shape change: `MIRROR_SCHEMA_VERSION` stays 6.

### Changed

- The components import lib-ui as `@alexjv89/lib-ui` (its npm name from 0.17.0), not `@fob/lib-ui`. An app that renders them needs `@alexjv89/lib-ui` 0.17.0 or later; an app that uses only the readers and API handlers is unaffected.

## [0.6.0] - 2026-12-03

No shape change: `MIRROR_SCHEMA_VERSION` stays 6. Answers without pending vouchers are as before.

### Added

- `vouchers/proposal.js` and `vouchers/checks.js`: the typed voucher a line writes as pending (tally-sync decision 0013), its validation, and the checks against a company's mirror (`readMasters(db)` reads what they need from either database), moved from tally-sync's outbox so the cloud runs the same checks.
- `api/pending.js`: pending vouchers in the voucher reads. `listVouchers` and `getVoucher` take `pending` in the request; given, the list merges the approved vouchers Tally hasn't got in date order and every voucher carries `sync_state`.
- `readVoucherObjects` takes an `offset` that replaces the page's, and a `limit` of 0 counts without reading.

## [0.5.0] - 2026-11-29

Answers change (the mirror spec's open items). No shape change: `MIRROR_SCHEMA_VERSION` stays 6. The pages look as they did: their presentation adapts to the new signs.

### Changed

- Profit and loss and cash flow answer `date_from` and `date_to` (were `from` and `to`), as their parameters. `readProfitAndLoss` and `readCashFlow` take `{date_from, date_to}`.
- Every view's amounts are in Tally's sign (a debit is negative), as the objects' are (README, "The views' amounts"):
  - cash flow: `accounts[].opening_paise` and `closing_paise`, and the totals `opening_paise` and `closing_paise`, are cash and bank balances in Tally's sign (money held is negative; was positive). `outflow_paise` (each group, ledger and the total) is the other side's debits, negative (was positive); `inflow_paise` stays positive. `closing_paise = opening_paise - (inflow_paise + outflow_paise)`.
  - balance sheet: `assets_paise` is negative (was positive); `liabilities_paise` stays positive; `difference_paise` is `liabilities_paise + assets_paise` (same value as before).
  - trial balance: `debit_paise` is negative (was positive); `debit_paise + credit_paise` is 0 when it agrees.
  - a ledger's `totals.debit_paise` (`ledgers/:guid`, `readLedger`) is negative (was positive).
- One shape for report trees: a node's count of ledgers is `ledger_count` (was `ledgers`), on the chart's, trial balance's, balance sheet's and P&L's nodes and on the groups list's rows; the chart's `counts: {groups, ledgers, ungrouped}` is `group_count`, `ledger_count`, `ungrouped_count`. Ledgers sit in `children` beside groups, told apart by `kind`, as before. Cash flow's `groups[].ledgers` stays a list.
- Page-only readers give `null` for an empty value, not `''`: the day book's `date`, `voucher_number` and `narration`; the ledger list's `gstin`; a voucher type row's `numbering_method`; a cost centre's allocations' `date` and `voucher_number`. `textOf` moved to `web/query.js`.

### Added

- `notReady()` in `api/envelope.js`: `503 MIRROR_NOT_READY`, "This company's mirror has no sync yet.", so both mirrors answer a company with no sync in the same words.

## [0.4.0] - 2026-11-28

No shape change: `MIRROR_SCHEMA_VERSION` stays 6.

### Added

- The pages themselves, in `views/`: one async server component per page (`OverviewPage`, `ChartPage`, `GroupsPage`, `GroupPage`, `LedgersPage`, `LedgerPage`, `VoucherTypesPage`, `VoucherTypePage`, `CostCategoriesPage`, `CostCategoryPage`, `CostCentresPage`, `CostCentrePage`, `VouchersPage`, `VoucherPage`, `ReportsPage`, `TrialBalancePage`, `BalanceSheetPage`, `ProfitLossPage`, `CashFlowPage`), moved from tally-sync's page files so the local and cloud mirrors mount the same pages. Each takes a `Mirror` (`views/mirror.js`: `read`, `company_href`, `crumbs`, `waiting`, `scroll_area`), the URL's `search` and, on a detail page, its object's GUID. `OverviewPage` has the overview's shared part (header, tie-out, masters and transactions) with slots for each mirror's own (`notice`, `health`, `history`), and exports `TieOut` and `ObjectCounts`.
- `readCompanyMirror(db, tables?)` in `web/company.js`: the company, its tie-out and its tables' sizes over a `MirrorDb`, so the cloud reads it too. `db/sqlite.js`'s `readCompanyMirror(file)` is it over a file, every table counted.
- `companySections(href)` and `NavGroup` are exported from `components/AppSidebar.jsx`, for the cloud's sidebar.
- `WaitingForSync` takes `title` and `message` for a mirror's own words, and `plural` ("the ledgers show").
- `MainContainer` takes `scroll_area`: for a shell that holds the page to the viewport (the cloud's), the area under the breadcrumb bar scrolls.
- Stories for the views (a list, a detail page, a report and the overview) at phone and desktop widths, from the demo company's answers (`tests/fixtures/views.json`, `scripts/gen-view-fixtures.mjs`).

### Fixed

- `formatDate` writes the months out instead of asking `Intl`: Safari's `en-IN` writes September as "Sep", Node's "Sept", so a ledger's entries on an iPhone (formatted in a client component) failed to hydrate (React #418) whenever a September date was on the page. It writes what the server wrote before ("15 Sept 2025").
- Two `@ts-check` errors: `costCentreCells.jsx`'s `CostCategoryRow` type, `model.js`'s `formatLedger` cast.

## [0.3.0] - 2026-11-28

Shape change: `MIRROR_SCHEMA_VERSION` 6. A company file at version 5 is resynced in full; the cloud's mirror schema is recreated (`DROP SCHEMA mirror CASCADE`, then `sql/postgres.sql`).

### Changed

- `trn_cost_centre` has a `category` column, between `ledger` and `cost_centre`: the cost category Tally stored the allocation under. The pull walks `Voucher.AllLedgerEntries.CategoryAllocations.CostCentreAllocations` (was `Voucher.AllLedgerEntries.CostCentreAllocations`) and reads `..Category`, the category allocation the cost centre sits in. It is Tally's own record on the voucher, not the cost centre master's category, and the two can differ: on Citara, 2 of 6,966 allocations name another category than their cost centre's master.
- A cost-centre allocation's `category` in a voucher's ledger entries is that column (was always `null`).

## [0.2.0] - 2026-11-28

Answers change: the views and objects follow the spec's conventions (snake_case, ISO dates, paise, `null` for no value).

### Changed

- A report's own date is `date`, not `as_of`, which is only the envelope's (when the data was synced): `reports/trial-balance?date=` and `reports/balance-sheet?date=` (was `?as_of=`), and their answers' `date` (was `as_of`). `readTrialBalance` and `readBalanceSheet` take `{date}`; `reportPeriod` gives `date`; `PeriodPicker` takes `date` and submits `?date=`. A bad date answers `date expects a date in YYYY-MM-DD form`.
- A ledger entry's `amount_forex_paise` is `null` on a rupee entry (currency `₹`): Tally's forex value of a rupee amount is the amount itself, and the loader stores 0 where Tally gives none. A foreign-currency entry keeps its forex amount. `BASE_CURRENCY` in `web/model.js`.
- A ledger's `bill_credit_period` is `null` when Tally has none (its `$$Number` gives 0).
- The chart's and reports' nodes: `parent` `null` for a primary group and Profit & Loss A/c (was `''`); `primary` `null` when there is none (was `''`); `guid` `null` on the ungrouped node (was `''`); `sort_position` `null` on a ledger and the ungrouped node (was `0`). The chart's `rows`: `parent` `null` likewise.
- The reports' `books_from` is `null` when the company has none (was `''`); the balance sheet's `profit_and_loss.guid` is `null` when there is no Profit & Loss A/c (was `''`); a cash-flow group's or ledger's `guid` is `null` when it isn't in the masters (was `''`).
- A ledger's entries (`ledgers/:guid`, `readLedgerEntries`): `date`, `voucher_type`, `voucher_number` and `narration` are `null` when empty (were `''`); on the ledger page, an entry's bank `transaction_type` and `instrument_number` likewise.
- A `Ref`'s `guid` is `null` when its name isn't among the masters (was `''`): `refsOf`, a ledger page's particulars, cost-centre totals and list groups, a cost centre's ledger.

### Added

- Master lists take filters: `q`, part of the name in any case (a ledger's alias too), on every master list; `parent`, the parent's exact name, on `groups`, `ledgers`, `voucher-types` (the type it's built on) and `cost-centres`. `readMasterObjects` takes `{q, parent}`.
- `unknownResource()` in `api/envelope.js`: `404 NOT_FOUND`, "No such resource", for a path under the API that isn't a resource, so both mirrors answer it alike.
- The contract suite asks for the company at `/company`, as for every other resource (the local mirror serves it at `/api/v1/companies/:guid/company` from tally-sync's next release), and checks the filters and an unknown resource. README lists the API's resources and parameters, and the suite's variables.
- `nonPostingVoucherTypes`' test (`tests/books.test.js`), from tally-sync.
- The demo company's rupee entries store Tally's forex value as the real pull does (the amount itself), and a test has a dollar entry.

## [0.1.1] - 2026-11-28

### Changed

- `next`, `react` and `@fob/lib-ui` are no longer peer dependencies; `pg` stays an optional one. tally-sync bundles this package into its npm tarball, and npm counts whatever a bundled package depends on, peers included, as part of the bundle: it then installed empty `next` and `react` folders. The components still need the app's `react`, `next` and `@fob/lib-ui` (see README).

## [0.1.0] - 2026-11-28

### Added

- The mirror's shape, moved from tally-sync (`8f5e285`): `definitions.yaml`, `MIRROR_TABLES` generated from it, `MIRROR_SCHEMA_VERSION` 5, `columnName`, `columnValue`, the company table, and the DDL for a company file (SQLite) and for the cloud (Postgres, `sql/postgres.sql`: schema `mirror`, `org` on every table, `pull_order`, text `COLLATE "C"`, and a per-org view of each table in schema `mirror_org`).
- The readers (`src/web/`), the books' rules (`src/books.js`), the API handlers (`src/api/`) and the page components with their stories (`src/components/`), from tally-sync.
- Two `MirrorDb` bindings: `db/sqlite.js` (a company file: `replaceMirror`, `withMirror` with its version check, `readCompanyMirror`) and `db/postgres.js` (`withOrgMirror`: one org's rows in one read-only transaction, `?` to `$n`, values as SQLite gives them).
- The readers' tests, a parity test of every reader and the API's contract tests, each on SQLite and on Postgres.

### Changed (from tally-sync's copy)

- The readers order by the binding's `db.pull_order`, not a fixed `rowid`, and also by it within a line (allocations) and for a ledger's opening bills.
- The reports' "before everything" date is `0001-01-01`: Postgres has no year 0.
