// Jest globalTeardown: drops the scratch database postgresSetup made.

import pg from 'pg';
import { adminUrl, TEST_DATABASE } from './postgresUrl.js';

export default async function teardown() {
  const admin = new pg.Client({ connectionString: adminUrl() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
  await admin.end();
}
