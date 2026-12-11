'use client';
// @ts-check

import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import { DataTable } from '@alexjv89/lib-ui/primitives/data-table/data-table';
import TextLink from './TextLink.jsx';
import { LedgerLink } from './ledgerCells.jsx';
import { formatDate, formatMoney } from '../web/format.js';

const NUMERIC = { isNumeric: true, headerClassName: 'text-right whitespace-nowrap', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

/** @typedef {import('../web/vouchers.js').VoucherRow} VoucherRow */

/**
 * The amount without the reader's "Cr" suffix: a voucher's total is unsigned.
 * Written here rather than in format.js, which this page doesn't own.
 * @param {number} paise
 */
const unsigned = (paise) => formatMoney(Math.abs(paise)).replace(/ Cr$/, '') || '0.00';

/**
 * A voucher that doesn't reach the books (Memorandum, Reversing Journal, a non-accounting
 * voucher), marked with a small muted tag; its row is muted too.
 * @param {{className?: string}} props
 */
function NotInBooks({ className }) {
  return (
    <Badge variant="outline" className={cn('font-normal text-muted-foreground', className)}>
      Not in books
    </Badge>
  );
}

/**
 * The day book, one page from the server, in the ledger list's pattern (LedgersTable): lib-ui
 * DataTable in server mode, the sort in the URL's `sort_by` and `sort_order`, applied by
 * `readVouchers` before paging. Newest first when the URL has no sort. Narration doesn't sort.
 *
 * On phones each voucher is a card: its type and number (a link to the voucher) with its
 * amount, then the date and party, then the narration on one line (design-standards
 * foundations/responsive › Wide tables become cards).
 * @param {{rows: VoucherRow[], total: number, page_size: number, company_href: string}} props
 */
export default function DayBookTable({ rows, total, page_size, company_href }) {
  const is_mobile = useIsMobile();
  const voucher_href = (/** @type {VoucherRow} */ v) => `${company_href}/vouchers/${encodeURIComponent(v.guid)}`;
  const type_href = (/** @type {string} */ type_guid) => `${company_href}/voucher-types/${encodeURIComponent(type_guid)}`;
  const label = (/** @type {VoucherRow} */ v) => [v.voucher_type?.name, v.voucher_number].filter(Boolean).join(' ') || 'Voucher';

  if (is_mobile) {
    return (
      <div className="flex flex-col gap-2">
        <ul aria-label="Vouchers" className="flex flex-col gap-2">
          {rows.map((v) => (
            <li key={v.guid} className={cn('flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm', !v.posts && 'text-muted-foreground')}>
              <div className="flex items-start justify-between gap-3">
                <TextLink href={voucher_href(v)} className="line-clamp-2 min-w-0 font-medium">
                  {label(v)}
                </TextLink>
                <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{unsigned(v.amount_paise)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
                <span>{formatDate(v.date)}</span>
                {v.party && (
                  <>
                    <span aria-hidden="true">·</span>
                    <LedgerLink ledger={v.party} company_href={company_href} className="min-w-0 break-words" />
                  </>
                )}
                {!v.posts && <NotInBooks className="ml-1" />}
              </div>
              {v.narration && <p className="line-clamp-1 text-muted-foreground">{v.narration}</p>}
            </li>
          ))}
        </ul>
        <Pagination total={total} pageSize={page_size} />
      </div>
    );
  }

  const muted = (/** @type {VoucherRow} */ v) => (v.posts ? undefined : 'text-muted-foreground');
  const columns = [
    {
      accessorKey: 'date',
      header: 'Date',
      size: 120,
      cell: ({ row }) => <span className={muted(row.original)}>{formatDate(row.original.date)}</span>,
      meta: { cellClassName: 'whitespace-nowrap' },
    },
    {
      id: 'type',
      accessorFn: (/** @type {VoucherRow} */ v) => v.voucher_type?.name ?? '',
      header: 'Type',
      size: 150,
      cell: ({ row }) => {
        const t = row.original.voucher_type;
        if (!t) return null;
        return t.guid ? (
          <TextLink href={type_href(t.guid)} className={muted(row.original)}>
            {t.name}
          </TextLink>
        ) : (
          <span className={muted(row.original)}>{t.name}</span>
        );
      },
    },
    {
      id: 'number',
      accessorFn: (/** @type {VoucherRow} */ v) => v.voucher_number,
      header: 'Number',
      size: 170,
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <TextLink href={voucher_href(row.original)} className={cn('font-medium', muted(row.original))}>
            {row.original.voucher_number || 'No number'}
          </TextLink>
          {!row.original.posts && <NotInBooks />}
        </span>
      ),
    },
    {
      id: 'party',
      accessorFn: (/** @type {VoucherRow} */ v) => v.party?.name ?? '',
      header: 'Party',
      size: 240,
      cell: ({ row }) => (row.original.party ? <LedgerLink ledger={row.original.party} company_href={company_href} className={muted(row.original)} /> : null),
    },
    {
      accessorKey: 'narration',
      header: 'Narration',
      size: 320,
      enableSorting: false,
      cell: ({ row }) => (
        <span title={row.original.narration || undefined} className="line-clamp-1 text-muted-foreground">
          {row.original.narration}
        </span>
      ),
    },
    {
      id: 'amount',
      accessorFn: (/** @type {VoucherRow} */ v) => v.amount_paise,
      header: 'Amount',
      size: 150,
      cell: ({ row }) => <span className={muted(row.original)}>{unsigned(row.original.amount_paise)}</span>,
      meta: NUMERIC,
    },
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
      getRowId={(/** @type {VoucherRow} */ v) => v.guid}
      initialState={{ sorting: [{ id: 'date', desc: true }] }}
    />
  );
}
