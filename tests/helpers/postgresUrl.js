// Where the tests' Postgres is: TEST_PG_URL, a server without a database
// (e.g. postgres://user:pw@localhost:5432), or the local server as the current user.

export const TEST_DATABASE = 'lib_tally_mirror_test';

const server = () => (process.env.TEST_PG_URL ?? 'postgres://localhost:5432').replace(/\/+$/, '');

/** The server's maintenance database, to create and drop the scratch one. */
export const adminUrl = () => `${server()}/postgres`;

/** The scratch database. */
export const testDatabaseUrl = () => `${server()}/${TEST_DATABASE}`;
