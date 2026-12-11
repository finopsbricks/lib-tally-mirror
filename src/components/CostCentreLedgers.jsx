'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import { DrCrCells, DrCrHeads, LedgerLink, TypeTag } from './ledgerCells.jsx';
import { accountTypeLabel, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/** @typedef {import('../web/costCentres.js').CostCentreView['by_ledger'][number]} LedgerTotal */

/**
 * A cost centre's totals by ledger (posting vouchers only), largest first, as ledger lines:
 * Ledger (a link), Type, Dr, Cr, then the number of allocations (tally-sync docs/architecture/local-mirror.md,
 * The UI). On phones each ledger is a card with its type as a tag and its amount as
 * "50,000.00 Dr" (design-standards foundations/responsive › Wide tables become cards).
 * @param {{totals: LedgerTotal[], company_href: string}} props
 */
export default function CostCentreLedgers({ totals, company_href }) {
  const is_mobile = useIsMobile();
  const key = (/** @type {LedgerTotal} */ t, /** @type {number} */ i) => t.ledger?.guid || t.ledger?.name || `none#${i}`;

  if (is_mobile) {
    return (
      <ul aria-label="Totals by ledger" className="flex flex-col gap-2">
        {totals.map((t, i) => (
          <li key={key(t, i)} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                {t.ledger ? <LedgerLink ledger={t.ledger} company_href={company_href} className="min-w-0 break-words" /> : <span>No ledger</span>}
                <TypeTag type={t.type} />
              </span>
              <span className="shrink-0 whitespace-nowrap text-right tabular-nums">{formatMoney(t.amount_paise) || '0.00'}</span>
            </div>
            <div className="text-muted-foreground">
              {COUNT.format(t.allocations)} {t.allocations === 1 ? 'allocation' : 'allocations'}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label="Totals by ledger">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="h-9">Ledger</TableHead>
            <TableHead className="h-9 w-28">Type</TableHead>
            <DrCrHeads />
            <TableHead className="h-9 text-right lg:w-28">Allocations</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {totals.map((t, i) => (
            <TableRow key={key(t, i)}>
              <TableCell className="align-top [overflow-wrap:anywhere]">{t.ledger ? <LedgerLink ledger={t.ledger} company_href={company_href} /> : 'No ledger'}</TableCell>
              <TableCell className="align-top text-muted-foreground">{t.type ? accountTypeLabel(t.type) : ''}</TableCell>
              <DrCrCells paise={t.amount_paise} />
              <TableCell className="align-top whitespace-nowrap text-right tabular-nums">{COUNT.format(t.allocations)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
