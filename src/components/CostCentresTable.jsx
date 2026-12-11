'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import { CostCategoryLink, CostCentreLink } from './costCentreCells.jsx';
import { drCr, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');
const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

/** @typedef {import('../web/costCentres.js').CostCentreRow} CostCentreRow */
/**
 * Cost centres: name, category, parent, allocations and their net amount as a Dr and a Cr
 * column (posting vouchers only), every name a link.
 *
 * - The cost centre list passes `total` and `page_size`: one page from the server, sorted
 *   through the URL's `sort_by` and `sort_order` (lib-ui DataTable server mode), by name A–Z
 *   when the URL has no sort. Dr and Cr both sort by the net amount, each with its own side's
 *   largest first when descending.
 * - A cost category's page passes every centre in it and `show_category={false}`; the table
 *   sorts in the browser.
 *
 * On phones the amount doesn't fit beside the name, so each centre is a card with its amount
 * as "50,000.00 Dr" (design-standards foundations/responsive › Wide tables become cards).
 * @param {{rows: CostCentreRow[], company_href: string, total?: number, page_size?: number, show_category?: boolean, label?: string}} props
 */
export default function CostCentresTable({ rows, company_href, total, page_size, show_category = true, label = 'Cost centres' }) {
  const is_mobile = useIsMobile();
  const server = total !== undefined;
  // The list always has a Parent column; a category's page drops it when no centre in it has one.
  const show_parent = server || rows.some((r) => r.parent);

  if (is_mobile) {
    return (
      <div className="flex flex-col gap-2">
        <ul aria-label={label} className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.guid} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <CostCentreLink centre={r} company_href={company_href} className="line-clamp-2 min-w-0 font-medium" />
                <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{r.allocations ? formatMoney(r.amount_paise) || '0.00' : ''}</span>
              </div>
              <div className="text-muted-foreground">
                {show_category && r.category && (
                  <>
                    <CostCategoryLink category={r.category} company_href={company_href} />
                    {' · '}
                  </>
                )}
                {r.parent && (
                  <>
                    Under <CostCentreLink centre={r.parent} company_href={company_href} />
                    {' · '}
                  </>
                )}
                {`${COUNT.format(r.allocations)} ${r.allocations === 1 ? 'allocation' : 'allocations'}`}
              </div>
            </li>
          ))}
        </ul>
        {server && <Pagination total={total} pageSize={page_size} />}
      </div>
    );
  }

  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      size: 260,
      cell: ({ row }) => <CostCentreLink centre={row.original} company_href={company_href} />,
      meta: { cellClassName: 'min-w-40' },
    },
    show_category && {
      id: 'category',
      accessorFn: (/** @type {CostCentreRow} */ r) => r.category?.name ?? '',
      header: 'Category',
      size: 200,
      cell: ({ row }) => (row.original.category ? <CostCategoryLink category={row.original.category} company_href={company_href} /> : ''),
    },
    show_parent && {
      id: 'parent',
      accessorFn: (/** @type {CostCentreRow} */ r) => r.parent?.name ?? '',
      header: 'Parent',
      size: 200,
      cell: ({ row }) => (row.original.parent ? <CostCentreLink centre={row.original.parent} company_href={company_href} /> : ''),
    },
    { accessorKey: 'allocations', header: 'Allocations', size: 110, cell: ({ row }) => COUNT.format(row.original.allocations), meta: NUMERIC },
    {
      id: 'dr',
      // Descending on Dr puts the largest debit (the most negative amount) first.
      accessorFn: (/** @type {CostCentreRow} */ r) => -r.amount_paise,
      header: 'Dr',
      size: 150,
      cell: ({ row }) => drCr(row.original.amount_paise).dr,
      meta: NUMERIC,
    },
    {
      id: 'cr',
      accessorFn: (/** @type {CostCentreRow} */ r) => r.amount_paise,
      header: 'Cr',
      size: 150,
      cell: ({ row }) => drCr(row.original.amount_paise).cr,
      meta: NUMERIC,
    },
  ].filter(Boolean);

  return (
    <DataTable
      columns={columns}
      data={rows}
      mode={server ? 'server' : 'client'}
      total={total}
      pageSize={server ? page_size : rows.length || 1}
      hidePagination={!server}
      size="md"
      // lib-ui's resize handle is a focusable separator without aria-valuenow (axe aria-required-attr).
      enableColumnResizing={false}
      getRowId={(/** @type {CostCentreRow} */ r) => r.guid}
      initialState={{ sorting: [{ id: 'name', desc: false }] }}
    />
  );
}
