'use client';
// @ts-check

import { Fragment } from 'react';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import { DrCrCells, DrCrHeads, LedgerLink, TypeTag } from './ledgerCells.jsx';
import { accountTypeLabel, drCr, formatMoney } from '../web/format.js';

/**
 * @typedef {Object} LedgerLine - one line of a voucher
 * @property {string} key
 * @property {import('./ledgerCells.jsx').Ref} ledger - guid '' when the ledger isn't in the mirror
 * @property {import('../web/chart.js').AccountType|null} type
 * @property {number} amount_paise - Tally's sign: negative is a debit
 * @property {LineAllocation[]} [allocations] - what the line carries (bills, bank, cost centres), shown under it
 */

/**
 * @typedef {Object} LineAllocation - one allocation inside a line, as Tally nests it
 * @property {string} key
 * @property {React.ReactNode} label - what it is: "Cost centre HP-02", "Bill B1 · Agst Ref"
 * @property {number} amount_paise - Tally's sign; usually the line's side, but a bill can be the other
 */

/**
 * A voucher's ledger lines: Ledger (a link), Type, Dr, Cr, with the Dr and Cr totals at the
 * foot; they're equal when the voucher balances. On phones, where two amount columns don't
 * fit beside a name, each line is a card with its amount as "50,000.00 Dr" and its type as
 * a tag beside the name (design-standards foundations/responsive › Wide tables become cards).
 *
 * A line's allocations, when given, sit indented under it in muted text: sub-rows with their
 * amounts in the Dr or Cr column on wide screens, a list inside the card on phones. They
 * aren't counted in the totals; they split the line's amount.
 * @param {{lines: LedgerLine[], company_href: string, label?: string}} props
 */
export default function LedgerLines({ lines, company_href, label = 'Ledger lines' }) {
  const is_mobile = useIsMobile();
  const debit = lines.reduce((sum, l) => sum + (l.amount_paise < 0 ? -l.amount_paise : 0), 0);
  const credit = lines.reduce((sum, l) => sum + (l.amount_paise > 0 ? l.amount_paise : 0), 0);

  if (is_mobile) {
    return (
      <div className="flex flex-col gap-2">
        <ul aria-label={label} className="flex flex-col gap-2">
          {lines.map((l) => (
            <li key={l.key} className="flex flex-col gap-1.5 rounded-md border bg-card px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <LedgerLink ledger={l.ledger} company_href={company_href} className="min-w-0 break-words" />
                  <TypeTag type={l.type} />
                </span>
                <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(l.amount_paise)}</span>
              </div>
              {l.allocations?.length ? (
                <ul aria-label={`Allocations on line ${l.key}`} className="flex flex-col gap-1 border-l-2 pl-3 text-muted-foreground">
                  {l.allocations.map((a) => (
                    <li key={a.key} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-words">{a.label}</span>
                      <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(a.amount_paise)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="flex justify-between gap-3 px-3 text-sm font-medium">
          <span>Total</span>
          <span className="text-right tabular-nums">
            {formatMoney(-debit)} · {formatMoney(credit)}
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label={label}>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="h-9">Ledger</TableHead>
            <TableHead className="h-9 w-28">Type</TableHead>
            <DrCrHeads />
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l) => {
            const allocations = l.allocations ?? [];
            return (
              <Fragment key={l.key}>
                <TableRow className={allocations.length ? 'border-b-0' : undefined}>
                  <TableCell className="align-top">
                    <LedgerLink ledger={l.ledger} company_href={company_href} />
                  </TableCell>
                  <TableCell className="align-top text-muted-foreground">{l.type ? accountTypeLabel(l.type) : ''}</TableCell>
                  <DrCrCells paise={l.amount_paise} />
                </TableRow>
                {allocations.map((a, i) => (
                  <TableRow key={`${l.key}-${a.key}`} className={cn('text-muted-foreground hover:bg-transparent', i < allocations.length - 1 && 'border-b-0')}>
                    <TableCell colSpan={2} className={cn('pl-6!', i === allocations.length - 1 ? 'pt-0! pb-2.5!' : 'py-0! pb-1!')}>
                      <span className="block border-l-2 pl-3 break-words">{a.label}</span>
                    </TableCell>
                    <DrCrCells paise={a.amount_paise} className={i === allocations.length - 1 ? 'pt-0! pb-2.5!' : 'py-0! pb-1!'} />
                  </TableRow>
                ))}
              </Fragment>
            );
          })}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2} className="font-medium">
              Total
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">{drCr(-debit).dr}</TableCell>
            <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">{drCr(credit).cr}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
