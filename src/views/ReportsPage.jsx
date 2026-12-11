// @ts-check
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import MainContainer from '../components/MainContainer.jsx';

/** The four reports, in the sidebar's order, each with what it answers. */
const REPORTS = [
  { slug: 'trial-balance', title: 'Trial balance', description: 'Every group and ledger with its balance at a date, in Dr and Cr columns that total equal.' },
  { slug: 'balance-sheet', title: 'Balance sheet', description: "Liabilities beside assets at a date, as Tally lays them out, with Profit & Loss A/c on the liabilities side." },
  { slug: 'profit-loss', title: 'Profit and loss', description: 'Income and expenses for a period: the trading account down to gross profit, then indirect items down to net profit.' },
  { slug: 'cash-flow', title: 'Cash flow', description: 'Money into and out of cash and bank for a period, by the group on the other side of each voucher.' },
];

/**
 * A company's reports, as the Ledger app's index lists them: one card each, linking to it.
 * Not found when the mirror has no company; the index shows while it waits for a sync.
 * @param {{mirror: import('./mirror.js').Mirror}} props
 */
export default async function ReportsPage({ mirror }) {
  if (!(await mirror.read(async () => true))) notFound();
  const { company_href } = mirror;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Reports' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <PageHeader header="Reports" />
        <ul className="grid max-w-3xl gap-3 sm:grid-cols-2">
          {REPORTS.map((report) => (
            <li key={report.slug} className="flex">
              <Link
                href={`${company_href}/reports/${report.slug}`}
                className="flex-1 rounded-md border bg-card p-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <h2 className="font-medium">{report.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{report.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </MainContainer>
    </>
  );
}
