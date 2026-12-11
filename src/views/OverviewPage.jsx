// @ts-check
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import MainContainer from '../components/MainContainer.jsx';
import RowsTable from '../components/RowsTable.jsx';
import Section from '../components/Section.jsx';
import TextLink from '../components/TextLink.jsx';
import { formatMoney, tieOutVerdict } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/** Tally's objects in a company, as the sidebar lists them, with the table that counts each. */
const OBJECT_SECTIONS = [
  {
    label: 'Masters',
    items: [
      { label: 'Chart of accounts', path: 'chart', table: null },
      { label: 'Groups', path: 'groups', table: 'mst_group' },
      { label: 'Ledgers', path: 'ledgers', table: 'mst_ledger' },
      { label: 'Voucher types', path: 'voucher-types', table: 'mst_vouchertype' },
      { label: 'Cost categories', path: 'cost-categories', table: 'mst_cost_category' },
      { label: 'Cost centres', path: 'cost-centres', table: 'mst_cost_centre' },
    ],
  },
  { label: 'Transactions', items: [{ label: 'Vouchers', path: 'vouchers', table: 'trn_voucher' }] },
];

/**
 * A company's overview: its name, sync state and facts, whether it ties out to Tally, and its
 * masters and transactions, each linking to its list. What only one mirror has goes in the
 * slots: `notice` under the header (a failed sync, nothing mirrored yet), `health` above the
 * tie-out (the cloud's agent, Tally and company), `history` under it (the local recent syncs,
 * the cloud's uploads).
 * @param {{
 *   crumbs: {text: string, href?: string}[],
 *   company_href: string,
 *   name: string,
 *   badge?: React.ReactElement,
 *   meta?: string[],
 *   notice?: React.ReactNode,
 *   health?: React.ReactNode,
 *   history?: React.ReactNode,
 *   mirror: import('../web/company.js').CompanyMirror|null,
 *   scroll_area?: boolean,
 * }} props - `mirror` is null while nothing is mirrored: no tie-out and no objects then
 */
export default function OverviewPage({ crumbs, company_href, name, badge, meta = [], notice, health, history, mirror, scroll_area }) {
  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs} />
      <MainContainer scroll_area={scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={name} RightButtons={badge} />
          {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(' · ')}</p>}
        </div>

        {notice}
        {health}

        {mirror && <TieOut tie_out={mirror.tie_out} />}

        {history}

        {mirror && <ObjectCounts tables={mirror.tables} company_href={company_href} />}
      </MainContainer>
    </>
  );
}

/**
 * The company's masters and transactions, each linking to its list, with how many Tally has.
 * @param {{tables: import('../web/company.js').CompanyMirror['tables'], company_href: string}} props
 */
export function ObjectCounts({ tables, company_href }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {OBJECT_SECTIONS.map((section) => (
        <RowsTable
          key={section.label}
          label={section.label}
          columns={[
            { key: 'name', label: section.label },
            { key: 'count', label: 'In Tally', align: 'right' },
          ]}
          rows={section.items.map((item) => {
            const count = item.table ? tables.find((t) => t.name === item.table)?.rows ?? 0 : null;
            return {
              key: item.path,
              cells: {
                name: <TextLink href={`${company_href}/${item.path}`}>{item.label}</TextLink>,
                count: count === null ? '' : COUNT.format(count),
              },
            };
          })}
        />
      ))}
    </div>
  );
}

/**
 * Does every ledger's balance in the mirror equal Tally's closing balance?
 * @param {{tie_out: import('../books.js').TieOut|null}} props
 */
export function TieOut({ tie_out }) {
  const verdict = tieOutVerdict(tie_out);
  return (
    <Section title="Tie-out" id="tie-out">
      {!tie_out || !verdict ? (
        <p className="text-sm text-muted-foreground">This sync has no tie-out.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={verdict.variant}>{verdict.label}</Badge>
            <span>
              {tie_out.matched
                ? `In sync: every ledger matches Tally (${COUNT.format(tie_out.ledgers)} checked).`
                : `${tie_out.differences.length} of ${COUNT.format(tie_out.ledgers)} ledgers don't match Tally's closing balance.`}
            </span>
          </div>
          {tie_out.differences.length > 0 && (
            <RowsTable
              label="Ledgers that differ from Tally"
              cards
              columns={[
                { key: 'ledger', label: 'Ledger' },
                { key: 'ours', label: 'Mirror', align: 'right' },
                { key: 'tally', label: 'Tally', align: 'right' },
                { key: 'difference', label: 'Difference', align: 'right' },
              ]}
              rows={tie_out.differences.map((d) => ({
                key: d.ledger,
                cells: {
                  ledger: d.ledger,
                  ours: formatMoney(d.ours_paise),
                  tally: formatMoney(d.tally_paise),
                  difference: formatMoney(d.ours_paise - d.tally_paise),
                },
                card: {
                  title: d.ledger,
                  value: formatMoney(d.ours_paise - d.tally_paise),
                  meta: [`Mirror ${formatMoney(d.ours_paise)}`, `Tally ${formatMoney(d.tally_paise)}`],
                },
              }))}
            />
          )}
          <TieOutNotes tie_out={tie_out} />
        </>
      )}
    </Section>
  );
}

/**
 * The parts of the tie-out that don't decide it: Profit & Loss A/c, and vouchers left out.
 * @param {{tie_out: import('../books.js').TieOut}} props
 */
function TieOutNotes({ tie_out }) {
  const notes = [];
  const pl = tie_out.profit_and_loss;
  if (pl && !pl.matched) {
    notes.push(
      `Profit & Loss A/c is ${formatMoney(pl.ours_paise)} here and ${formatMoney(pl.tally_paise)} in Tally. Tally's figure includes the change in stock, which isn't synced, so this ledger is checked apart.`,
    );
  }
  if (tie_out.vouchers_left_out > 0) {
    const n = tie_out.vouchers_left_out;
    notes.push(`${COUNT.format(n)} memorandum or reversing journal ${n === 1 ? 'voucher was' : 'vouchers were'} left out: they don't post to the books.`);
  }
  if (notes.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}
