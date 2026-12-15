# Readers Run on SQLite and Postgres

Every reader in `src/web/` runs on both mirrors: the local SQLite file and the cloud's Postgres.
This note says how each binding works, and the rules a reader's code must keep so that both
give the same answer.

## The bindings

Every reader takes a `MirrorDb`: `{query(sql, params), get(sql, params), pull_order}`.

- **SQLite:** `withMirror(file, read)` opens a company file read-only, checks that its
  `user_version` is `MIRROR_SCHEMA_VERSION` (else `'outdated'`), and runs `read`. `pull_order` is `rowid`.
- **Postgres:** `withOrgMirror(pool, org, read)` runs `read` in one read-only transaction whose
  `search_path` is `mirror_org`: a view per table that shows only the rows of the org in the
  `mirror.org` setting. So the readers' SQL needs no org condition, and gets one snapshot. It
  turns `?` into `$n` and gives values back as SQLite does: DATE as `YYYY-MM-DD`, TIMESTAMPTZ as
  an ISO string, BOOLEAN as 1/0, JSON as text, BIGINT and NUMERIC as numbers. Text columns are
  `COLLATE "C"`, so names sort and page in SQLite's byte order. `pull_order` is a column the load
  fills from each row's rowid in the uploaded file ([the Postgres tables](postgres-tables.md)).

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
