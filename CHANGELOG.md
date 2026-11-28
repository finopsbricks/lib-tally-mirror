# Changelog

All notable changes to this package are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
