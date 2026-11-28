// Writes tests/fixtures/views.json: what the readers answer for the demo company, as the views'
// stories hand it to them (a story can't open a company file in the browser). Run after
// changing a reader or the demo company: node scripts/gen-view-fixtures.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSqlite, replaceMirror, withMirror } from '../src/db/sqlite.js';
import { readCompanyMirror } from '../src/web/company.js';
import { readLedger, readLedgers } from '../src/web/ledger.js';
import { readTrialBalance } from '../src/web/reports.js';
import { demoMirror } from '../tests/fixtures/demoCompany.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-tally-mirror-views-'));
const file = path.join(dir, 'demo.db');
const sqlite = openSqlite(file);
replaceMirror(sqlite, demoMirror());
sqlite.close();

const fixtures = await withMirror(file, async (db) => {
  const ledgers = await readLedgers(db, { q: '', type: '', group: '', sort: 'name', dir: 'asc', page: 1 });
  // The ledger with the most lines: a party with bills, entries over several months.
  const busiest = [...ledgers.rows].sort((a, b) => Number(b.lines ?? 0) - Number(a.lines ?? 0))[0];
  return {
    company: await readCompanyMirror(db),
    ledgers,
    ledger_guid: busiest.guid,
    ledger: await readLedger(db, busiest.guid, { page: 1 }),
    trial_balance: await readTrialBalance(db, { date: '2026-06-30' }),
  };
});
fs.rmSync(dir, { recursive: true, force: true });
fs.writeFileSync(new URL('../tests/fixtures/views.json', import.meta.url), `${JSON.stringify(fixtures, null, 1)}\n`);
console.log('tests/fixtures/views.json:', Object.keys(fixtures).join(', '));
