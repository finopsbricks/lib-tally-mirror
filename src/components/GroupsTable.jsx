'use client';
// @ts-check

import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import TextLink from './TextLink.jsx';
import { accountTypeLabel, drCr, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');
const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };
// A group holds no balance of its own: its closing is the sum of the ledgers under it, so it
// is muted, as in the chart's tree (tally-sync docs/architecture/local-mirror.md, The UI).
const ROLLED_UP = { ...NUMERIC, cellClassName: `${NUMERIC.cellClassName} text-muted-foreground` };

/** @typedef {import('../web/group.js').GroupListRow} GroupListRow */

/**
 * A group's page.
 * @param {string} company_href `/companies/<guid>`
 * @param {string} group_guid
 */
export const groupHref = (company_href, group_guid) => `${company_href}/groups/${encodeURIComponent(group_guid)}`;

/**
 * A group's name as a link to its page; plain text when the mirror has no such group.
 * @param {{group: {guid: string, name: string}, company_href: string, className?: string}} props
 */
export function GroupLink({ group, company_href, className }) {
  if (!group.guid) return <span className={className}>{group.name}</span>;
  return (
    <TextLink href={groupHref(company_href, group.guid)} className={className}>
      {group.name}
    </TextLink>
  );
}

/**
 * The group list, one page from the server, in the same pattern as the ledger list
 * (LedgersTable): lib-ui DataTable in server mode, the sort in the URL's `sort_by` and
 * `sort_order`, applied by `readGroups` before paging. By name A–Z when the URL has no sort.
 *
 * On phones each group is a card: its name and rolled-up closing, then its parent, type,
 * ledgers and lines (design-standards foundations/responsive › Wide tables become cards).
 * @param {{rows: GroupListRow[], total: number, page_size: number, company_href: string}} props
 */
export default function GroupsTable({ rows, total, page_size, company_href }) {
  const is_mobile = useIsMobile();

  if (is_mobile) {
    return (
      <div className="flex flex-col gap-2">
        <ul aria-label="Groups" className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.guid} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <GroupLink group={r} company_href={company_href} className="line-clamp-2 min-w-0 font-medium" />
                <span className="shrink-0 whitespace-nowrap text-right tabular-nums text-muted-foreground">{formatMoney(r.closing_paise)}</span>
              </div>
              <div className="text-muted-foreground">
                {[
                  r.parent ? `in ${r.parent.name}` : 'Primary group',
                  r.type && accountTypeLabel(r.type),
                  `${COUNT.format(r.ledger_count)} ${r.ledger_count === 1 ? 'ledger' : 'ledgers'}`,
                  `${COUNT.format(r.lines)} ${r.lines === 1 ? 'line' : 'lines'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </li>
          ))}
        </ul>
        <Pagination total={total} pageSize={page_size} />
      </div>
    );
  }

  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      size: 300,
      cell: ({ row }) => <GroupLink group={row.original} company_href={company_href} className="font-medium" />,
    },
    {
      id: 'parent',
      accessorFn: (/** @type {GroupListRow} */ r) => r.parent?.name ?? '',
      header: 'Parent',
      size: 240,
      cell: ({ row }) => (row.original.parent ? <GroupLink group={row.original.parent} company_href={company_href} /> : <span className="text-muted-foreground">Primary</span>),
    },
    { accessorKey: 'type', header: 'Type', size: 110, cell: ({ row }) => accountTypeLabel(row.original.type) },
    {
      id: 'closing_dr',
      accessorFn: (/** @type {GroupListRow} */ r) => r.closing_paise,
      header: 'Closing Dr',
      size: 150,
      cell: ({ row }) => drCr(row.original.closing_paise).dr,
      meta: ROLLED_UP,
    },
    {
      id: 'closing_cr',
      accessorFn: (/** @type {GroupListRow} */ r) => r.closing_paise,
      header: 'Closing Cr',
      size: 150,
      cell: ({ row }) => drCr(row.original.closing_paise).cr,
      meta: ROLLED_UP,
    },
    { id: 'ledgers', accessorKey: 'ledger_count', header: 'Ledgers', size: 90, cell: ({ row }) => COUNT.format(row.original.ledger_count), meta: NUMERIC },
    { accessorKey: 'lines', header: 'Lines', size: 90, cell: ({ row }) => COUNT.format(row.original.lines), meta: NUMERIC },
  ];

  return (
    <DataTable
      columns={columns}
      data={rows}
      mode="server"
      total={total}
      pageSize={page_size}
      size="md"
      // lib-ui's resize handle is a focusable separator without aria-valuenow (axe aria-required-attr).
      enableColumnResizing={false}
      getRowId={(/** @type {GroupListRow} */ r) => r.guid}
      initialState={{ sorting: [{ id: 'name', desc: false }] }}
    />
  );
}
