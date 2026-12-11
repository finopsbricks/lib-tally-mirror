'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import TextLink from './TextLink.jsx';
import { NotInBooksTag } from './DetailFields.jsx';
import { LedgerLink } from './ledgerCells.jsx';
import { VoucherTypeLink } from './voucherTypeCells.jsx';
import { formatDate, formatMoney } from '../web/format.js';

/** @typedef {import('../web/vouchers.js').VoucherRow} VoucherRow */

/**
 * A voucher's amount (its debit lines, unsigned) without a Dr or Cr: a voucher has both sides.
 * Local to this table; format.js has no unsigned form.
 * @param {number} paise
 */
const amountOf = (paise) => formatMoney(Math.abs(paise)).replace(/ Cr$/, '');

/** @param {{voucher: VoucherRow, company_href: string}} props */
function NumberLink({ voucher, company_href }) {
  return <TextLink href={`${company_href}/vouchers/${encodeURIComponent(voucher.guid)}`}>{voucher.voucher_number || '(no number)'}</TextLink>;
}

/**
 * A voucher type's latest vouchers, newest first, as the day book shows them: date, number (a
 * link to the voucher), type (when the list takes in types built on this one), party (a link
 * to its ledger), narration and amount. A voucher that doesn't reach the books is muted and
 * tagged. Narration has its own column from `lg`; below that it sits under the party.
 *
 * On phones each voucher is a card with its amount on the first line (design-standards
 * foundations/responsive › Wide tables become cards).
 * @param {{vouchers: VoucherRow[], company_href: string, show_type: boolean}} props
 */
export default function VoucherTypeVouchers({ vouchers, company_href, show_type }) {
  const is_mobile = useIsMobile();

  if (is_mobile) {
    return (
      <ul aria-label="Latest vouchers" className="flex flex-col gap-2">
        {vouchers.map((v) => (
          <li key={v.guid} className={cn('flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm', !v.posts && 'text-muted-foreground')}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                {show_type && v.voucher_type && <VoucherTypeLink voucher_type={v.voucher_type} company_href={company_href} />}
                <NumberLink voucher={v} company_href={company_href} />
                {!v.posts && <NotInBooksTag />}
              </span>
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{amountOf(v.amount_paise)}</span>
            </div>
            <div className="text-muted-foreground">
              {formatDate(v.date)}
              {v.party && (
                <>
                  {' · '}
                  <LedgerLink ledger={v.party} company_href={company_href} />
                </>
              )}
            </div>
            {v.narration && <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">{v.narration}</p>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label="Latest vouchers">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="h-9 w-28">Date</TableHead>
            <TableHead className="h-9">Number</TableHead>
            {show_type && <TableHead className="h-9">Type</TableHead>}
            <TableHead className="h-9">Party</TableHead>
            <TableHead className="hidden h-9 lg:table-cell">Narration</TableHead>
            <TableHead className="h-9 text-right lg:w-36">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vouchers.map((v) => (
            <TableRow key={v.guid} className={cn(!v.posts && 'text-muted-foreground')}>
              <TableCell className="align-top whitespace-nowrap tabular-nums">{formatDate(v.date)}</TableCell>
              <TableCell className="align-top [overflow-wrap:anywhere] lg:whitespace-nowrap">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <NumberLink voucher={v} company_href={company_href} />
                  {!v.posts && <NotInBooksTag />}
                </span>
              </TableCell>
              {show_type && <TableCell className="align-top">{v.voucher_type ? <VoucherTypeLink voucher_type={v.voucher_type} company_href={company_href} /> : ''}</TableCell>}
              <TableCell className="min-w-32 align-top [overflow-wrap:anywhere]">
                {v.party ? <LedgerLink ledger={v.party} company_href={company_href} /> : ''}
                {v.narration && <p className="mt-0.5 line-clamp-2 text-muted-foreground lg:hidden">{v.narration}</p>}
              </TableCell>
              <TableCell className="hidden min-w-64 align-top text-muted-foreground [overflow-wrap:anywhere] lg:table-cell">
                <span className="line-clamp-2">{v.narration}</span>
              </TableCell>
              <TableCell className="align-top whitespace-nowrap text-right tabular-nums">{amountOf(v.amount_paise)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
