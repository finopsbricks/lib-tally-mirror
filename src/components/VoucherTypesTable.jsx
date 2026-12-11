'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import TextLink from './TextLink.jsx';
import { NotInBooksTag } from './DetailFields.jsx';
import { VoucherTypeLink, dayBookHref } from './voucherTypeCells.jsx';

const COUNT = new Intl.NumberFormat('en-IN');
const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

/** @typedef {import('../web/vouchers.js').VoucherTypeRow} VoucherTypeRow */

/**
 * The vouchers of a type: the count as a link to the day book filtered to it, plain when none.
 * @param {{row: VoucherTypeRow, company_href: string}} props
 */
function VoucherCount({ row, company_href }) {
  const text = COUNT.format(row.vouchers);
  if (!row.vouchers) return <span className="text-muted-foreground">{text}</span>;
  return (
    <TextLink href={dayBookHref(company_href, row.guid)} aria-label={`${text} ${row.name} vouchers in the day book`}>
      {text}
    </TextLink>
  );
}

/**
 * The company's voucher types, all on one page (a company has a few dozen): name, what it's
 * built on, its base type, whether it posts, its numbering and its vouchers. Sorted on the
 * server through the URL's `sort_by` and `sort_order` (lib-ui DataTable server mode) by name,
 * base type or vouchers; by name A–Z when the URL has no sort.
 *
 * On phones the vouchers column (the count people scan for) doesn't fit beside the name, so
 * each type is a card (design-standards foundations/responsive › Wide tables become cards).
 * @param {{rows: VoucherTypeRow[], company_href: string}} props
 */
export default function VoucherTypesTable({ rows, company_href }) {
  const is_mobile = useIsMobile();

  if (is_mobile) {
    return (
      <ul aria-label="Voucher types" className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.guid} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                <VoucherTypeLink voucher_type={r} company_href={company_href} className="line-clamp-2 min-w-0" />
                {!r.posts && <NotInBooksTag />}
              </span>
              <span className={cn('shrink-0 whitespace-nowrap text-right tabular-nums', !r.vouchers && 'text-muted-foreground')}>
                <VoucherCount row={r} company_href={company_href} /> {r.vouchers === 1 ? 'voucher' : 'vouchers'}
              </span>
            </div>
            <div className="text-muted-foreground">
              {[r.built_on ? `Built on ${r.built_on.name}` : 'Built-in', r.built_on && `Base ${r.base}`, r.numbering_method].filter(Boolean).join(' · ')}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const columns = [
    {
      accessorKey: 'name',
      header: 'Name',
      size: 240,
      cell: ({ row }) => <VoucherTypeLink voucher_type={row.original} company_href={company_href} />,
    },
    {
      id: 'built_on',
      accessorFn: (/** @type {VoucherTypeRow} */ r) => r.built_on?.name ?? '',
      header: 'Built on',
      size: 180,
      enableSorting: false,
      cell: ({ row }) => (row.original.built_on ? <VoucherTypeLink voucher_type={row.original.built_on} company_href={company_href} /> : ''),
    },
    { accessorKey: 'base', header: 'Base type', size: 180 },
    {
      id: 'posts',
      accessorFn: (/** @type {VoucherTypeRow} */ r) => r.posts,
      header: 'Posts',
      size: 130,
      enableSorting: false,
      cell: ({ row }) => (row.original.posts ? 'Yes' : <NotInBooksTag />),
    },
    { accessorKey: 'numbering_method', header: 'Numbering', size: 220, enableSorting: false, meta: { cellClassName: 'text-muted-foreground' } },
    {
      accessorKey: 'vouchers',
      header: 'Vouchers',
      size: 110,
      cell: ({ row }) => <VoucherCount row={row.original} company_href={company_href} />,
      meta: NUMERIC,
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
      getRowId={(/** @type {VoucherTypeRow} */ r) => r.guid}
      initialState={{ sorting: [{ id: 'name', desc: false }] }}
    />
  );
}
