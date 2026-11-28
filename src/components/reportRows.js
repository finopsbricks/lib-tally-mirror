// @ts-check
// A report's ChartNodes as ReportTree rows: each figure on the side its column is, each name
// linking to its group or ledger page. No 'use client': the server pages build the rows.

import { ledgerHref } from './ledgerCells.jsx';

/** @typedef {import('../web/chart.js').ChartNode} ChartNode */
/** @typedef {import('./ReportTree.jsx').ReportRow} ReportRow */

/**
 * A group's page (as GroupsTable's groupHref, which a server page can't call from a client module).
 * @param {string} company_href `/companies/<guid>`
 * @param {string} group_guid
 */
export const groupHref = (company_href, group_guid) => `${company_href}/groups/${encodeURIComponent(group_guid)}`;

/**
 * A node's page: a group's or a ledger's; none for the ungrouped node.
 * @param {ChartNode} node
 * @param {string} company_href
 */
const hrefOf = (node, company_href) => {
  if (!node.guid) return undefined;
  return node.kind === 'ledger' ? ledgerHref(company_href, node.guid) : groupHref(company_href, node.guid);
};

/**
 * Nodes as rows, each with the amounts `figures` gives its closing.
 * @param {ChartNode[]} nodes
 * @param {string} company_href
 * @param {(closing_paise: number) => (number|null)[]} figures
 * @returns {ReportRow[]}
 */
export function reportRows(nodes, company_href, figures) {
  return nodes.map((node) => ({
    key: `${node.kind}:${node.name}`,
    name: node.name,
    href: hrefOf(node, company_href),
    amounts: figures(node.closing_paise),
    children: reportRows(node.children, company_href, figures),
  }));
}

/**
 * A balance (Tally's sign: negative is a debit) in a Dr and a Cr column, the other blank.
 * @param {number} paise
 * @returns {(number|null)[]}
 */
export const drCrFigures = (paise) => [paise < 0 ? 0 - paise : null, paise > 0 ? paise : null];

/** A credit-side figure (liabilities, income) as one amount: a credit is positive. */
export const creditFigure = (/** @type {number} */ paise) => [paise];

/** A debit-side figure (assets, expenses) as one amount: a debit is positive. */
export const debitFigure = (/** @type {number} */ paise) => [0 - paise];
