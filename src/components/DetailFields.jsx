// @ts-check
// The details of a master (a voucher type, a cost category, a cost centre) as a label over
// its value, laid out as the ledger page's details are. No 'use client': server pages use it.

import { Badge } from '@alexjv89/lib-ui/primitives/badge';

/**
 * @typedef {Object} DetailField
 * @property {string} label
 * @property {React.ReactNode} value - '' or null shows a dash
 * @property {boolean} [mono] - a GUID
 * @property {boolean} [wide] - takes the whole row
 */

/**
 * A titled list of fields, two a row (three from `lg`).
 * @param {{title: string, id: string, fields: DetailField[]}} props
 */
export default function DetailFields({ title, id, fields }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <h4 id={id} className="text-base font-semibold">
        {title}
      </h4>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-3 lg:gap-x-8">
        {fields.map((f) => (
          <div key={f.label} className={f.wide ? 'col-span-full min-w-0' : 'min-w-0'}>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">{f.label}</dt>
            <dd className={f.mono ? 'font-mono text-xs [overflow-wrap:anywhere]' : 'break-words'}>{f.value === '' || f.value === null || f.value === undefined ? '—' : f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The tag a voucher (or its type) gets when it doesn't reach the books, as on the ledger's entries. */
export function NotInBooksTag() {
  return (
    <Badge variant="outline" className="font-normal text-muted-foreground">
      Not in books
    </Badge>
  );
}
