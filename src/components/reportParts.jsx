// @ts-check
// What every report page has besides its tree: the period picker, the note on dates before the
// books start, the check that a report agrees, and the lines that sum it up. No 'use client':
// a plain GET form and links, as the chart's filters are, so they work before any script loads.

import Link from 'next/link';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { formatAmount, formatDate } from '../web/format.js';
import { financialYearPresets } from '../web/period.js';

/**
 * The date or period a report is for, as the Ledger app's picker: an as-at date, or a from-to
 * range with the financial year's quarters and the whole year as presets. It lives in the URL
 * (date, or date_from and date_to); Show submits the dates, a preset is a link.
 * @param {{base: string, date?: string, date_from?: string, date_to?: string}} props - `base` is
 *   the report's path; pass `date` for a date, `date_from` and `date_to` for a period
 */
export function PeriodPicker({ base, date, date_from, date_to }) {
  const field = 'flex flex-col gap-1 text-sm text-muted-foreground';
  if (date !== undefined) {
    return (
      <form method="get" action={base} aria-label="Date" className="flex flex-wrap items-end gap-2">
        <label className={field}>
          As at
          {/* Keyed by the value, so a link to another date resets it. */}
          <Input key={date} type="date" name="date" defaultValue={date} required className="w-44" />
        </label>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>
    );
  }
  const presets = financialYearPresets(date_to ?? '');
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
      <form method="get" action={base} aria-label="Period" className="flex flex-wrap items-end gap-2">
        <label className={field}>
          From
          <Input key={date_from} type="date" name="date_from" defaultValue={date_from} required className="w-40 sm:w-44" />
        </label>
        <label className={field}>
          To
          <Input key={date_to} type="date" name="date_to" defaultValue={date_to} required className="w-40 sm:w-44" />
        </label>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>
      <nav aria-label="Financial year presets" className="flex flex-wrap gap-1 sm:ml-2">
        {presets.map((p) => {
          const current = p.from === date_from && p.to === date_to;
          return (
            <Button key={p.label} asChild size="sm" variant={current ? 'secondary' : 'outline'}>
              <Link href={`${base}?${new URLSearchParams({ date_from: p.from, date_to: p.to })}`} aria-current={current ? 'true' : undefined}>
                {p.label}
              </Link>
            </Button>
          );
        })}
      </nav>
    </div>
  );
}

/**
 * Says the books start later than the date or period asked for, so the figures before that
 * date are only the opening balances. Nothing when they don't.
 * @param {{books_from: string|null, from: string}} props - `from` is the report's date or the period's start
 */
export function BooksFromNote({ books_from, from }) {
  if (!books_from || from >= books_from) return null;
  return (
    <p className="text-sm text-muted-foreground">
      The books start on {formatDate(books_from)}: before that there are only the opening balances.
    </p>
  );
}

/**
 * Whether a report agrees with itself (debits equal credits, the sides balance): a line with a
 * success badge, or an error that says by how much.
 * @param {{difference_paise: number, agrees: string, title: string}} props - `agrees` says
 *   what agrees; `title` names what's off ("Debits and credits differ")
 */
export function CheckLine({ difference_paise, agrees, title }) {
  if (difference_paise === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="success">Agrees</Badge>
        <span>{agrees}</span>
      </div>
    );
  }
  return <AlertBox color="danger" title={title} message={`Off by ${formatAmount(Math.abs(difference_paise))}. Every voucher balances, so this points to a bug in the report.`} />;
}

/**
 * The lines a report sums up to (gross profit, net profit, opening to closing), label left,
 * amount right; the last one strong.
 * @param {{lines: {label: string, paise: number}[], label: string}} props - `label` names the list
 */
export function SummaryLines({ lines, label }) {
  return (
    <dl aria-label={label} className="rounded-md border text-sm">
      {lines.map((line, i) => {
        const last = i === lines.length - 1;
        return (
          <div key={line.label} className={cn('flex items-baseline justify-between gap-3 px-3 py-2', i > 0 && 'border-t', last && 'font-semibold')}>
            <dt>{line.label}</dt>
            <dd className="whitespace-nowrap tabular-nums">{formatAmount(line.paise)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * What a page shows while its company's mirror can't be read yet. The words are the local
 * mirror's (an older tally-sync wrote the file) unless `title` and `message` give the mirror's
 * own (the cloud's: waiting for the agent's next upload).
 * @param {{what?: string, plural?: boolean, title?: string, message?: string|React.ReactElement}} props -
 *   `what` is what the page shows, as the message names it ("trial balance", "ledgers" with `plural`)
 */
export function WaitingForSync({ what = 'page', plural = false, title = 'Waiting for the next sync', message }) {
  return (
    <AlertBox
      color="info"
      title={title}
      message={
        message ??
        `An older version of tally-sync wrote this company's mirror. The next sync, in a few minutes, rewrites it, and the ${what} ${plural ? 'show' : 'shows'} here then.`
      }
    />
  );
}

/**
 * A statement's two sides (Liabilities and Assets), side by side as Tally lays them out, and
 * stacked when the content area is narrower than 48rem: on phones, and beside an open sidebar on
 * a small laptop, where each side would be too narrow for its names and figures.
 * @param {{children: React.ReactNode}} props - the two sides
 */
export function StatementSides({ children }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @3xl:grid-cols-2">{children}</div>
    </div>
  );
}
