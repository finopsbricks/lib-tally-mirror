// @ts-check
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { allocatesText } from '../components/costCentreCells.jsx';
import CostCentresTable from '../components/CostCentresTable.jsx';
import DetailFields from '../components/DetailFields.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import Section from '../components/Section.jsx';
import { readCostCategory } from '../web/costCentres.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * One cost category: which lines Tally lets allocate to it (income and expense lines,
 * balance-sheet lines), and its cost centres with their allocations and net amount.
 * @param {{mirror: import('./mirror.js').Mirror, category_guid: string}} props
 *   `category_guid` as in the URL
 */
export default async function CostCategoryPage({ mirror, category_guid: raw_category_guid }) {
  const category_guid = decodeURIComponent(raw_category_guid);
  const view = await mirror.read((db) => readCostCategory(db, category_guid));
  if (!view) notFound();

  const { company_href } = mirror;
  const crumbs = (/** @type {string} */ last) => [
    ...mirror.crumbs,
    { text: 'Cost categories', href: `${company_href}/cost-categories` },
    { text: last },
  ];

  if (view === 'outdated') {
    return (
      <>
        <AppBreadcrumbs breadcrumbs={crumbs('Cost category')} />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Cost category" />
          {mirror.waiting ?? <WaitingForSync what="cost category" />}
        </MainContainer>
      </>
    );
  }

  const { category, summary, centres } = view;
  const yes_no = (/** @type {boolean} */ v) => (v ? 'Yes' : 'No');

  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs(summary.name)} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={summary.name} />
          <p className="text-sm text-muted-foreground">
            {COUNT.format(summary.centres)} {summary.centres === 1 ? 'cost centre' : 'cost centres'} · {COUNT.format(summary.allocations)}{' '}
            {summary.allocations === 1 ? 'allocation' : 'allocations'} · Allocates {allocatesText(summary).toLowerCase()}
          </p>
        </div>

        <DetailFields
          title="Details"
          id="details"
          fields={[
            { label: 'Allocates income and expense lines', value: yes_no(summary.allocate_revenue) },
            { label: 'Allocates balance-sheet lines', value: yes_no(summary.allocate_non_revenue) },
            { label: 'GUID', value: String(category.guid), mono: true },
          ]}
        />

        <Section title="Cost centres" id="cost-centres">
          {centres.length === 0 ? (
            <p className="text-sm text-muted-foreground">No cost centre is in this category.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Allocations and their net amount, on vouchers that reach the books.</p>
              <CostCentresTable rows={centres} company_href={company_href} show_category={false} />
            </>
          )}
        </Section>
      </MainContainer>
    </>
  );
}
