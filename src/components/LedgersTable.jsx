'use client';
// @ts-check

import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import { LedgerLink } from './ledgerCells.jsx';
import { GroupLink } from './GroupsTable.jsx';
import { accountTypeLabel, drCr, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');
const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

/** @typedef {import('../web/ledger.js').LedgerListRow} LedgerListRow */

/**
 * The ledger list, one page from the server (design-standards DataTable, T2 Server): a header
 * click sorts through the URL's `sort_by` and `sort_order`, which the page hands to
 * `readLedgers`, so the order holds across pages. By name A–Z when the URL has no sort.
 * Closing Dr and Closing Cr both sort by the closing balance, each with its own side's
 * largest first when descending. GSTIN doesn't sort.
 *
 * On phones the table's key value (the closing) doesn't fit beside the name, so each ledger is
 * a card in the same order (design-standards foundations/responsive › Wide tables become cards).
 * @param {{rows: LedgerListRow[], total: number, page_size: number, company_href: string}} props
 */
export default function LedgersTable({ rows, total, page_size, company_href }) {
  const is_mobile = useIsMobile();

  if (is_mobile) {
    return (
      <div className="flex flex-col gap-2">
        <ul aria-label="Ledgers" className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.guid} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <LedgerLink ledger={r} company_href={company_href} className="line-clamp-2 min-w-0 font-medium" />
                <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(r.closing_paise)}</span>
              </div>
              <div className="text-muted-foreground">
                {[r.group?.name, r.type && accountTypeLabel(r.type), `${COUNT.format(r.lines)} ${r.lines === 1 ? 'line' : 'lines'}`, r.gstin && `GSTIN ${r.gstin}`]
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
      size: 320,
      cell: ({ row }) => <LedgerLink ledger={row.original} company_href={company_href} />,
    },
    {
      id: 'group',
      accessorFn: (/** @type {LedgerListRow} */ r) => r.group?.name ?? '',
      header: 'Group',
      size: 220,
      cell: ({ row }) => (row.original.group ? <GroupLink group={row.original.group} company_href={company_href} /> : ''),
    },
    { accessorKey: 'type', header: 'Type', size: 110, cell: ({ row }) => accountTypeLabel(row.original.type) },
    {
      id: 'closing_dr',
      accessorFn: (/** @type {LedgerListRow} */ r) => r.closing_paise,
      header: 'Closing Dr',
      size: 150,
      cell: ({ row }) => drCr(row.original.closing_paise).dr,
      meta: NUMERIC,
    },
    {
      id: 'closing_cr',
      accessorFn: (/** @type {LedgerListRow} */ r) => r.closing_paise,
      header: 'Closing Cr',
      size: 150,
      cell: ({ row }) => drCr(row.original.closing_paise).cr,
      meta: NUMERIC,
    },
    { accessorKey: 'lines', header: 'Lines', size: 90, cell: ({ row }) => COUNT.format(row.original.lines), meta: NUMERIC },
    { accessorKey: 'gstin', header: 'GSTIN', size: 170, enableSorting: false, meta: { cellClassName: 'whitespace-nowrap' } },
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
      getRowId={(/** @type {LedgerListRow} */ r) => r.guid}
      initialState={{ sorting: [{ id: 'name', desc: false }] }}
    />
  );
}
