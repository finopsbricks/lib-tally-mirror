import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { readChart, groupType, UNGROUPED } from '../../src/web/chart.js';
import { MIRROR_TABLES } from '../../src/shape/schema.js';
import { DATABASES, testMirrors } from '../helpers/mirrors.js';

const guid = 'cmp-chart';

/** A primary group with Tally's flags for its kind. */
const primary = (name, sort_position, flags) => ({ guid: `g:${name}`, name, parent: '', reserved_name: name, sort_position, is_revenue: 0, is_deemed_positive: 0, ...flags });
const group = (name, parent) => ({ guid: `g:${name}`, name, parent, reserved_name: '', sort_position: 0 });
// Tally's sign: negative is a debit. Amounts are in rupees, as a pull carries them.
const ledger = (name, parent, opening_balance, closing_balance, flags = {}) => ({ guid: `l:${name}`, name, parent, opening_balance, closing_balance, is_revenue: 0, ...flags });

const groups = [
  primary('Capital Account#', 10, { reserved_name: 'Capital Account' }),
  primary('Current Liabilities', 30, {}),
  primary('Current Assets', 60, { is_deemed_positive: 1 }),
  // A liability Tally sorts after the assets.
  primary('Suspense A/c', 90, {}),
  primary('Sales Accounts', 230, { is_revenue: 1 }),
  primary('Indirect Expenses', 280, { is_revenue: 1, is_deemed_positive: 1 }),
  group('Sundry Creditors', 'Current Liabilities'),
  group('Payable-MSME', 'Sundry Creditors'),
  group('Recurring Payable-MSME', 'Payable-MSME'),
  group('Orphan Group', 'Gone Group'),
];

const ledgers = [
  ledger('Capital', 'Capital Account#', 1000, 1000),
  ledger('Cash', 'Current Assets', -1000, -900),
  ledger('Bank', 'Current Assets', 0, 0),
  ledger('Rent Co', 'Recurring Payable-MSME', 0, 300),
  ledger('Supplier', 'Sundry Creditors', 0, 100),
  ledger('Sales', 'Sales Accounts', 0, 800, { is_revenue: 1 }),
  ledger('Rent', 'Indirect Expenses', 0, -300, { is_revenue: 1 }),
  ledger('Profit & Loss A/c', '', 0, -500),
  ledger('Lost Ledger', 'Deleted Group', 0, 0),
  ledger('Orphan Ledger', 'Orphan Group', 0, 0),
];

const lines = [
  ['Cash', -800],
  ['Sales', 800],
  ['Rent', -300],
  ['Rent Co', 300],
  ['Cash', 700],
  ['Supplier', -700],
].map(([l, amount], i) => ({ guid: `v${i}`, ledger: l, amount, amount_forex: 0, currency: '₹' }));

const mirrors = testMirrors('chart');
afterAll(() => mirrors.close());

describe.each(DATABASES)('the chart of accounts, on %s', (database) => {
  /** Runs a reader on the test company's mirror. */
  const read = (reader, ...args) => mirrors.read(database, guid, (db) => reader(db, ...args));
  let chart;
  const find = (nodes, name) => {
    for (const n of nodes) {
      if (n.name === name) return n;
      const inner = find(n.children, name);
      if (inner) return inner;
    }
    return null;
  };

  beforeAll(async () => {
    await mirrors.write({
      tables: MIRROR_TABLES,
      rows: { mst_group: groups, mst_ledger: ledgers, trn_accounting: lines },
      info: { guid, name: 'Chart Co', books_from: '2025-04-01', last_voucher_date: '2025-04-30', alter_id_master: 1, alter_id_transaction: 1 },
      sync: { run_id: 1, synced_at: '2025-05-01T00:00:00Z', tie_out: null },
    });
    chart = await read(readChart);
  });

  it("puts primary groups together by type, in Tally's order within a type, then Profit & Loss A/c, then the ungrouped", async () => {
    expect(chart.tree.map((n) => [n.kind, n.name])).toEqual([
      ['group', 'Capital Account#'],
      ['group', 'Current Liabilities'],
      ['group', 'Suspense A/c'],
      ['group', 'Current Assets'],
      ['group', 'Sales Accounts'],
      ['group', 'Indirect Expenses'],
      ['ledger', 'Profit & Loss A/c'],
      ['ungrouped', UNGROUPED],
    ]);
  });

  it('nests groups several deep, groups before ledgers', async () => {
    const liabilities = find(chart.tree, 'Current Liabilities');
    expect(liabilities.children.map((n) => n.name)).toEqual(['Sundry Creditors']);
    expect(find(chart.tree, 'Sundry Creditors').children.map((n) => n.name)).toEqual(['Payable-MSME', 'Supplier']);
    expect(find(chart.tree, 'Recurring Payable-MSME').children.map((n) => n.name)).toEqual(['Rent Co']);
  });

  it("types every account by its primary group's nature, with Capital Account a liability, as in Tally", async () => {
    const type_of = (name) => find(chart.tree, name).type;
    expect([type_of('Capital'), type_of('Cash'), type_of('Rent Co'), type_of('Sales'), type_of('Rent')]).toEqual(['liability', 'asset', 'liability', 'income', 'expense']);
    expect(find(chart.tree, 'Rent Co').primary).toBe('Current Liabilities');
    expect(type_of('Profit & Loss A/c')).toBeNull();
  });

  it('gives null, not an empty string, where a node has no value: no parent, no primary group, no GUID, no sort position', async () => {
    expect(find(chart.tree, 'Current Liabilities')).toMatchObject({ parent: null, primary: 'Current Liabilities', sort_position: 30 });
    expect(find(chart.tree, 'Profit & Loss A/c')).toMatchObject({ parent: null, primary: null, sort_position: null });
    expect(find(chart.tree, 'Cash')).toMatchObject({ parent: 'Current Assets', sort_position: null });
    expect(chart.tree.at(-1)).toMatchObject({ kind: 'ungrouped', guid: null, parent: null, primary: null });
    expect(chart.rows.find((r) => r.name === 'Current Assets').parent).toBeNull();
  });

  it.each([
    [{ is_revenue: 1, is_deemed_positive: 1 }, 'expense'],
    [{ is_revenue: 1, is_deemed_positive: 0 }, 'income'],
    [{ is_revenue: 0, is_deemed_positive: 1 }, 'asset'],
    [{ is_revenue: 0, is_deemed_positive: 0 }, 'liability'],
  ])('groupType(%o) is %s', (flags, type) => {
    expect(groupType(flags)).toBe(type);
  });

  it('rolls ledger figures up through every group above them', async () => {
    expect(find(chart.tree, 'Current Liabilities')).toMatchObject({ opening_paise: 0, closing_paise: 40000, lines: 2, ledger_count: 2 });
    expect(find(chart.tree, 'Payable-MSME')).toMatchObject({ closing_paise: 30000, lines: 1, ledger_count: 1 });
    expect(find(chart.tree, 'Current Assets')).toMatchObject({ opening_paise: -100000, closing_paise: -90000, lines: 2, ledger_count: 2 });
  });

  it('keeps a ledger with no lines', async () => {
    expect(find(chart.tree, 'Bank')).toMatchObject({ kind: 'ledger', lines: 0, closing_paise: 0 });
  });

  it("counts, rather than drops, what has lost its group", async () => {
    const ungrouped = chart.tree.at(-1);
    expect(ungrouped.children.map((n) => n.name)).toEqual(['Orphan Group', 'Lost Ledger']);
    expect(find(ungrouped.children, 'Orphan Ledger')).toBeTruthy();
    expect([chart.group_count, chart.ledger_count, chart.ungrouped_count]).toEqual([10, 10, 2]);
  });

  it('places every group and ledger in the tree exactly once', async () => {
    const names = [];
    const walk = (n) => {
      if (n.kind !== 'ungrouped') names.push(n.name);
      n.children.forEach(walk);
    };
    chart.tree.forEach(walk);
    expect(names.sort()).toEqual([...groups.map((g) => g.name), ...ledgers.map((l) => l.name)].sort());
  });

  it('lists groups and ledgers flat, by name', async () => {
    expect(chart.rows).toHaveLength(20);
    expect(chart.rows.map((r) => r.name)).toEqual([...chart.rows.map((r) => r.name)].sort((a, b) => a.localeCompare(b)));
    expect(chart.rows.find((r) => r.name === 'Rent Co')).toEqual({ kind: 'ledger', guid: 'l:Rent Co', name: 'Rent Co', parent: 'Recurring Payable-MSME', type: 'liability', opening_paise: 0, closing_paise: 30000, lines: 1 });
    expect(chart.rows.find((r) => r.name === 'Sundry Creditors')).toMatchObject({ kind: 'group', type: 'liability', closing_paise: 40000 });
  });

  it("reports the period's profit as what keeps the closings from netting to zero", async () => {
    expect(chart.profit_paise).toBe(50000);
    expect(chart.closing_net_paise).toBe(50000);
  });

  it('returns null with no mirror', async () => {
    expect(await mirrors.read(database, 'nope', (db) => readChart(db))).toBeNull();
  });
});
