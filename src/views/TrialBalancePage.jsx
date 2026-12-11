// @ts-check
import { notFound } from 'next/navigation';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import MainContainer from '../components/MainContainer.jsx';
import ReportTree from '../components/ReportTree.jsx';
import { BooksFromNote, CheckLine, PeriodPicker, WaitingForSync } from '../components/reportParts.jsx';
import { drCrFigures, reportRows } from '../components/reportRows.js';
import { formatDate } from '../web/format.js';
import { reportPeriod } from '../web/period.js';
import { readTrialBalance } from '../web/reports.js';

/**
 * The trial balance at a date (?date=, today by default), as Tally's: every primary group with
 * its balance in a Dr or a Cr column, opening to its groups and ledgers, the totals at the foot
 * and whether they agree. Income and expenses count from the start of the date's financial year.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {date?: string}}} props
 */
export default async function TrialBalancePage({ mirror, search = {} }) {
  const { date } = reportPeriod(search);
  const report = await mirror.read((db) => readTrialBalance(db, { date }));
  if (!report) notFound();

  const { company_href } = mirror;
  const base = `${company_href}/reports/trial-balance`;

  return (
    <>
      <AppBreadcrumbs
        breadcrumbs={[...mirror.crumbs, { text: 'Reports', href: `${company_href}/reports` }, { text: 'Trial balance' }]}
      />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header="Trial balance" />
          {report !== 'outdated' && (
            <p className="text-sm text-muted-foreground">
              As at {formatDate(report.date)} · income and expenses from {formatDate(report.year_start)}
            </p>
          )}
        </div>
        <PeriodPicker base={base} date={date} />
        {report === 'outdated' ? (
          (mirror.waiting ?? <WaitingForSync what="trial balance" />)
        ) : (
          <div className="flex max-w-4xl flex-col gap-3">
            <BooksFromNote books_from={report.books_from} from={report.date} />
            <ReportTree
              title="Account"
              heading={false}
              open_depth={0}
              columns={['Dr', 'Cr']}
              rows={reportRows(report.tree, company_href, drCrFigures)}
              total={{ label: 'Total', amounts: [0 - report.debit_paise, report.credit_paise] }}
              empty="No group or ledger has a balance at this date."
            />
            <CheckLine difference_paise={report.debit_paise + report.credit_paise} agrees="Debits equal credits." title="Debits and credits differ" />
          </div>
        )}
      </MainContainer>
    </>
  );
}
