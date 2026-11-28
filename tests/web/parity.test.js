// Every reader, over the demo company, gives the same answer on both databases: compared as
// JSON text, so a difference in order or in a value no other test names still shows.

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readChart } from '../../src/web/chart.js';
import { readCostCategories, readCostCategory, readCostCentre, readCostCentres } from '../../src/web/costCentres.js';
import { readGroup, readGroups } from '../../src/web/group.js';
import { readLedger, readLedgers } from '../../src/web/ledger.js';
import { readCompany, readMasterObject, readMasterObjects } from '../../src/web/model.js';
import { readBalanceSheet, readCashFlow, readProfitAndLoss, readTrialBalance } from '../../src/web/reports.js';
import { readVoucher, readVoucherObjects, readVouchers, readVoucherType, readVoucherTypes } from '../../src/web/vouchers.js';
import { testMirrors } from '../helpers/mirrors.js';
import { DEMO_COMPANY_GUID, demoMirror } from '../fixtures/demoCompany.js';

const mirrors = testMirrors('parity');
beforeAll(() => mirrors.write(demoMirror()));
afterAll(() => mirrors.close());

/** @type {[string, (db: import('../../src/web/query.js').MirrorDb) => Promise<unknown>][]} */
const READS = [
  ['readCompany', (db) => readCompany(db)],
  ['readChart', (db) => readChart(db)],
  ['readGroups', (db) => readGroups(db)],
  ['readGroups by closing, descending', (db) => readGroups(db, { sort: 'closing', dir: 'desc' })],
  ['readGroup', (db) => readGroup(db, 'demo-g-current-assets')],
  ['readLedgers', (db) => readLedgers(db)],
  ['readLedgers by type', (db) => readLedgers(db, { sort: 'type' })],
  ['readLedger with bills', (db) => readLedger(db, 'demo-l-acme-logistics')],
  ['readLedger with bank lines', (db) => readLedger(db, 'demo-l-hdfc-current-a-c')],
  ['readLedger with cost centres', (db) => readLedger(db, 'demo-l-courier-charges')],
  ['readVouchers', (db) => readVouchers(db)],
  ['readVouchers by party, ascending', (db) => readVouchers(db, { sort: 'party', dir: 'asc' })],
  ['readVouchers in May', (db) => readVouchers(db, { from: '2026-05-01', to: '2026-05-31' })],
  ['readVoucher', (db) => readVoucher(db, 'demo-v-payment-1')],
  ['readVoucherObjects', (db) => readVoucherObjects(db, { page: 1, limit: 100 })],
  ['readVoucherObjects on a ledger', (db) => readVoucherObjects(db, { ledger: 'Acme Logistics', page: 1, limit: 2 })],
  ['readVoucherTypes', (db) => readVoucherTypes(db)],
  ['readVoucherType', (db) => readVoucherType(db, 'demo-vt-payment')],
  ['readCostCategories', (db) => readCostCategories(db)],
  ['readCostCategory', (db) => readCostCategory(db, 'demo-cc-primary')],
  ['readCostCentres', (db) => readCostCentres(db)],
  ['readCostCentre', (db) => readCostCentre(db, 'demo-c-mumbai')],
  ['readMasterObjects ledgers', (db) => readMasterObjects(db, 'ledgers', { page: 1, limit: 100 })],
  ['readMasterObject group', (db) => readMasterObject(db, 'groups', 'demo-g-sundry-creditors')],
  ['readTrialBalance', (db) => readTrialBalance(db, { date: '2026-06-30' })],
  ['readBalanceSheet', (db) => readBalanceSheet(db, { date: '2026-05-15' })],
  ['readProfitAndLoss', (db) => readProfitAndLoss(db, { date_from: '2026-04-01', date_to: '2026-06-30' })],
  ['readCashFlow', (db) => readCashFlow(db, { date_from: '2026-04-01', date_to: '2026-06-30' })],
];

describe('every reader on SQLite and on Postgres', () => {
  it.each(READS)('%s', async (_name, read) => {
    const on_sqlite = await mirrors.read('sqlite', DEMO_COMPANY_GUID, read);
    const on_postgres = await mirrors.read('postgres', DEMO_COMPANY_GUID, read);
    expect(on_sqlite).not.toBeNull();
    expect(JSON.stringify(on_postgres, null, 1)).toBe(JSON.stringify(on_sqlite, null, 1));
  });
});
