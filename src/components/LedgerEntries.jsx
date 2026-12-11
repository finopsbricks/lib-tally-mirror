'use client';
// @ts-check

import { Fragment } from 'react';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import TextLink from './TextLink.jsx';
import { DrCrCells, DrCrHeads, LedgerLink } from './ledgerCells.jsx';
import { formatDate, formatMoney } from '../web/format.js';

/** @typedef {import('../web/ledger.js').LedgerEntry} LedgerEntry */

/**
 * A ledger's entries, one page, newest first: date, the voucher (a link), the other ledgers on
 * it (Tally's Particulars, each a link), narration, Dr, Cr and the running balance. A bank
 * ledger's line shows its instrument number and banker's date under the voucher. An entry on
 * a voucher that doesn't reach the books (Memorandum, Reversing Journal, a Receipt Note) is
 * muted, tagged "Not in books" and has no balance: the running balance leaves it out.
 *
 * Date has its own column from `lg`, narration from `xl`; below that the date sits over the
 * voucher and the narration under the particulars, so the money stays in view at 744. On phones
 * each entry is a card with its amount as "50,000.00 Dr" (design-standards foundations/responsive
 * › Wide tables become cards).
 * @param {{entries: LedgerEntry[], company_href: string}} props
 */
export default function LedgerEntries({ entries, company_href }) {
  const is_mobile = useIsMobile();

  if (is_mobile) {
    return (
      <ul aria-label="Entries" className="flex flex-col gap-2">
        {entries.map((e) => (
          <li key={`${e.voucher_guid}#${e.line}`} className={cn('flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm', !e.posts && 'text-muted-foreground')}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                <VoucherLink entry={e} company_href={company_href} />
                {!e.posts && <NotInBooks />}
              </span>
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(e.amount_paise)}</span>
            </div>
            <div className="text-muted-foreground">
              {formatDate(e.date)}
              {e.posts && <> · Balance {formatMoney(e.running_paise)}</>}
            </div>
            {e.particulars.length > 0 && <Particulars entry={e} company_href={company_href} />}
            {e.bank && <BankLine bank={e.bank} />}
            {e.narration && <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">{e.narration}</p>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label="Entries">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="hidden h-9 w-28 lg:table-cell">Date</TableHead>
            <TableHead className="h-9">Voucher</TableHead>
            <TableHead className="h-9">Particulars</TableHead>
            <TableHead className="hidden h-9 xl:table-cell">Narration</TableHead>
            <DrCrHeads />
            <TableHead className="h-9 text-right lg:w-36">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((e) => (
            <TableRow key={`${e.voucher_guid}#${e.line}`} className={cn(!e.posts && 'text-muted-foreground')}>
              <TableCell className="hidden align-top whitespace-nowrap tabular-nums lg:table-cell">{formatDate(e.date)}</TableCell>
              <TableCell className="align-top [overflow-wrap:anywhere] lg:min-w-28">
                <span className="block whitespace-nowrap text-xs text-muted-foreground tabular-nums lg:hidden">{formatDate(e.date)}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <VoucherLink entry={e} company_href={company_href} />
                  {!e.posts && <NotInBooks />}
                </span>
                {e.bank && <BankLine bank={e.bank} />}
              </TableCell>
              <TableCell className="min-w-24 align-top [overflow-wrap:anywhere] lg:min-w-40">
                <Particulars entry={e} company_href={company_href} />
                {e.narration && <p className="mt-0.5 line-clamp-2 text-muted-foreground xl:hidden">{e.narration}</p>}
              </TableCell>
              <TableCell className="hidden min-w-64 align-top text-muted-foreground [overflow-wrap:anywhere] xl:table-cell">{e.narration}</TableCell>
              <DrCrCells paise={e.amount_paise} />
              <TableCell className="align-top whitespace-nowrap text-right tabular-nums">{e.posts ? formatMoney(e.running_paise) : ''}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** @param {{entry: LedgerEntry, company_href: string}} props */
function VoucherLink({ entry, company_href }) {
  const label = `${entry.voucher_type ?? ''} ${entry.voucher_number || '(no number)'}`.trim();
  return <TextLink href={`${company_href}/vouchers/${encodeURIComponent(entry.voucher_guid)}`}>{label}</TextLink>;
}

/** @param {{entry: LedgerEntry, company_href: string}} props */
function Particulars({ entry, company_href }) {
  return (
    <span className="[overflow-wrap:anywhere]">
      {entry.particulars.map((p, i) => (
        <Fragment key={`${p.name}#${i}`}>
          {i > 0 && ', '}
          <LedgerLink ledger={p} company_href={company_href} />
        </Fragment>
      ))}
    </span>
  );
}

function NotInBooks() {
  return (
    <Badge variant="outline" className="font-normal text-muted-foreground">
      Not in books
    </Badge>
  );
}

/** @param {{bank: NonNullable<LedgerEntry['bank']>}} props */
function BankLine({ bank }) {
  const parts = [
    bank.instrument_number && `No. ${bank.instrument_number}`,
    bank.bankers_date && `Banker's date ${formatDate(bank.bankers_date)}`,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{parts.join(' · ')}</p>;
}
