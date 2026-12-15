# Exports

The export paths are the `exports` in `package.json`. This table says what each path holds.

| Import | What |
|--------|------|
| `@fob/lib-tally-mirror/shape/schema.js` | `MIRROR_TABLES`, `MIRROR_SCHEMA_VERSION`, `COMPANY_TABLE`, `columnName`, `columnValue`, `createTableSql`, `COMPANY_TABLE_SQL` (a company file's tables) |
| `@fob/lib-tally-mirror/shape/definitions.js` | `loadDefinitions()`: `definitions.yaml` whole, with how the pull reads each column from Tally. Plain Node only (Next's bundler can't find the YAML) |
| `@fob/lib-tally-mirror/shape/postgres.js` | `postgresDdl()`, `postgresColumns(table)`, `POSTGRES_TABLES`, `POSTGRES_SCHEMA`, `ORG_SCHEMA`, `ORG_SETTING`, `PULL_ORDER_COLUMN` |
| `@fob/lib-tally-mirror/sql/postgres.sql` | the Postgres DDL, generated, for psql |
| `@fob/lib-tally-mirror/db/sqlite.js` | a company file: `replaceMirror`, `withMirror(file, read)`, `readCompanyMirror(file)`, `sqliteMirrorDb`, `openSqlite`, `readSchemaVersion` |
| `@fob/lib-tally-mirror/db/postgres.js` | an org in the cloud: `withOrgMirror(pool, org, read)`, `postgresMirrorDb`, `positionalSql` |
| `@fob/lib-tally-mirror/web/*.js` | the readers over a `MirrorDb` (`chart`, `group`, `ledger`, `vouchers`, `costCentres`, `reports`, `model`, `query`, `company`: the overview's `readCompanyMirror(db)`) and their helpers (`format`, `period`) |
| `@fob/lib-tally-mirror/api/*.js` | the API handlers (`handlers.js`) and the envelope (`envelope.js`), framework-free: `{status, body}`. See [the API](api.md) |
| `@fob/lib-tally-mirror/vouchers/*.js` | pending vouchers a line writes (tally-sync decision 0013): `proposal.js` (`validateVoucherProposal`, the typed voucher) and `checks.js` (`readMasters(db)`, `checkVoucher`, `categoryOf`) |
| `@fob/lib-tally-mirror/ledgers/*.js` | pending ledgers a line proposes (tally.finopsbricks.com decision 0002): `proposal.js` (`validateLedgerProposal`, `gstinProblem`, the typed ledger: `create` with the whole ledger, `alter` with only the fields that change) and `checks.js` (`readLedgerMasters(db)`, `checkLedger`, `ledgerBefore`) |
| `@fob/lib-tally-mirror/books.js` | which vouchers reach the books; `PROFIT_AND_LOSS`; the tie-out's types |
| `@fob/lib-tally-mirror/components/*.jsx` | the page parts (tables, trees, report parts, sidebar and its `companySections(href)` and `NavGroup`), with stories |
| `@fob/lib-tally-mirror/views/*.jsx` | the pages themselves, which both mirrors mount. See [Pages live in views/](../architecture/pages-live-in-views.md) |

## Related Notes

- [The API](api.md)
- [Readers run on SQLite and Postgres](../architecture/portable-readers.md)
