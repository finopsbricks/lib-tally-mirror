# lib-tally-mirror

`@fob/lib-tally-mirror` is the Tally mirror's shared code: the shape of its tables, the readers that answer in the [mirror spec](https://github.com/finopsbricks/tally-sync/blob/main/docs/wip/mirror-spec.md)'s data model, the API handlers over them, and the page components. Both mirrors use it, so they give the same answers:

- **the local mirror**, [tally-sync](https://github.com/finopsbricks/tally-sync): a SQLite file per company on the Tally PC
- **the cloud mirror**, tally.finopsbricks.com: the same tables in Postgres, one org per company

Private. Taken by tag, like `@alexjv89/lib-ui`:

```json
"@fob/lib-tally-mirror": "github:finopsbricks/lib-tally-mirror#v0.5.0"
```

The components need the app's `react`, `next` and `@alexjv89/lib-ui` (in `transpilePackages`, with an `@source` for each package's `src` in the app's CSS); the cloud's binding needs `pg`, an optional peer. `react`, `next` and `@alexjv89/lib-ui` aren't peer dependencies on purpose: tally-sync bundles this package into its npm tarball, and npm takes whatever a bundled package depends on, peers too, as part of the bundle, so it would install them empty.

## What's in it

| Import | What |
|--------|------|
| `@fob/lib-tally-mirror/shape/schema.js` | `MIRROR_TABLES`, `MIRROR_SCHEMA_VERSION`, `COMPANY_TABLE`, `columnName`, `columnValue`, `createTableSql`, `COMPANY_TABLE_SQL` (a company file's tables) |
| `@fob/lib-tally-mirror/shape/definitions.js` | `loadDefinitions()`: `definitions.yaml` whole, with how the pull reads each column from Tally. Plain Node only (Next's bundler can't find the YAML) |
| `@fob/lib-tally-mirror/shape/postgres.js` | `postgresDdl()`, `postgresColumns(table)`, `POSTGRES_TABLES`, `POSTGRES_SCHEMA`, `ORG_SCHEMA`, `ORG_SETTING`, `PULL_ORDER_COLUMN` |
| `@fob/lib-tally-mirror/sql/postgres.sql` | the Postgres DDL, generated, for psql |
| `@fob/lib-tally-mirror/db/sqlite.js` | a company file: `replaceMirror`, `withMirror(file, read)`, `readCompanyMirror(file)`, `sqliteMirrorDb`, `openSqlite`, `readSchemaVersion` |
| `@fob/lib-tally-mirror/db/postgres.js` | an org in the cloud: `withOrgMirror(pool, org, read)`, `postgresMirrorDb`, `positionalSql` |
| `@fob/lib-tally-mirror/web/*.js` | the readers over a `MirrorDb` (`chart`, `group`, `ledger`, `vouchers`, `costCentres`, `reports`, `model`, `query`, `company`: the overview's `readCompanyMirror(db)`) and their helpers (`format`, `period`) |
| `@fob/lib-tally-mirror/api/*.js` | the API handlers (`handlers.js`) and the envelope (`envelope.js`), framework-free: `{status, body}` |
| `@fob/lib-tally-mirror/vouchers/*.js` | pending vouchers a line writes (tally-sync decision 0013): `proposal.js` (`validateVoucherProposal`, the typed voucher) and `checks.js` (`readMasters(db)`, `checkVoucher`, `categoryOf`) |
| `@fob/lib-tally-mirror/ledgers/*.js` | pending ledgers a line proposes (tally.finopsbricks.com decision 0002): `proposal.js` (`validateLedgerProposal`, `gstinProblem`, the typed ledger: `create` with the whole ledger, `alter` with only the fields that change) and `checks.js` (`readLedgerMasters(db)`, `checkLedger`, `ledgerBefore`) |
| `@fob/lib-tally-mirror/books.js` | which vouchers reach the books; `PROFIT_AND_LOSS`; the tie-out's types |
| `@fob/lib-tally-mirror/components/*.jsx` | the page parts (tables, trees, report parts, sidebar and its `companySections(href)` and `NavGroup`), with stories |
| `@fob/lib-tally-mirror/views/*.jsx` | the pages themselves, which both mirrors mount (below) |

## The pages

`views/` holds one async server component per page: `OverviewPage`, `ChartPage`, `GroupsPage`, `GroupPage`, `LedgersPage`, `LedgerPage`, `VoucherTypesPage`, `VoucherTypePage`, `CostCategoriesPage`, `CostCategoryPage`, `CostCentresPage`, `CostCentrePage`, `VouchersPage`, `VoucherPage`, `ReportsPage`, `TrialBalancePage`, `BalanceSheetPage`, `ProfitLossPage` and `CashFlowPage`. An app's page file resolves its company, builds a `Mirror` (`views/mirror.js`) and renders the view:

```jsx
// tally-sync: src/app/companies/[guid]/ledgers/[ledger_guid]/page.jsx
export default async function Page({ params, searchParams }) {
  return <LedgerPage mirror={await companyMirror(params)} ledger_guid={(await params).ledger_guid} search={await searchParams} />;
}
```

A `Mirror` is what differs between the mirrors: `read(reader)` (the reader's answer, `null` for no such company, `'outdated'` while it can't be read), `company_href` (`/companies/<guid>` or `/orgs/<o_id>`), `crumbs` down to the company, `waiting` (the waiting state in the mirror's words; the local mirror's `WaitingForSync` when not given) and `scroll_area` (the shell scrolls an inner area, not the document). A list or report takes the URL's `search`; a detail page its object's GUID as in the URL. `OverviewPage` takes the company's `readCompanyMirror` answer and slots for each mirror's own parts (`notice`, `health`, `history`).

## The API

`api/handlers.js` has a handler per resource of a company; each mirror mounts them under its base (`/api/v1/companies/:guid` locally, `/api/v1` on the cloud), so the paths below are the same on both. Answers are `{data, as_of}`, a list adds `page_context`, errors are `{error: {code, message}}` (`envelope.js`).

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

**Pending vouchers.** A mirror that keeps pending vouchers passes them in the request (`pending`, `api/pending.js`'s `PendingVoucher`). `vouchers` then merges the approved ones Tally hasn't got into the list in date order (after Tally's of the same day), each in Tally's voucher shape with no GUID, and every voucher carries `sync_state` (`pending` or `synced`); one the agent has posted is shown as Tally's copy once the mirror holds its GUID. `vouchers/:guid` adds `sync_state`, `remote_id` and `pending_voucher`. Without `pending` both answer as before.

A path under the base that isn't a resource answers `404 NOT_FOUND` with `unknownResource()`'s body, on both mirrors.

### The views' amounts

Every amount is integer paise in **Tally's sign: a debit is negative, a credit positive**, in the views as in the objects. A page may show a figure as Dr/Cr or as a positive amount on its side; the answer doesn't.

| View | Amounts |
|------|---------|
| `chart` | each node's `opening_paise` and `closing_paise` (a group's are the sums under it); `closing_net_paise`, every ledger's closing summed; `profit_paise`, the income and expense ledgers' movement (a profit is positive) |
| `ledgers/:guid` | each entry's `amount_paise` and `running_paise`; `totals`: `opening_paise`, `debit_paise` (the posting debits, negative), `credit_paise` (positive), `closing_paise` (Tally's own). `opening + debit + credit` is the last running balance |
| `reports/trial-balance` | each node's `opening_paise` and `closing_paise`; `debit_paise`, the primary groups' debit balances summed (negative), `credit_paise` their credits (positive): `debit_paise + credit_paise` is 0 when they agree |
| `reports/balance-sheet` | each node's figures; `profit_and_loss`'s `opening_paise`, `current_paise`, `closing_paise` (a profit is positive); `liabilities_paise` (a credit, positive), `assets_paise` (a debit, negative); `difference_paise` = `liabilities_paise + assets_paise`, 0 when the sides agree |
| `reports/profit-loss` | each node's `closing_paise`, its movement in the period (income positive, expenses negative); `gross_profit_paise`, `net_profit_paise` (a profit is positive, a loss negative) |
| `reports/cash-flow` | `accounts[]`' `opening_paise` and `closing_paise`, and the totals `opening_paise` and `closing_paise`: cash and bank balances (money held is a debit, negative). `inflow_paise` and `outflow_paise`, on each group, each of its ledgers and in total, are the other side's lines on vouchers that move cash: its credits (money in, positive) and its debits (money out, negative). So `closing_paise = opening_paise - (inflow_paise + outflow_paise)` |

Counts are integers named for what they count: `lines` (posting lines), `ledger_count` (ledgers at and under a node), and the chart's `group_count`, `ledger_count`, `ungrouped_count`.

### Report trees

The chart's `tree` and the trial balance's, balance sheet's and profit and loss's node lists share one node shape: `kind` (`'group'` or `'ledger'`, and `'ungrouped'` for the node that holds what lost its group), `guid`, `name`, `parent`, `type`, `primary`, `opening_paise`, `closing_paise`, `lines`, `ledger_count`, `sort_position`, and `children` (groups in Tally's order, then ledgers by name; empty on a ledger). Cash flow isn't a tree: its `groups[]` each hold `group` (a `{guid, name}`), their flows, and `ledgers`, a list of `{ledger, inflow_paise, outflow_paise}`.

A report over a period answers `date_from` and `date_to`, as it takes them; one at a date answers `date`. Empty values are `null`, never `''`, in the API and in the page-only readers.

## The readers and their database

Every reader takes a `MirrorDb`: `{query(sql, params), get(sql, params), pull_order}`. The SQL is plain, with `?` placeholders, and names the tables unqualified.

- **SQLite:** `withMirror(file, read)` opens a company file read-only, checks its `user_version` is `MIRROR_SCHEMA_VERSION` (else `'outdated'`), and runs `read`. `pull_order` is `rowid`.
- **Postgres:** `withOrgMirror(pool, org, read)` runs `read` in one read-only transaction whose `search_path` is `mirror_org`: a view per table showing only the rows of the org in the `mirror.org` setting. So the readers' SQL needs no org condition, and gets one snapshot. It turns `?` into `$n` and gives values back as SQLite does: DATE as `YYYY-MM-DD`, TIMESTAMPTZ as an ISO string, BOOLEAN as 1/0, JSON as text, BIGINT and NUMERIC as numbers. Text columns are `COLLATE "C"`, so names sort and page in SQLite's byte order. `pull_order` is a column the load fills from each row's rowid in the uploaded file.

## The Postgres tables

`sql/postgres.sql` (from `postgresDdl()`): schema `mirror` holds a company file's tables with `org VARCHAR(12)` first and `pull_order BIGINT NOT NULL` last on every table but `company`; indexes on `(org)` and `(org, guid)`; schema `mirror_org` holds the views. A new `MIRROR_SCHEMA_VERSION` needs `DROP SCHEMA mirror CASCADE`, then the file.

A load writes, per table, `org` plus `postgresColumns(table)`, reading `rowid AS pull_order` from the file.

## Develop

Needs Node.js 22.13 or later (`node:sqlite`) and a Postgres server for the tests.

```
npm install
npm test                 # readers, parity and the API contract on SQLite and Postgres
npm run gen              # after changing definitions.yaml or src/shape: tables.js and sql/postgres.sql
npm run storybook:dev    # the components
npm run storybook:test:ci
```

The tests create and drop a scratch database, `lib_tally_mirror_test`, on the local server as the current user, or on `TEST_PG_URL` (a server URL without a database, e.g. `postgres://postgres:postgres@localhost:5432`).

### The contract suite against a running mirror

`tests/contract/mirrorApi.contract.test.js` checks the API's answers for the demo company (`tests/fixtures/demoCompany.js`). By default it calls the handlers in process, on SQLite and Postgres. Pointed at a running mirror that holds the demo company, it checks that mirror over HTTP:

| Variable | What |
|----------|------|
| `MIRROR_API_URL` | the company's API base: `http://127.0.0.1:7780/api/v1/companies/demo-traders-guid` for the local mirror, `https://<host>/api/v1` for the cloud. Unset: the handlers in process |
| `MIRROR_API_KEY`, `MIRROR_API_SECRET` | the cloud's `api-key` and `api-secret` headers; unset, none are sent |

```
MIRROR_API_URL=http://127.0.0.1:7780/api/v1/companies/demo-traders-guid npm test -- tests/contract
MIRROR_API_URL=https://<host>/api/v1 MIRROR_API_KEY=… MIRROR_API_SECRET=… npm test -- tests/contract
```

## Release

Commit on main, update `CHANGELOG.md` and `version`, tag `vX.Y.Z`, push the tag. Apps move to the new tag in their `package.json`.

## Licence

Apache-2.0. `definitions.yaml` is derived from Tally Database Loader (MIT): see [NOTICE](NOTICE).
