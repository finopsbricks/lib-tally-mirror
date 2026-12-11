'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import TextLink from './TextLink.jsx';
import { NotInBooksTag } from './DetailFields.jsx';
import { DrCrCells, DrCrHeads, LedgerLink, TypeTag } from './ledgerCells.jsx';
import { accountTypeLabel, formatDate, formatMoney } from '../web/format.js';

/** @typedef {import('../web/costCentres.js').CostCentreAllocation} Allocation */

/** @param {{allocation: Allocation, company_href: string}} props */
function VoucherLink({ allocation: a, company_href }) {
  const label = `${a.voucher_type?.name ?? 'Voucher'} ${a.voucher_number || '(no number)'}`;
  return <TextLink href={`${company_href}/vouchers/${encodeURIComponent(a.voucher_guid)}`}>{label}</TextLink>;
}

/**
 * One page of a cost centre's allocations, newest first: date, the voucher (type and number,
 * a link), the ledger of the line it splits (a link), the ledger's type, Dr and Cr, as ledger
 * lines (tally-sync docs/architecture/local-mirror.md, The UI). An allocation on a voucher that doesn't
 * reach the books is muted and tagged "Not in books"; the totals leave it out.
 *
 * On phones each allocation is a card with its amount as "50,000.00 Dr" and the ledger's type
 * as a tag (design-standards foundations/responsive › Wide tables become cards).
 * @param {{allocations: Allocation[], company_href: string}} props
 */
export default function CostCentreAllocations({ allocations, company_href }) {
  const is_mobile = useIsMobile();
  const key = (/** @type {Allocation} */ a, /** @type {number} */ i) => `${a.voucher_guid}#${a.line}#${i}`;

  if (is_mobile) {
    return (
      <ul aria-label="Allocations" className="flex flex-col gap-2">
        {allocations.map((a, i) => (
          <li key={key(a, i)} className={cn('flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm', !a.posts && 'text-muted-foreground')}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                {a.ledger ? <LedgerLink ledger={a.ledger} company_href={company_href} className="min-w-0 break-words" /> : <span>No ledger</span>}
                <TypeTag type={a.type} />
              </span>
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(a.amount_paise) || '0.00'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-muted-foreground">
              <span>{formatDate(a.date)} ·</span>
              <VoucherLink allocation={a} company_href={company_href} />
              {!a.posts && <NotInBooksTag />}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label="Allocations">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="h-9 w-28">Date</TableHead>
            <TableHead className="h-9">Voucher</TableHead>
            <TableHead className="h-9">Ledger</TableHead>
            <TableHead className="h-9 w-28">Type</TableHead>
            <DrCrHeads />
          </TableRow>
        </TableHeader>
        <TableBody>
          {allocations.map((a, i) => (
            <TableRow key={key(a, i)} className={cn(!a.posts && 'text-muted-foreground')}>
              <TableCell className="align-top whitespace-nowrap tabular-nums">{formatDate(a.date)}</TableCell>
              <TableCell className="align-top [overflow-wrap:anywhere]">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <VoucherLink allocation={a} company_href={company_href} />
                  {!a.posts && <NotInBooksTag />}
                </span>
              </TableCell>
              <TableCell className="min-w-32 align-top [overflow-wrap:anywhere]">{a.ledger ? <LedgerLink ledger={a.ledger} company_href={company_href} /> : ''}</TableCell>
              <TableCell className="align-top text-muted-foreground">{a.type ? accountTypeLabel(a.type) : ''}</TableCell>
              <DrCrCells paise={a.amount_paise} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
