import { describe, it, expect } from '@jest/globals';
import fs from 'node:fs';
import { postgresSql, tablesJs } from '../../scripts/generated.mjs';

const read = (/** @type {string} */ file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

describe('the generated files', () => {
  it('are up to date with definitions.yaml and src/shape (npm run gen)', async () => {
    expect(read('src/shape/tables.js')).toBe(tablesJs());
    expect(read('sql/postgres.sql')).toBe(await postgresSql());
  });
});
