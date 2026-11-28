// @ts-check
// The voucher page's allocations: what a ledger entry carries inside it (bills, bank, cost
// centres), as LedgerLines' per-line `allocations`.
// No 'use client': the voucher page builds them on the server.

import { CostCentreLink } from './costCentreCells.jsx';
import { formatDate } from '../web/format.js';

/** @typedef {import('./LedgerLines.jsx').LineAllocation} LineAllocation */

/**
 * An allocation's kind, then what tells it apart, then muted facts joined with " · ".
 * @param {{kind: string, children: React.ReactNode, facts?: unknown[]}} props
 */
function Label({ kind, children, facts = [] }) {
  const rest = facts.filter(Boolean).map(String);
  return (
    <>
      {kind} <span className="text-foreground">{children}</span>
      {rest.length > 0 && ` · ${rest.join(' · ')}`}
    </>
  );
}

/**
 * A ledger entry's allocations: bills, then bank, then cost centres.
 * @param {import('../web/model.js').LedgerEntry} entry
 * @param {Record<string, string>} centre_guids - cost centre GUIDs by name, for links
 * @param {string} company_href `/companies/<guid>`
 * @returns {LineAllocation[]}
 */
export function entryAllocations(entry, centre_guids, company_href) {
  const bills = entry.bill_allocations.map((b, i) => {
    const name = b.name ?? '';
    const type = b.bill_type ?? '';
    return {
      key: `bill-${i}`,
      amount_paise: Number(b.amount_paise),
      // On Account has no bill name: the type is what tells it apart.
      label: name ? (
        <Label kind="Bill" facts={[type, b.due_date && `due ${formatDate(b.due_date)}`]}>
          {name}
        </Label>
      ) : (
        <Label kind="Bill">{type}</Label>
      ),
    };
  });

  const bank = entry.bank_allocations.map((b, i) => ({
    key: `bank-${i}`,
    amount_paise: Number(b.amount_paise),
    label: (
      <Label
        kind="Bank"
        facts={[
          b.instrument_number && `No. ${b.instrument_number}`,
          b.instrument_date && formatDate(b.instrument_date),
          b.bankers_date && `banker's date ${formatDate(b.bankers_date)}`,
          b.bank_name,
        ]}
      >
        {b.transaction_type || 'Transaction'}
      </Label>
    ),
  }));

  const cost_centres = entry.cost_centre_allocations.map((c, i) => {
    const name = c.cost_centre ?? '';
    return {
      key: `cc-${i}`,
      amount_paise: Number(c.amount_paise),
      label: (
        <Label kind="Cost centre">
          <CostCentreLink centre={{ guid: centre_guids[name] ?? '', name }} company_href={company_href} />
        </Label>
      ),
    };
  });

  return [...bills, ...bank, ...cost_centres];
}
