/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  moduleFileExtensions: ['js', 'json'],
  clearMocks: true,
  watchman: false,
  // A scratch Postgres database for the readers' tests on Postgres (tests/helpers/).
  globalSetup: '<rootDir>/tests/helpers/postgresSetup.js',
  globalTeardown: '<rootDir>/tests/helpers/postgresTeardown.js',
};
