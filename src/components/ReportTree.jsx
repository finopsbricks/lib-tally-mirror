'use client';
// @ts-check

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import TextLink from './TextLink.jsx';
import { formatAmount } from '../web/format.js';

/**
 * @typedef {Object} ReportRow - one group or ledger of a report, its figures in paise
 * @property {string} key - unique among its siblings
 * @property {string} name
 * @property {string} [href] - its group or ledger page; none for a line that is only a figure
 * @property {(number|null)[]} amounts - one per column; null leaves the cell blank
 * @property {ReportRow[]} children - a row with children is their sum, so it is muted
 */

/**
 * @typedef {Object} ReportTotal
 * @property {string} label
 * @property {(number|null)[]} amounts
 */

/**
 * A report's groups and ledgers as a tree, the chart of accounts' way (ChartTree): a group's
 * figures are the sums of what's under it, so they're muted; groups open to their groups and
 * ledgers, the top level starting open unless `open_depth` is 0 (the trial balance starts
 * condensed, as Tally's does). Every name links to its group or ledger page. The
 * columns are the report's (Dr and Cr, one amount, In and Out), each figure in the column of its
 * side, never one column with a Dr or Cr suffix. A total row closes the tree.
 *
 * On phones a row with two or more amounts puts them on a line under the name, still in their
 * columns, so a ledger six levels down keeps room for its name; a row with one amount keeps it
 * beside the name.
 * @param {{title: string, columns: string[], rows: ReportRow[], total?: ReportTotal, tones?: ('in'|'out'|null)[], empty?: string, heading?: boolean, open_depth?: number}} props
 *   `title` heads the first column (an h2 unless `heading` is false); `tones` colours each
 *   column's ledger figures as money in or out; `empty` shows when there are no rows
 */
export default function ReportTree({ title, columns, rows, total, tones = [], empty = 'Nothing to show.', heading = true, open_depth = 1 }) {
  const stacked = columns.length > 1;
  return (
    <section className="min-w-0 rounded-md border text-sm" aria-label={title}>
      <div className="flex items-center gap-x-3 bg-muted/50 px-3 py-2 font-medium text-muted-foreground">
        {heading ? <h2 className="flex-1 text-foreground">{title}</h2> : <span className="flex-1">{title}</span>}
        {columns.map((label) => (
          <span key={label} className="w-28 shrink-0 text-right sm:w-36">
            {label}
          </span>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="border-t px-3 py-3 text-muted-foreground">{empty}</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <Row key={row.key} row={row} depth={0} stacked={stacked} tones={tones} open_depth={open_depth} />
          ))}
        </ul>
      )}
      {total && (
        <div className="flex items-start gap-x-3 border-t-2 px-3 py-2 font-semibold">
          <span className="flex-1">{total.label}</span>
          <Amounts amounts={total.amounts} />
        </div>
      )}
    </section>
  );
}

/**
 * One group or ledger, and under an open group its children.
 * @param {{row: ReportRow, depth: number, stacked: boolean, tones: ('in'|'out'|null)[], open_depth: number}} props
 */
function Row({ row, depth, stacked, tones, open_depth }) {
  const [open, setOpen] = useState(depth < open_depth);
  const is_sum = row.children.length > 0;
  const muted = is_sum ? 'text-muted-foreground' : undefined;
  const blank = row.amounts.every((a) => a === null);
  // Phones indent less, so a ledger deep in the tree still has room for its name.
  const indent = /** @type {React.CSSProperties} */ ({ '--depth': depth });

  return (
    <li>
      <div
        style={indent}
        className={cn(
          'flex items-start gap-x-3 border-t py-1.5 pr-3 pl-[calc(0.25rem+var(--depth)*0.75rem)] hover:bg-muted/40 sm:flex-nowrap sm:pl-[calc(0.5rem+var(--depth)*1.25rem)]',
          stacked && 'flex-wrap',
        )}
      >
        <span className={cn('flex min-w-0 flex-1 items-start gap-1', stacked && 'basis-full sm:basis-0')}>
          {is_sum ? (
            <button
              type="button"
              aria-expanded={open}
              aria-label={`${open ? 'Close' : 'Open'} ${row.name}`}
              onClick={() => setOpen((o) => !o)}
              className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {open ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronRight aria-hidden="true" className="size-4" />}
            </button>
          ) : (
            <span aria-hidden="true" className="w-6 shrink-0" />
          )}
          <span className={cn('min-w-0 break-words py-0.5', is_sum && 'font-medium')}>
            {row.href ? (
              <TextLink href={row.href} className={muted}>
                {row.name}
              </TextLink>
            ) : (
              <span className={muted}>{row.name}</span>
            )}
          </span>
        </span>
        <Amounts amounts={row.amounts} className={cn('py-0.5', muted, stacked && blank && 'hidden sm:flex', stacked && 'ml-auto')} tones={is_sum ? [] : tones} />
      </div>
      {is_sum && open && (
        <ul>
          {row.children.map((child) => (
            <Row key={child.key} row={child} depth={depth + 1} stacked={stacked} tones={tones} open_depth={open_depth} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * A row's figures, each in its column.
 * @param {{amounts: (number|null)[], className?: string, tones?: ('in'|'out'|null)[]}} props
 */
function Amounts({ amounts, className, tones = [] }) {
  return (
    <span className={cn('flex shrink-0 gap-x-3', className)}>
      {amounts.map((amount, i) => (
        <span
          key={i}
          className={cn(
            'w-28 whitespace-nowrap text-right tabular-nums sm:w-36',
            amount !== null && tones[i] === 'in' && 'text-amount-in',
            amount !== null && tones[i] === 'out' && 'text-amount-out',
          )}
        >
          {formatAmount(amount)}
        </span>
      ))}
    </span>
  );
}
