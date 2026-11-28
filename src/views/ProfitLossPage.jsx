// @ts-check
import { notFound } from 'next/navigation';
import AppBreadcrumbs from '@fob/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@fob/lib-ui/components/PageHeader';
import MainContainer from '../components/MainContainer.jsx';
import ReportTree from '../components/ReportTree.jsx';
import { BooksFromNote, PeriodPicker, SummaryLines, WaitingForSync } from '../components/reportParts.jsx';
import { creditFigure, debitFigure, reportRows } from '../components/reportRows.js';
import { formatDate } from '../web/format.js';
import { reportPeriod } from '../web/period.js';
import { readProfitAndLoss } from '../web/reports.js';

/** @typedef {import('../web/chart.js').ChartNode} ChartNode */

const sumOf = (/** @type {ChartNode[]} */ nodes) => nodes.reduce((total, n) => total + n.closing_paise, 0);

/**
 * A profit or a loss, named as such, as a positive amount.
 * @param {string} word - "Gross" or "Net"
 * @param {number} paise - negative is a loss
 */
const result = (word, paise) => ({ label: `${word} ${paise < 0 ? 'loss' : 'profit'}`, paise: Math.abs(paise) });

/**
 * Profit and loss for a period (?date_from=&date_to=, the financial year to date by default), in
 * Tally's two parts: the trading account (the groups that affect gross profit) down to gross
 * profit, then indirect incomes and expenses down to net profit. Income and expenses both show
 * as positive amounts; a figure against its side has a minus.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {date_from?: string, date_to?: string}}} props
 */
export default async function ProfitLossPage({ mirror, search = {} }) {
  const { date_from, date_to } = reportPeriod(search);
  const report = await mirror.read((db) => readProfitAndLoss(db, { from: date_from, to: date_to }));
  if (!report) notFound();

  const { company_href } = mirror;
  const base = `${company_href}/reports/profit-loss`;

  return (
    <>
      <AppBreadcrumbs
        breadcrumbs={[...mirror.crumbs, { text: 'Reports', href: `${company_href}/reports` }, { text: 'Profit and loss' }]}
      />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header="Profit and loss" />
          <p className="text-sm text-muted-foreground">
            {formatDate(date_from)} to {formatDate(date_to)}
          </p>
        </div>
        <PeriodPicker base={base} date_from={date_from} date_to={date_to} />
        {report === 'outdated' ? (
          (mirror.waiting ?? <WaitingForSync what="profit and loss" />)
        ) : (
          <div className="flex max-w-4xl flex-col gap-4">
            <BooksFromNote books_from={report.books_from} from={date_from} />
            <Part title="Trading income" nodes={report.trading.income} company_href={company_href} side="credit" />
            <Part title="Trading expenses" nodes={report.trading.expense} company_href={company_href} side="debit" />
            <SummaryLines label="Gross profit" lines={[result('Gross', report.gross_profit_paise)]} />
            <Part title="Indirect income" nodes={report.indirect.income} company_href={company_href} side="credit" />
            <Part title="Indirect expenses" nodes={report.indirect.expense} company_href={company_href} side="debit" />
            <SummaryLines
              label="Net profit"
              lines={[
                result('Gross', report.gross_profit_paise),
                { label: 'Add indirect income', paise: sumOf(report.indirect.income) },
                { label: 'Less indirect expenses', paise: 0 - sumOf(report.indirect.expense) },
                result('Net', report.net_profit_paise),
              ]}
            />
          </div>
        )}
      </MainContainer>
    </>
  );
}

/**
 * One part of the statement: its primary groups opening to their groups and ledgers, and its total.
 * @param {{title: string, nodes: ChartNode[], company_href: string, side: 'credit'|'debit'}} props
 */
function Part({ title, nodes, company_href, side }) {
  const figure = side === 'credit' ? creditFigure : debitFigure;
  return (
    <ReportTree
      title={title}
      columns={['']}
      rows={reportRows(nodes, company_href, figure)}
      total={{ label: 'Total', amounts: figure(sumOf(nodes)) }}
      empty="Nothing in this period."
    />
  );
}
