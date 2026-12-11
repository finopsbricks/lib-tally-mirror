// @ts-check
import { Fragment } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import DetailFields, { NotInBooksTag } from '../components/DetailFields.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import Section from '../components/Section.jsx';
import VoucherTypeVouchers from '../components/VoucherTypeVouchers.jsx';
import { VoucherTypeLink, dayBookHref } from '../components/voucherTypeCells.jsx';
import { readVoucherType, readVouchers } from '../web/vouchers.js';

const COUNT = new Intl.NumberFormat('en-IN');

/** How many of the type's latest vouchers the page shows; the rest are in the day book. */
const LATEST = 20;

/**
 * One voucher type: what it's built on, up to its base type, and whether it posts; its
 * numbering; the types built on it; and its latest vouchers, with a link to all of them in
 * the day book filtered to it (which takes in the types built on it too).
 * @param {{mirror: import('./mirror.js').Mirror, type_guid: string}} props
 *   `type_guid` as in the URL
 */
export default async function VoucherTypePage({ mirror, type_guid: raw_type_guid }) {
  const type_guid = decodeURIComponent(raw_type_guid);
  const view = await mirror.read((db) => readVoucherType(db, type_guid));
  if (!view) notFound();

  const { company_href } = mirror;
  const crumbs = (/** @type {string} */ last) => [
    ...mirror.crumbs,
    { text: 'Voucher types', href: `${company_href}/voucher-types` },
    { text: last },
  ];

  if (view === 'outdated') {
    return (
      <>
        <AppBreadcrumbs breadcrumbs={crumbs('Voucher type')} />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Voucher type" />
          {mirror.waiting ?? <WaitingForSync what="voucher type" />}
        </MainContainer>
      </>
    );
  }

  const { voucher_type, summary, chain, built_on_it } = view;
  const day_book = await mirror.read((db) => readVouchers(db, { type: type_guid }));
  const vouchers = day_book && day_book !== 'outdated' ? day_book : { rows: [], total: 0 };
  const latest = vouchers.rows.slice(0, LATEST);
  const all_href = dayBookHref(company_href, type_guid);
  const takes_in_others = built_on_it.length > 0;

  const built_on = chain.length ? (
    <span>
      {chain.map((t, i) => (
        <Fragment key={t.guid || t.name}>
          {i > 0 && <span aria-hidden="true"> › </span>}
          <VoucherTypeLink voucher_type={t} company_href={company_href} />
        </Fragment>
      ))}
    </span>
  ) : (
    'Built-in type'
  );

  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs(summary.name)} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={summary.name} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>
              {[chain.length ? `Built on ${chain[0].name}` : 'Built-in type', chain.length > 0 && `Base ${summary.base}`, `${COUNT.format(summary.vouchers)} ${summary.vouchers === 1 ? 'voucher' : 'vouchers'}`]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {!summary.posts && <NotInBooksTag />}
          </div>
        </div>

        <DetailFields
          title="Details"
          id="details"
          fields={[
            { label: 'Built on', value: built_on, wide: chain.length > 1 },
            { label: 'Base type', value: summary.base },
            { label: 'Posts', value: summary.posts ? 'Yes, reaches the books' : 'No, kept out of the books' },
            { label: 'Numbering method', value: summary.numbering_method },
            { label: 'Vouchers', value: COUNT.format(summary.vouchers) },
            { label: 'GUID', value: String(voucher_type.guid), mono: true },
          ]}
        />

        {takes_in_others && (
          <Section title="Types built on it" id="built-on-it">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {built_on_it.map((t) => (
                <li key={t.guid}>
                  <VoucherTypeLink voucher_type={t} company_href={company_href} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Vouchers" id="vouchers">
          {vouchers.total === 0 ? (
            <p className="text-sm text-muted-foreground">{takes_in_others ? 'No voucher of this type or a type built on it.' : 'No voucher of this type.'}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {vouchers.total > latest.length ? `The latest ${COUNT.format(latest.length)} of ${COUNT.format(vouchers.total)}` : `${COUNT.format(vouchers.total)} ${vouchers.total === 1 ? 'voucher' : 'vouchers'}`}
                {takes_in_others ? ', with those of the types built on it' : ''}, newest first.
              </p>
              <VoucherTypeVouchers vouchers={latest} company_href={company_href} show_type={takes_in_others} />
              {vouchers.total > latest.length && (
                <div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={all_href}>All {COUNT.format(vouchers.total)} vouchers</Link>
                  </Button>
                </div>
              )}
            </>
          )}
        </Section>
      </MainContainer>
    </>
  );
}
