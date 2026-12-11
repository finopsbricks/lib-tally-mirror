// @ts-check
// The cells every table of ledger lines shares (a voucher's lines, a ledger's entries): the
// ledger as a link, its type as a tag, and money as a Dr and a Cr column. No 'use client', so
// server pages and client tables both use them.

import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import { TableCell, TableHead } from '@alexjv89/lib-ui/primitives/table';
import TextLink from './TextLink.jsx';
import { accountTypeLabel, drCr } from '../web/format.js';

/** @typedef {{guid: string, name: string}} Ref */

/**
 * A ledger's page.
 * @param {string} company_href `/companies/<guid>`
 * @param {string} ledger_guid
 */
export const ledgerHref = (company_href, ledger_guid) => `${company_href}/ledgers/${encodeURIComponent(ledger_guid)}`;

/**
 * A ledger's name as a link to its page; plain text when the mirror has no such ledger.
 * @param {{ledger: Ref, company_href: string, className?: string}} props
 */
export function LedgerLink({ ledger, company_href, className }) {
  if (!ledger.guid) return <span className={className}>{ledger.name}</span>;
  return (
    <TextLink href={ledgerHref(company_href, ledger.guid)} className={className}>
      {ledger.name}
    </TextLink>
  );
}

/**
 * The ledger's type (Tally's nature of its primary group) as a small tag; nothing for
 * Profit & Loss A/c, which has none.
 * @param {{type: string|null|undefined, className?: string}} props
 */
export function TypeTag({ type, className }) {
  if (!type) return null;
  return (
    <Badge variant="outline" className={cn('font-normal text-muted-foreground', className)}>
      {accountTypeLabel(type)}
    </Badge>
  );
}

/**
 * An amount as a Dr and a Cr cell: unsigned, in the column of its side, the other blank.
 * Every table of ledger lines renders its money with this (tally-sync docs/architecture/local-mirror.md, The UI).
 * @param {{paise: number, className?: string}} props
 */
export function DrCrCells({ paise, className }) {
  const { dr, cr } = drCr(paise);
  const cell = cn('text-right tabular-nums whitespace-nowrap align-top', className);
  return (
    <>
      <TableCell className={cell}>{dr}</TableCell>
      <TableCell className={cell}>{cr}</TableCell>
    </>
  );
}

/**
 * Dr and Cr column headers, right-aligned.
 * @param {{className?: string}} props
 */
export function DrCrHeads({ className }) {
  return (
    <>
      <TableHead className={cn('h-9 text-right lg:w-32', className)}>Dr</TableHead>
      <TableHead className={cn('h-9 text-right lg:w-32', className)}>Cr</TableHead>
    </>
  );
}
