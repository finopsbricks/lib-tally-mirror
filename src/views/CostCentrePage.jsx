// @ts-check
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { Card } from '@alexjv89/lib-ui/primitives/card';
import CostCentreAllocations from '../components/CostCentreAllocations.jsx';
import CostCentreLedgers from '../components/CostCentreLedgers.jsx';
import { CostCategoryLink, CostCentreLink } from '../components/costCentreCells.jsx';
import DetailFields from '../components/DetailFields.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import Section from '../components/Section.jsx';
import { readCostCentre } from '../web/costCentres.js';
import { formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * One cost centre: its path (the centres above it) and category, its net amount, the centres
 * under it, its totals by ledger and its allocations (100 a page, `?page=`), each on the
 * voucher line it splits.
 * @param {{mirror: import('./mirror.js').Mirror, centre_guid: string, search?: {page?: string}}} props
 *   `centre_guid` as in the URL
 */
export default async function CostCentrePage({ mirror, centre_guid: raw_centre_guid, search = {} }) {
  const centre_guid = decodeURIComponent(raw_centre_guid);
  const view = await mirror.read((db) => readCostCentre(db, centre_guid, { page: Number(search.page) || 1 }));
  if (!view) notFound();

  const { company_href } = mirror;
  const crumbs = (/** @type {string} */ last) => [
    ...mirror.crumbs,
    { text: 'Cost centres', href: `${company_href}/cost-centres` },
    { text: last },
  ];

  if (view === 'outdated') {
    return (
      <>
        <AppBreadcrumbs breadcrumbs={crumbs('Cost centre')} />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Cost centre" />
          {mirror.waiting ?? <WaitingForSync what="cost centre" />}
        </MainContainer>
      </>
    );
  }

  const { cost_centre, summary, path, children, by_ledger, allocations, total, page, page_size } = view;
  const allocations_text = `${COUNT.format(total)} ${total === 1 ? 'allocation' : 'allocations'}`;
  const not_in_books = total - summary.allocations;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs(summary.name)} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={summary.name} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {path.length > 0 && (
              <span className="break-words">
                {path.map((c, i) => (
                  <Fragment key={c.guid || c.name}>
                    {i > 0 && <span aria-hidden="true"> › </span>}
                    <CostCentreLink centre={c} company_href={company_href} />
                  </Fragment>
                ))}
              </span>
            )}
            {summary.category && (
              <span>
                {path.length > 0 && '· '}Category <CostCategoryLink category={summary.category} company_href={company_href} />
              </span>
            )}
          </div>
        </div>

        <div className="grid items-start gap-4 md:grid-cols-[1fr_auto]">
          <SummaryCard amount_paise={summary.amount_paise} allocations={summary.allocations} ledgers={by_ledger.length} not_in_books={not_in_books} />
          <div className="flex min-w-0 flex-col gap-4 md:order-first">
            <DetailFields
              title="Details"
              id="details"
              fields={[
                { label: 'Category', value: summary.category ? <CostCategoryLink category={summary.category} company_href={company_href} /> : '' },
                { label: 'Parent', value: summary.parent ? <CostCentreLink centre={summary.parent} company_href={company_href} /> : 'None (top level)' },
                { label: 'GUID', value: String(cost_centre.guid), mono: true },
              ]}
            />
            {children.length > 0 && (
              <Section title="Cost centres under it" id="children">
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {children.map((c) => (
                    <li key={c.guid}>
                      <CostCentreLink centre={c} company_href={company_href} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>

        <Section title="Totals by ledger" id="by-ledger">
          {by_ledger.length === 0 ? (
            <p className="text-sm text-muted-foreground">No voucher that reaches the books allocates to this cost centre.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Net by ledger on vouchers that reach the books, largest first.</p>
              <CostCentreLedgers totals={by_ledger} company_href={company_href} />
            </>
          )}
        </Section>

        <Section title="Allocations" id="allocations">
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">No voucher line allocates to this cost centre.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {allocations_text}, newest first{not_in_books > 0 ? `; ${COUNT.format(not_in_books)} not in books, left out of the totals` : ''}.
              </p>
              {allocations.length === 0 ? (
                <p className="text-sm text-muted-foreground">This page is past the last allocation.</p>
              ) : (
                <CostCentreAllocations allocations={allocations} company_href={company_href} />
              )}
              {total > page_size && <Pagination total={total} pageSize={page_size} page={page} />}
            </>
          )}
        </Section>
      </MainContainer>
    </>
  );
}

/**
 * The cost centre's net amount as Dr or Cr, with its allocation and ledger counts. An in-page
 * surface: a hairline border, no shadow (design-standards Depth), as the ledger's balance card.
 * @param {{amount_paise: number, allocations: number, ledgers: number, not_in_books: number}} props
 */
function SummaryCard({ amount_paise, allocations, ledgers, not_in_books }) {
  const row = 'flex justify-between gap-6';
  return (
    <Card className="gap-3 p-4 shadow-none md:min-w-64">
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Net amount</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(amount_paise) || '0.00'}</div>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        <div className={row}>
          <dt className="text-muted-foreground">Allocations</dt>
          <dd className="tabular-nums">{COUNT.format(allocations)}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Ledgers</dt>
          <dd className="tabular-nums">{COUNT.format(ledgers)}</dd>
        </div>
        {not_in_books > 0 && (
          <div className={row}>
            <dt className="text-muted-foreground">Not in books</dt>
            <dd className="tabular-nums">{COUNT.format(not_in_books)}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}
