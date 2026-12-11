// @ts-check
import { notFound } from 'next/navigation';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import MainContainer from '../components/MainContainer.jsx';
import ReportTree from '../components/ReportTree.jsx';
import { ledgerHref } from '../components/ledgerCells.jsx';
import { BooksFromNote, CheckLine, PeriodPicker, StatementSides, WaitingForSync } from '../components/reportParts.jsx';
import { creditFigure, debitFigure, reportRows } from '../components/reportRows.js';
import { formatDate } from '../web/format.js';
import { reportPeriod } from '../web/period.js';
import { readBalanceSheet } from '../web/reports.js';

/**
 * The balance sheet at a date (?date=, today by default), in Tally's layout: Liabilities beside
 * Assets, each side's primary groups opening to their groups and ledgers. Tally has no equity:
 * Capital Account is among the liabilities, and Profit & Loss A/c closes that side with its
 * opening balance and the current period under it. The answer is in Tally's sign (a debit is
 * negative); the page shows liabilities with credits positive and assets with debits positive,
 * so a figure against its side shows with a minus. The sides stack when the
 * content area is narrower than 48rem.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {date?: string}}} props
 */
export default async function BalanceSheetPage({ mirror, search = {} }) {
  const { date } = reportPeriod(search);
  const report = await mirror.read((db) => readBalanceSheet(db, { date }));
  if (!report) notFound();

  const { company_href } = mirror;
  const base = `${company_href}/reports/balance-sheet`;

  return (
    <>
      <AppBreadcrumbs
        breadcrumbs={[...mirror.crumbs, { text: 'Reports', href: `${company_href}/reports` }, { text: 'Balance sheet' }]}
      />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header="Balance sheet" />
          {report !== 'outdated' && (
            <p className="text-sm text-muted-foreground">
              As at {formatDate(date)} · current period from {formatDate(report.year_start)}
            </p>
          )}
        </div>
        <PeriodPicker base={base} date={date} />
        {report === 'outdated' ? (
          (mirror.waiting ?? <WaitingForSync what="balance sheet" />)
        ) : (
          <div className="flex max-w-6xl flex-col gap-3">
            <BooksFromNote books_from={report.books_from} from={date} />
            <StatementSides>
                <ReportTree
                  title="Liabilities"
                  columns={['']}
                  rows={[
                    ...reportRows(report.liabilities, company_href, creditFigure),
                    {
                      key: 'profit-and-loss',
                      name: 'Profit & Loss A/c',
                      href: report.profit_and_loss.guid ? ledgerHref(company_href, report.profit_and_loss.guid) : undefined,
                      amounts: [report.profit_and_loss.closing_paise],
                      children: [
                        { key: 'opening', name: 'Opening balance', amounts: [report.profit_and_loss.opening_paise], children: [] },
                        { key: 'current', name: 'Current period', amounts: [report.profit_and_loss.current_paise], children: [] },
                      ],
                    },
                  ]}
                  total={{ label: 'Total', amounts: [report.liabilities_paise] }}
                />
                <ReportTree
                  title="Assets"
                  columns={['']}
                  rows={reportRows(report.assets, company_href, debitFigure)}
                  total={{ label: 'Total', amounts: debitFigure(report.assets_paise) }}
                  empty="No assets at this date."
                />
            </StatementSides>
            <CheckLine difference_paise={report.difference_paise} agrees="Liabilities equal assets." title="The sides differ" />
          </div>
        )}
      </MainContainer>
    </>
  );
}
