// Jest globalSetup: a scratch Postgres database with the package's DDL (sql/postgres.sql), for
// every test file to load its companies into, each under its own org. TEST_PG_URL names the
// server (default: the local one, as the current user); the database is created and dropped.

import fs from 'node:fs';
import pg from 'pg';
import { adminUrl, TEST_DATABASE, testDatabaseUrl } from './postgresUrl.js';

export default async function setup() {
  const admin = new pg.Client({ connectionString: adminUrl() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE}`);
  await admin.query(`CREATE DATABASE ${TEST_DATABASE}`);
  await admin.end();
  const db = new pg.Client({ connectionString: testDatabaseUrl() });
  await db.connect();
  await db.query(fs.readFileSync(new URL('../../sql/postgres.sql', import.meta.url), 'utf8'));
  await db.end();
}
