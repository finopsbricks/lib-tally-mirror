'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import { CostCategoryLink, allocatesText } from './costCentreCells.jsx';

const COUNT = new Intl.NumberFormat('en-IN');
const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

/** @typedef {import('../web/costCentres.js').CostCategoryRow} CostCategoryRow */

/**
 * The company's cost categories, all on one page (a few dozen at most): name, cost centres,
 * allocations, and which lines allocate to it. Sorted on the server through the URL's
 * `sort_by` and `sort_order` (lib-ui DataTable server mode) by name, centres or allocations;
 * by name A–Z when the URL has no sort.
 *
 * On phones each category is a card (design-standards foundations/responsive › Wide tables
 * become cards).
 * @param {{rows: CostCategoryRow[], company_href: string}} props
 */
export default function CostCategoriesTable({ rows, company_href }) {
  const is_mobile = useIsMobile();
  const count = (/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ many) => `${COUNT.format(n)} ${n === 1 ? one : many}`;

  if (is_mobile) {
    return (
      <ul aria-label="Cost categories" className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.guid} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <CostCategoryLink category={r} company_href={company_href} className="line-clamp-2 min-w-0 font-medium" />
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{count(r.centres, 'centre', 'centres')}</span>
            </div>
            <div className="text-muted-foreground">
              {count(r.allocations, 'allocation', 'allocations')} · {allocatesText(r)}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const yes_no = (/** @type {boolean} */ v) => (v ? 'Yes' : <span className="text-muted-foreground">No</span>);
  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      size: 260,
      cell: ({ row }) => <CostCategoryLink category={row.original} company_href={company_href} />,
    },
    { accessorKey: 'centres', header: 'Cost centres', size: 120, cell: ({ row }) => COUNT.format(row.original.centres), meta: NUMERIC },
    { accessorKey: 'allocations', header: 'Allocations', size: 120, cell: ({ row }) => COUNT.format(row.original.allocations), meta: NUMERIC },
    {
      accessorKey: 'allocate_revenue',
      header: 'Income & expense lines',
      size: 170,
      enableSorting: false,
      cell: ({ row }) => yes_no(row.original.allocate_revenue),
      meta: { headerClassName: 'whitespace-nowrap' },
    },
    {
      accessorKey: 'allocate_non_revenue',
      header: 'Balance-sheet lines',
      size: 150,
      enableSorting: false,
      cell: ({ row }) => yes_no(row.original.allocate_non_revenue),
      meta: { headerClassName: 'whitespace-nowrap' },
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={rows}
      mode="server"
      total={rows.length}
      hidePagination
      size="md"
      // lib-ui's resize handle is a focusable separator without aria-valuenow (axe aria-required-attr).
      enableColumnResizing={false}
      getRowId={(/** @type {CostCategoryRow} */ r) => r.guid}
      initialState={{ sorting: [{ id: 'name', desc: false }] }}
    />
  );
}
