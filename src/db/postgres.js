// @ts-check
// The cloud mirror's way into one org's company: the readers' MirrorDb over Postgres
// (node-postgres, `pg`), reading the tables of sql/postgres.sql. The readers' SQL is written
// for a company file, so this makes Postgres answer it as SQLite would:
//
//   - one org only: each read runs in a read-only transaction whose search_path is schema
//     mirror_org, a view per table showing the rows of the org named by the mirror.org setting
//     (shape/postgres.js). The readers' unqualified table names resolve to those views, so no
//     reader adds an org condition, and none can leave one out. The transaction also gives the
//     read one snapshot: a load committing meanwhile isn't seen half way.
//   - `?` placeholders become $1, $2, …
//   - values come back as SQLite gives them: DATE as 'YYYY-MM-DD', TIMESTAMPTZ as an ISO string
//     (toISOString), BOOLEAN as 1/0, JSON as its text, BIGINT and NUMERIC (counts, sums,
//     paise) as numbers. Paise stay well inside Number's 2^53.
//   - the pull's order is the `pull_order` column, which the load fills from the file's rowid.
//   - one query at a time on the client, in the order the readers ask.
//   - text sorts in byte order because its columns are COLLATE "C".
//
// It needs no import of `pg`: it takes the app's pool, or anything with the same
// connect/query/release.

import { ORG_SCHEMA, ORG_SETTING, PULL_ORDER_COLUMN } from '../shape/postgres.js';

/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */

/**
 * The part of a pg client the binding uses.
 * @typedef {Object} PgClient
 * @property {(config: {text: string, values?: unknown[], types?: {getTypeParser: (oid: number) => (value: string) => unknown}}) => Promise<{rows: Record<string, any>[]}>} query
 */

/** @typedef {PgClient & {release: () => void}} PgPoolClient */
/** @typedef {{connect: () => Promise<PgPoolClient>}} PgPool */

/** Type OIDs with the parsers that make them read as a company file's values. */
const PARSERS = {
  16: (/** @type {string} */ v) => (v === 't' ? 1 : 0), // BOOLEAN
  20: Number, // BIGINT, count(*)
  21: Number, // SMALLINT
  23: Number, // INTEGER
  700: Number, // REAL
  701: Number, // DOUBLE PRECISION
  1700: Number, // NUMERIC, sum(bigint)
  1082: (/** @type {string} */ v) => v, // DATE
  1184: (/** @type {string} */ v) => new Date(v).toISOString(), // TIMESTAMPTZ
};
const TYPES = { getTypeParser: (/** @type {number} */ oid) => PARSERS[oid] ?? ((/** @type {string} */ v) => v) };

/**
 * The readers' SQL with Postgres placeholders: each `?` outside a quoted string or name becomes
 * $1, $2, … in order.
 * @param {string} sql
 * @returns {string}
 */
export function positionalSql(sql) {
  let n = 0;
  let quote = '';
  let out = '';
  for (const ch of sql) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === '?') {
      out += `$${++n}`;
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * A MirrorDb over a client already scoped to one org (as withOrgMirror scopes it).
 * @param {PgClient} client
 * @returns {MirrorDb}
 */
export function postgresMirrorDb(client) {
  // One query at a time: the readers start several at once (Promise.all), and a pg client
  // queues them only until pg 9.
  let last = Promise.resolve();
  const query = (/** @type {string} */ sql, /** @type {unknown[]} */ params = []) => {
    const run = last.then(() => client.query({ text: positionalSql(sql), values: params, types: TYPES }));
    last = run.then(() => undefined, () => undefined);
    return run.then((result) => result.rows);
  };
  return {
    query,
    get: async (sql, params = []) => (await query(sql, params))[0] ?? null,
    pull_order: PULL_ORDER_COLUMN,
  };
}

/**
 * Runs `read` on an org's company, in one read-only transaction that sees only that org's rows.
 * @template T
 * @param {PgPool} pool
 * @param {string} org - the org's id, as the load wrote it in `org`
 * @param {(db: MirrorDb) => Promise<T>} read
 * @returns {Promise<T|null>} null when the org has no company loaded yet
 */
export async function withOrgMirror(pool, org, read) {
  const client = await pool.connect();
  try {
    await client.query({ text: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' });
    await client.query({ text: 'SELECT set_config($1, $2, true), set_config($3, $4, true)', values: ['search_path', ORG_SCHEMA, ORG_SETTING, org] });
    const db = postgresMirrorDb(client);
    const result = (await db.get('SELECT guid FROM company')) ? await read(db) : null;
    await client.query({ text: 'COMMIT' });
    return result;
  } catch (err) {
    await client.query({ text: 'ROLLBACK' }).catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
