// The test companies on both databases. Each is written to a SQLite company file, as the pull
// writes it, and loaded from that file into the scratch Postgres under an org of its own, as
// the cloud's load does. A test then runs the same reader on either and expects the same answer.
//
// The load inserts every table's rows in reverse: Postgres keeps no order but what a query asks
// for, so a reader that leant on the file's insertion order would answer differently here.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { openSqlite, replaceMirror, withMirror } from '../../src/db/sqlite.js';
import { withOrgMirror } from '../../src/db/postgres.js';
import { POSTGRES_SCHEMA, POSTGRES_TABLES, PULL_ORDER_COLUMN, postgresColumns } from '../../src/shape/postgres.js';
import { testDatabaseUrl } from './postgresUrl.js';

/** The databases every reader test runs on. */
export const DATABASES = /** @type {const} */ (['sqlite', 'postgres']);

/** @typedef {typeof DATABASES[number]} Database */
/** @typedef {Parameters<typeof replaceMirror>[1]} Mirror */

/**
 * Copies a company file's rows into Postgres under an org, replacing the org's rows, as the
 * cloud's load does: each row's pull_order is its rowid in the file.
 * @param {pg.Pool} pool
 * @param {string} file
 * @param {string} org
 */
export async function loadIntoPostgres(pool, file, org) {
  const sqlite = openSqlite(file, { readonly: true });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const table of POSTGRES_TABLES) {
      await client.query(`DELETE FROM ${POSTGRES_SCHEMA}.${table.name} WHERE org = $1`, [org]);
      const columns = postgresColumns(table).map((c) => c.name);
      const from_file = columns.map((c) => (c === PULL_ORDER_COLUMN ? `rowid AS "${c}"` : `"${c}"`));
      const rows = sqlite.prepare(`SELECT ${from_file.join(', ')} FROM "${table.name}" ORDER BY rowid DESC`).all();
      for (const row of rows) {
        const values = [org, ...columns.map((c) => row[c])];
        await client.query(
          `INSERT INTO ${POSTGRES_SCHEMA}.${table.name} (org, ${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`,
          values,
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    sqlite.close();
  }
}

/**
 * A test file's companies, on both databases.
 * @param {string} name - for the temporary folder
 */
export function testMirrors(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `lib-tally-mirror-${name}-`));
  const pool = new pg.Pool({ connectionString: testDatabaseUrl(), max: 4 });
  /** @type {Map<string, string>} company GUID → its org in Postgres */
  const orgs = new Map();
  const orgOf = (/** @type {string} */ guid) => {
    if (!orgs.has(guid)) orgs.set(guid, `t${crypto.randomBytes(5).toString('hex')}`);
    return /** @type {string} */ (orgs.get(guid));
  };
  const fileOf = (/** @type {string} */ guid) => path.join(dir, `${guid}.db`);

  return {
    pool,
    fileOf,
    orgOf,
    /**
     * Writes a company's mirror to its file and loads it into Postgres.
     * @param {Mirror} mirror
     */
    async write(mirror) {
      const sqlite = openSqlite(fileOf(mirror.info.guid));
      replaceMirror(sqlite, mirror);
      sqlite.close();
      await loadIntoPostgres(pool, fileOf(mirror.info.guid), orgOf(mirror.info.guid));
    },
    /**
     * Runs a read on a company's mirror in one database.
     * @template T
     * @param {Database} database
     * @param {string} guid
     * @param {(db: import('../../src/web/query.js').MirrorDb) => Promise<T>} read
     */
    read(database, guid, read) {
      return database === 'sqlite' ? withMirror(fileOf(guid), read) : withOrgMirror(pool, orgOf(guid), read);
    },
    async close() {
      await pool.end();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
