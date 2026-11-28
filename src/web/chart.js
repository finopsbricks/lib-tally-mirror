// @ts-check
// A company's chart of accounts: mst_group and mst_ledger joined into the tree Tally keeps them
// in. Groups are branches and ledgers leaves; a group's figures are the sums of everything under
// it, since mst_group holds no balances. Read-only, for the pages.

import { PROFIT_AND_LOSS } from '../books.js';

/**
 * Tally's four natures of group. Tally has no equity: Capital Account is a liability-side group,
 * and the chart follows Tally.
 * @typedef {'asset'|'liability'|'income'|'expense'} AccountType
 */

/** The order of types in the tree: the Balance Sheet as Tally lays it out, then the P&L. */
export const TYPE_ORDER = /** @type {AccountType[]} */ (['liability', 'asset', 'income', 'expense']);

/** The node that holds ledgers and groups whose parent group isn't in the mirror. */
export const UNGROUPED = 'Ungrouped';

/**
 * @typedef {Object} ChartNode
 * @property {'group'|'ledger'|'ungrouped'} kind
 * @property {string|null} guid - Tally's GUID; null for the ungrouped node
 * @property {string} name
 * @property {string|null} parent - the parent group's name, as Tally has it; null for a primary group and Profit & Loss A/c
 * @property {AccountType|null} type - from the primary group; null for Profit & Loss A/c and the ungrouped
 * @property {string|null} primary - the primary group's name; null when there is none
 * @property {number} opening_paise - Tally's sign: negative is a debit
 * @property {number} closing_paise
 * @property {number} lines - trn_accounting rows
 * @property {number} ledger_count - ledgers at and under this node (1 for a ledger)
 * @property {number|null} sort_position - Tally's order of groups; null for a ledger and the ungrouped node
 * @property {ChartNode[]} children - groups in Tally's order, then ledgers by name
 */

/**
 * @typedef {Object} ChartRow - one group or ledger in the flat list, without its children
 * @property {'group'|'ledger'} kind
 * @property {string} guid
 * @property {string} name
 * @property {string|null} parent - null for a primary group and Profit & Loss A/c
 * @property {AccountType|null} type
 * @property {number} opening_paise
 * @property {number} closing_paise
 * @property {number} lines
 */

/**
 * @typedef {Object} Chart
 * @property {ChartNode[]} tree - primary groups by type (TYPE_ORDER), in Tally's order within a type,
 *   then Profit & Loss A/c, then Ungrouped if any
 * @property {ChartRow[]} rows - every group and ledger, by name
 * @property {number} group_count
 * @property {number} ledger_count
 * @property {number} ungrouped_count - groups and ledgers whose parent group isn't in the mirror, under the ungrouped node
 * @property {number} closing_net_paise - every ledger's closing, summed. Not zero: Profit &
 *   Loss A/c's closing carries the period's profit, which the income and expense ledgers carry too.
 * @property {number} profit_paise - the period's profit: the income and expense ledgers' movement
 *   (closing less opening). Any part of closing_net_paise it doesn't explain is the change in stock.
 */

/**
 * The type of every account under a primary group: the nature Tally's two flags give it.
 * @param {Record<string, unknown>} group - the primary group's mst_group row
 * @returns {AccountType}
 */
export function groupType(group) {
  if (group.is_revenue) return group.is_deemed_positive ? 'expense' : 'income';
  return group.is_deemed_positive ? 'asset' : 'liability';
}

/**
 * @param {Partial<ChartNode> & {kind: ChartNode['kind'], name: string}} fields
 * @returns {ChartNode}
 */
const node = (fields) => ({ guid: null, parent: null, type: null, primary: null, opening_paise: 0, closing_paise: 0, lines: 0, ledger_count: 0, sort_position: null, children: [], ...fields });

/**
 * Sets each node's type and primary group from the top down, then sums figures from the bottom up.
 * @param {ChartNode} current
 * @param {AccountType|null} type
 * @param {string|null} primary
 */
function settle(current, type, primary) {
  current.type = type;
  current.primary = primary;
  if (current.kind === 'ledger') return;
  for (const child of current.children) {
    settle(child, type, primary);
    current.opening_paise += child.opening_paise;
    current.closing_paise += child.closing_paise;
    current.lines += child.lines;
    current.ledger_count += child.ledger_count;
  }
  current.children.sort((a, b) => {
    if ((a.kind === 'ledger') !== (b.kind === 'ledger')) return a.kind === 'ledger' ? 1 : -1;
    return (a.sort_position ?? 0) - (b.sort_position ?? 0) || a.name.localeCompare(b.name);
  });
}

/**
 * Builds the chart from a mirror's rows.
 * @param {Object} rows
 * @param {Record<string, unknown>[]} rows.groups - mst_group rows
 * @param {Record<string, unknown>[]} rows.ledgers - mst_ledger rows
 * @param {Map<string, number>} rows.lines - trn_accounting rows per ledger name
 * @returns {Chart}
 */
export function buildChart({ groups, ledgers, lines }) {
  /** @type {Map<string, ChartNode>} */
  const group_nodes = new Map();
  for (const group of groups) {
    const name = String(group.name);
    group_nodes.set(name, node({ kind: 'group', guid: String(group.guid), name, parent: group.parent ? String(group.parent) : null, sort_position: Number(group.sort_position ?? 0) }));
  }
  const ungrouped = node({ kind: 'ungrouped', name: UNGROUPED });
  /** @type {ChartNode[]} */
  const primaries = [];
  /** @type {ChartNode[]} */
  const top_ledgers = [];

  for (const group_node of group_nodes.values()) {
    if (!group_node.parent) primaries.push(group_node);
    else (group_nodes.get(group_node.parent) ?? ungrouped).children.push(group_node);
  }
  /** @type {ChartNode[]} */
  const ledger_nodes = ledgers.map((ledger) => {
    const name = String(ledger.name);
    return node({
      kind: 'ledger',
      guid: String(ledger.guid),
      name,
      parent: ledger.parent ? String(ledger.parent) : null,
      opening_paise: Number(ledger.opening_balance_paise ?? 0),
      closing_paise: Number(ledger.closing_balance_paise ?? 0),
      lines: lines.get(name) ?? 0,
      ledger_count: 1,
    });
  });
  for (const ledger of ledger_nodes) {
    const group = ledger.parent === null ? undefined : group_nodes.get(ledger.parent);
    if (group) group.children.push(ledger);
    else if (ledger.name === PROFIT_AND_LOSS && !ledger.parent) top_ledgers.push(ledger);
    else ungrouped.children.push(ledger);
  }

  const group_rows = new Map(groups.map((g) => [String(g.name), g]));
  for (const primary of primaries) settle(primary, groupType(/** @type {Record<string, unknown>} */ (group_rows.get(primary.name))), primary.name);
  settle(ungrouped, null, null);
  const type_rank = (/** @type {ChartNode} */ n) => TYPE_ORDER.indexOf(/** @type {AccountType} */ (n.type));
  primaries.sort((a, b) => type_rank(a) - type_rank(b) || (a.sort_position ?? 0) - (b.sort_position ?? 0) || a.name.localeCompare(b.name));
  const tree = [...primaries, ...top_ledgers, ...(ungrouped.children.length ? [ungrouped] : [])];

  /** @type {ChartRow[]} */
  const rows = [...group_nodes.values(), ...ledger_nodes]
    .map(({ kind, guid, name, parent, type, opening_paise, closing_paise, lines: line_count }) => ({ kind: /** @type {'group'|'ledger'} */ (kind), guid: /** @type {string} */ (guid), name, parent, type, opening_paise, closing_paise, lines: line_count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const revenue = new Set(ledgers.filter((l) => l.is_revenue).map((l) => String(l.name)));
  return {
    tree,
    rows,
    group_count: group_nodes.size,
    ledger_count: ledger_nodes.length,
    ungrouped_count: ungrouped.children.length,
    closing_net_paise: ledger_nodes.reduce((sum, l) => sum + l.closing_paise, 0),
    profit_paise: ledger_nodes.filter((l) => revenue.has(l.name)).reduce((sum, l) => sum + l.closing_paise - l.opening_paise, 0),
  };
}

/**
 * A company's chart of accounts, read from its mirror.
 * @param {import('./query.js').MirrorDb} db
 * @returns {Promise<Chart>}
 */
export async function readChart(db) {
  const [groups, ledgers, counts] = await Promise.all([
    db.query('SELECT guid, name, parent, is_revenue, is_deemed_positive, sort_position FROM mst_group'),
    db.query('SELECT guid, name, parent, is_revenue, opening_balance_paise, closing_balance_paise FROM mst_ledger'),
    db.query('SELECT ledger, count(*) AS n FROM trn_accounting GROUP BY ledger'),
  ]);
  return buildChart({ groups, ledgers, lines: new Map(counts.map((c) => [String(c.ledger), Number(c.n)])) });
}
