# Readers Run on SQLite and Postgres

Every reader in `src/web/` runs on both mirrors: the local SQLite file and the cloud's Postgres.
The README's "The readers and their database" says how each `MirrorDb` binding works. This note
gives the rules a reader's code must keep so that both give the same answer.

## Rules

- Write plain SQL: `?` placeholders and unqualified table names.
- Use no SQLite-only functions.
- Use no date before year 1. A range with no start begins at `0001-01-01`
  (`BEFORE_EVERYTHING` in `src/web/reports.js`).
- Where Tally's order matters, order by `db.pull_order`. Postgres gives rows in no order but the
  one a query asks for.

## Tests

Every reader test runs on both databases, through `tests/helpers/mirrors.js`. The Postgres load
inserts each table's rows in reverse, so a reader that relies on insertion order fails there.
