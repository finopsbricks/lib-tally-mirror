#!/usr/bin/env node
// Generates, from src/shape/definitions.yaml and src/shape/:
//   src/shape/tables.js - MIRROR_TABLES: each table's columns and types, for code that can't read
//                         the YAML at run time (anything Next bundles)
//   sql/postgres.sql    - the cloud mirror's DDL (src/shape/postgres.js), for psql
// tests/shape/generated.test.js fails when either is out of date.
//
//   npm run gen

import fs from 'node:fs';
import { postgresSql, tablesJs } from './generated.mjs';

const write = (/** @type {string} */ file, /** @type {string} */ content) => {
  fs.writeFileSync(new URL(`../${file}`, import.meta.url), content);
  console.log(`wrote ${file}`);
};

// tables.js first: postgres.js reads it.
write('src/shape/tables.js', tablesJs());
write('sql/postgres.sql', await postgresSql());
