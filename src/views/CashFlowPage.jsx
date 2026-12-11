// @ts-check
import { notFound } from 'next/navigation';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import MainContainer from '../components/MainContainer.jsx';
import ReportTree from '../components/ReportTree.jsx';
import { ledgerHref } from '../components/ledgerCells.jsx';
import { BooksFromNote, CheckLine, PeriodPicker, SummaryLines, WaitingForSync } from '../components/reportParts.jsx';
import { groupHref } from '../components/reportRows.js';
import { formatDate } from '../web/format.js';
import { reportPeriod } from '../web/period.js';
import { readCashFlow } from '../web/reports.js';

/** A flow's figure as a positive amount, blank when there was none: money out is negative in the answer. */
const flow = (/** @type {number} */ paise) => (paise === 0 ? null : Math.abs(paise));

/** Money held, which the answer gives in Tally's sign (a debit is negative), as a positive amount. */
const held = (/** @type {number} */ paise) => 0 - paise;

/**
 * The cash flow for a period (?date_from=&date_to=, the financial year to date by default): the
 * cash and bank ledgers from opening to closing, then the money in and out of them by the group
 * on the other side of each voucher, each group opening to its ledgers, and the lines from the
 * opening balance to the closing one. Transfers between cash and bank net out. The answer is in
 * Tally's sign (money held is a debit, negative; money out is the other side's debits, negative);
 * the page shows money held and moved as positive amounts, as it always has.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {date_from?: string, date_to?: string}}} props
 */
export default async function CashFlowPage({ mirror, search = {} }) {
  const { date_from, date_to } = reportPeriod(search);
  const report = await mirror.read((db) => readCashFlow(db, { date_from, date_to }));
  if (!report) notFound();

  const { company_href } = mirror;
  const base = `${company_href}/reports/cash-flow`;
  const accounts_closing = report === 'outdated' ? 0 : report.accounts.reduce((total, a) => total + a.closing_paise, 0);

  return (
    <>
      <AppBreadcrumbs
        breadcrumbs={[...mirror.crumbs, { text: 'Reports', href: `${company_href}/reports` }, { text: 'Cash flow' }]}
      />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header="Cash flow" />
          <p className="text-sm text-muted-foreground">
            {formatDate(date_from)} to {formatDate(date_to)}
          </p>
        </div>
        <PeriodPicker base={base} date_from={date_from} date_to={date_to} />
        {report === 'outdated' ? (
          (mirror.waiting ?? <WaitingForSync what="cash flow" />)
        ) : (
          <div className="flex max-w-4xl flex-col gap-4">
            <BooksFromNote books_from={report.books_from} from={date_from} />
            <ReportTree
              title="Cash and bank"
              columns={['Opening', 'Closing']}
              rows={report.accounts.map((a) => ({
                key: a.ledger.name,
                name: a.ledger.name,
                href: a.ledger.guid ? ledgerHref(company_href, a.ledger.guid) : undefined,
                amounts: [held(a.opening_paise), held(a.closing_paise)],
                children: [],
              }))}
              total={{ label: 'Total', amounts: [held(report.opening_paise), held(accounts_closing)] }}
              empty="No cash or bank ledger holds anything in this period."
            />
            <ReportTree
              title="Money in and out"
              columns={['In', 'Out']}
              tones={['in', 'out']}
              open_depth={0}
              rows={report.groups.map((g) => ({
                key: g.group?.name ?? '',
                name: g.group?.name ?? 'Without a group',
                href: g.group?.guid ? groupHref(company_href, g.group.guid) : undefined,
                amounts: [flow(g.inflow_paise), flow(g.outflow_paise)],
                children: g.ledgers.map((l) => ({
                  key: l.ledger.name,
                  name: l.ledger.name,
                  href: l.ledger.guid ? ledgerHref(company_href, l.ledger.guid) : undefined,
                  amounts: [flow(l.inflow_paise), flow(l.outflow_paise)],
                  children: [],
                })),
              }))}
              total={{ label: 'Total', amounts: [report.inflow_paise, 0 - report.outflow_paise] }}
              empty="No money moved in or out of cash and bank in this period."
            />
            <SummaryLines
              label="Opening to closing"
              lines={[
                { label: 'Opening balance', paise: held(report.opening_paise) },
                { label: 'Add money in', paise: report.inflow_paise },
                { label: 'Less money out', paise: 0 - report.outflow_paise },
                { label: 'Closing balance', paise: held(report.closing_paise) },
              ]}
            />
            <CheckLine
              difference_paise={report.closing_paise - accounts_closing}
              agrees="The closing balance equals the cash and bank ledgers' balances."
              title="The closing balance differs from the cash and bank ledgers"
            />
          </div>
        )}
      </MainContainer>
    </>
  );
}
