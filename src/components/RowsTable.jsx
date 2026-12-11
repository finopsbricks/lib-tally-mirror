'use client';
// @ts-check

import Link from 'next/link';
import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';

/**
 * @typedef {Object} Column
 * @property {string} key
 * @property {string} label
 * @property {'right'} [align] - numbers and money
 * @property {boolean} [nowrap]
 */

/**
 * @typedef {Object} Row
 * @property {string} key
 * @property {Record<string, React.ReactNode>} cells - by column key, already formatted
 * @property {{title: React.ReactNode, value?: React.ReactNode, meta?: React.ReactNode[], extra?: React.ReactNode, href?: string}} [card]
 *   the row as a card on phones: the label and key value, then the facts that tell it apart
 */

/**
 * A table, or on phones a list of cards when the table is too wide to read there
 * (design-standards foundations/responsive › Wide tables become cards). Rows with no `card`
 * keep the table at every width; a wide one scrolls sideways inside itself, not the page.
 * Cells come formatted from the server page, so the same text shows in both forms.
 * @param {{columns: Column[], rows: Row[], label: string, cards?: boolean}} props
 *   `label` names the table for screen readers; `cards` turns the phone cards on
 */
export default function RowsTable({ columns, rows, label, cards = false }) {
  const is_mobile = useIsMobile();

  if (cards && is_mobile) {
    return (
      <ul aria-label={label} className="flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.key}>
            <RowCard card={row.card ?? { title: row.key }} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label={label}>
        <TableHeader className="bg-muted/50">
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key} className={cn('h-9 whitespace-nowrap', c.align === 'right' && 'text-right')}>
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>
              {columns.map((c) => (
                <TableCell
                  key={c.key}
                  className={cn('align-top', c.align === 'right' && 'text-right tabular-nums whitespace-nowrap', c.nowrap && 'whitespace-nowrap')}
                >
                  {row.cells[c.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * @param {{card: NonNullable<Row['card']>}} props
 */
function RowCard({ card }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="line-clamp-2 min-w-0 font-medium">{card.title}</div>
        {card.value !== undefined && <div className="shrink-0 text-right tabular-nums">{card.value}</div>}
      </div>
      {card.meta && card.meta.length > 0 && (
        <div className="text-sm text-muted-foreground">
          {card.meta.filter(Boolean).map((part, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              {part}
            </span>
          ))}
        </div>
      )}
      {card.extra}
    </>
  );
  const class_name = 'flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm';
  if (card.href) {
    return (
      <Link href={card.href} className={cn(class_name, 'hover:bg-accent focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]')}>
        {body}
      </Link>
    );
  }
  return <div className={class_name}>{body}</div>;
}
