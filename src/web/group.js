// @ts-check
// Groups for the pages: the list, and one group with what's under it, as Tally's Group
// Summary shows it. A group holds no balance of its own: its figures are the chart's sums.

import { readChart, TYPE_ORDER } from './chart.js';
import { formatGroup } from './model.js';
import { matches, needleOf, pageOf, sortRows } from './query.js';

/** @typedef {import('./query.js').Ref} Ref */
/** @typedef {import('./query.js').MirrorDb} MirrorDb */
/** @typedef {import('./chart.js').ChartNode} ChartNode */

/**
 * Every node in the tree, with the path of groups above it.
 * @param {ChartNode[]} tree
 * @returns {Map<string, {node: ChartNode, path: Ref[]}>} by GUID
 */
function indexTree(tree) {
  /** @type {Map<string, {node: ChartNode, path: Ref[]}>} */
  const index = new Map();
  /** @param {ChartNode} node @param {Ref[]} path */
  const walk = (node, path) => {
    if (node.guid) index.set(node.guid, { node, path });
    const below = node.kind === 'group' ? [...path, { guid: node.guid, name: node.name }] : path;
    for (const child of node.children) walk(child, below);
  };
  for (const node of tree) walk(node, []);
  return index;
}

/**
 * @typedef {Object} GroupView
 * @property {import('./model.js').Group} group
 * @property {Ref[]} path - the groups above it, primary group first; empty for a primary group
 * @property {ChartNode} node - the group with its rolled-up figures and everything under it
 */

/**
 * One group by GUID.
 * @param {MirrorDb} db
 * @param {string} group_guid
 * @returns {Promise<GroupView|null>}
 */
export async function readGroup(db, group_guid) {
  const group = await db.get('SELECT * FROM mst_group WHERE guid = ?', [group_guid]);
  if (!group) return null;
  const found = indexTree((await readChart(db)).tree).get(group_guid);
  if (!found) return null;
  return { group: formatGroup(group), path: found.path, node: found.node };
}

/**
 * @typedef {Object} GroupListRow
 * @property {string} guid
 * @property {string} name
 * @property {Ref|null} parent - null for a primary group
 * @property {import('./chart.js').AccountType|null} type
 * @property {number} closing_paise - rolled up from the ledgers under it
 * @property {number} ledger_count - ledgers anywhere under it
 * @property {number} lines
 */

/** Columns the group list sorts by. */
export const GROUP_SORTS = /** @type {const} */ (['name', 'parent', 'type', 'closing', 'ledgers', 'lines']);

/**
 * The company's groups, filtered, sorted and paged.
 * @param {MirrorDb} db
 * @param {{q?: string, type?: string, group?: string, sort?: string, dir?: string, page?: number}} [options]
 *   group: a group's GUID, matching the groups anywhere under it
 * @returns {Promise<{rows: GroupListRow[], total: number, page: number, page_size: number, groups: Ref[]}>}
 */
export async function readGroups(db, { q = '', type = '', group = '', sort = 'name', dir = 'asc', page = 1 } = {}) {
  const index = indexTree((await readChart(db)).tree);
  const needle = needleOf(q);
  /** @type {GroupListRow[]} */
  const rows = [...index.values()]
    .filter(({ node }) => node.kind === 'group')
    .filter(({ node }) => !type || node.type === type)
    .filter(({ path }) => !group || path.some((g) => g.guid === group))
    .filter(({ node }) => matches(needle, node.name))
    .map(({ node, path }) => ({
      guid: node.guid,
      name: node.name,
      parent: path.at(-1) ?? null,
      type: node.type,
      closing_paise: node.closing_paise,
      ledger_count: node.ledger_count,
      lines: node.lines,
    }));
  sortRows(
    rows,
    {
      name: (a, b) => a.name.localeCompare(b.name),
      parent: (a, b) => (a.parent?.name ?? '').localeCompare(b.parent?.name ?? ''),
      type: (a, b) => TYPE_ORDER.indexOf(/** @type {any} */ (a.type)) - TYPE_ORDER.indexOf(/** @type {any} */ (b.type)),
      closing: (a, b) => a.closing_paise - b.closing_paise,
      ledgers: (a, b) => a.ledger_count - b.ledger_count,
      lines: (a, b) => a.lines - b.lines,
    },
    sort,
    dir,
    (a, b) => a.name.localeCompare(b.name),
  );
  const groups = [...index.values()].filter(({ node }) => node.kind === 'group').map(({ node }) => ({ guid: node.guid, name: node.name }));
  return { ...pageOf(rows, page), groups: groups.sort((a, b) => a.name.localeCompare(b.name)) };
}
