// @ts-check
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { Card } from '@alexjv89/lib-ui/primitives/card';
import LedgerEntries from '../components/LedgerEntries.jsx';
import { TypeTag } from '../components/ledgerCells.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import RowsTable from '../components/RowsTable.jsx';
import Section from '../components/Section.jsx';
import TextLink from '../components/TextLink.jsx';
import { GroupLink } from '../components/GroupsTable.jsx';
import { CostCentreLink } from '../components/costCentreCells.jsx';
import { readLedger } from '../web/ledger.js';
import { formatDate, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * @typedef {{key: string, label: string, wide?: boolean, mono?: boolean, format?: (value: unknown) => string}} Field
 * @typedef {{id: 'party'|'bank'|'tax'|'general', title: string, fields: Field[]}} DetailSection
 */

const days = (/** @type {unknown} */ value) => (Number(value) ? `${Number(value)} days` : '');

/**
 * A ledger's details by what it is in Tally (docs/architecture/local-mirror.md, The UI): the
 * built-in group on its branch decides which sections apply; General applies to every ledger.
 * @type {DetailSection[]}
 */
const SECTIONS = [
  {
    id: 'party',
    title: 'Party',
    fields: [
      { key: 'mailing_name', label: 'Mailing name' },
      { key: 'mailing_address', label: 'Address', wide: true },
      { key: 'mailing_state', label: 'State' },
      { key: 'mailing_country', label: 'Country' },
      { key: 'mailing_pincode', label: 'Pincode' },
      { key: 'email', label: 'Email' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'pan', label: 'PAN' },
      { key: 'gstin', label: 'GSTIN' },
      { key: 'gst_registration_type', label: 'GST registration type' },
      { key: 'bill_credit_period', label: 'Credit period', format: days },
    ],
  },
  {
    id: 'bank',
    title: 'Bank',
    fields: [
      { key: 'bank_account_holder', label: 'Account holder' },
      { key: 'bank_account_number', label: 'Account number' },
      { key: 'bank_ifsc', label: 'IFSC' },
      { key: 'bank_swift', label: 'SWIFT' },
      { key: 'bank_name', label: 'Bank' },
      { key: 'bank_branch', label: 'Branch' },
    ],
  },
  {
    id: 'tax',
    title: 'Tax',
    fields: [{ key: 'gst_duty_head', label: 'GST duty head' }],
  },
  {
    id: 'general',
    title: 'General',
    fields: [
      { key: 'alias', label: 'Alias' },
      { key: 'description', label: 'Description', wide: true },
      { key: 'notes', label: 'Notes', wide: true },
      { key: 'gst_supply_type', label: 'GST supply type' },
      { key: 'guid', label: 'GUID', mono: true },
    ],
  },
];

/**
 * One ledger, modelled on the Ledger app's account page with Tally's details: its group path
 * and type, its balance, its details by section, its entries with a running balance (100 a
 * page, `?page=`), and its bills and cost centres when it has any.
 * @param {{mirror: import('./mirror.js').Mirror, ledger_guid: string, search?: {page?: string}}} props
 *   `ledger_guid` as in the URL
 */
export default async function LedgerPage({ mirror, ledger_guid: raw_ledger_guid, search = {} }) {
  const ledger_guid = decodeURIComponent(raw_ledger_guid);
  const view = await mirror.read((db) => readLedger(db, ledger_guid, { page: Number(search.page) || 1 }));
  if (!view) notFound();

  const { company_href } = mirror;
  const list_href = `${company_href}/ledgers`;
  const crumbs = (/** @type {string} */ last) => [
    ...mirror.crumbs,
    { text: 'Ledgers', href: list_href },
    { text: last },
  ];

  if (view === 'outdated') {
    return (
      <>
        <AppBreadcrumbs breadcrumbs={crumbs('Ledger')} />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Ledger" />
          {mirror.waiting ?? <WaitingForSync what="ledger" />}
        </MainContainer>
      </>
    );
  }

  const { ledger, path, type, sections, totals, entries, page, page_size, bills, cost_centres } = view;
  const name = String(ledger.name);
  const applies = new Set([...sections, 'general']);
  const lines = `${COUNT.format(totals.lines)} ${totals.lines === 1 ? 'line' : 'lines'}`;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs(name)} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={name} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {path.length > 0 && (
              <span className="break-words">
                {path.map((g, i) => (
                  <Fragment key={g.guid || g.name}>
                    {i > 0 && <span aria-hidden="true"> › </span>}
                    <GroupLink group={g} company_href={company_href} />
                  </Fragment>
                ))}
              </span>
            )}
            <TypeTag type={type} />
          </div>
        </div>

        <div className="grid items-start gap-4 md:grid-cols-[1fr_auto]">
          <BalanceCard totals={totals} lines={lines} />
          <div className="flex min-w-0 flex-col gap-4 md:order-first">
            {SECTIONS.map((section) => (
              <Details key={section.id} section={section} ledger={ledger} applies={applies.has(section.id)} />
            ))}
          </div>
        </div>

        <Section title="Entries" id="entries">
          {totals.lines === 0 ? (
            <p className="text-sm text-muted-foreground">No voucher has a line on this ledger.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {lines}, newest first. The balance runs from the opening of {formatMoney(totals.opening_paise) || '0.00'}; entries not in the books are left out of it.
              </p>
              {entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">This page is past the last entry.</p>
              ) : (
                <LedgerEntries entries={entries} company_href={company_href} />
              )}
              {totals.lines > page_size && <Pagination total={totals.lines} pageSize={page_size} page={page} />}
            </>
          )}
        </Section>

        {bills && <Bills bills={bills} />}

        {cost_centres.length > 0 && (
          <Section title="Cost centres" id="cost-centres">
            <RowsTable
              label="Cost centres"
              cards
              columns={[
                { key: 'cost_centre', label: 'Cost centre' },
                { key: 'lines', label: 'Lines', align: 'right' },
                { key: 'amount', label: 'Amount', align: 'right' },
              ]}
              rows={cost_centres.map((c) => ({
                key: c.cost_centre.guid || c.cost_centre.name,
                cells: { cost_centre: <CostCentreLink centre={c.cost_centre} company_href={company_href} />, lines: COUNT.format(c.lines), amount: formatMoney(c.amount_paise) },
                card: { title: <CostCentreLink centre={c.cost_centre} company_href={company_href} />, value: formatMoney(c.amount_paise), meta: [`${COUNT.format(c.lines)} ${c.lines === 1 ? 'line' : 'lines'}`] },
              }))}
            />
          </Section>
        )}
      </MainContainer>
    </>
  );
}

/**
 * The closing balance as Dr or Cr, with the opening and the period's debits and credits.
 * An in-page surface: a hairline border, no shadow (design-standards Depth).
 * @param {{totals: import('../web/ledger.js').LedgerView['totals'], lines: string}} props
 */
function BalanceCard({ totals, lines }) {
  const row = 'flex justify-between gap-6';
  return (
    <Card className="gap-3 p-4 shadow-none md:min-w-64">
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Closing balance</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(totals.closing_paise) || '0.00'}</div>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        <div className={row}>
          <dt className="text-muted-foreground">Opening</dt>
          <dd className="tabular-nums">{formatMoney(totals.opening_paise) || '0.00'}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Total Dr</dt>
          <dd className="tabular-nums">{formatMoney(0 - totals.debit_paise).replace(/ Cr$/, '')}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Total Cr</dt>
          <dd className="tabular-nums">{formatMoney(totals.credit_paise).replace(/ Cr$/, '')}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Entries</dt>
          <dd className="tabular-nums">{lines}</dd>
        </div>
      </dl>
    </Card>
  );
}

/**
 * One section of the ledger's details. In a section that applies to the ledger, an empty
 * field shows a dash ("this vendor has no GSTIN" is worth seeing); in one that doesn't, only
 * the fields with a value show, and the section only if one has.
 * @param {{section: DetailSection, ledger: Record<string, unknown>, applies: boolean}} props
 */
function Details({ section, ledger, applies }) {
  const shown = section.fields
    .map((f) => ({ ...f, text: f.format ? f.format(ledger[f.key]) : String(ledger[f.key] ?? '').trim() }))
    .filter((f) => applies || f.text);
  if (shown.length === 0) return null;
  const id = `details-${section.id}`;
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <h4 id={id} className="text-base font-semibold">
        {section.title}
      </h4>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-3 lg:gap-x-8">
        {shown.map((f) => (
          <div key={f.key} className={f.wide && f.text ? 'col-span-full min-w-0' : 'min-w-0'}>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">{f.label}</dt>
            <dd className={f.mono ? 'font-mono text-xs [overflow-wrap:anywhere]' : 'whitespace-pre-line break-words'}>{f.text || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * The ledger's bills, as Tally's bill-wise view: each bill's date, due date, opening,
 * movement (New Ref, Agst Ref and Advance lines) and what is pending. A settled bill is muted
 * and says so. What isn't on a bill is the On Account line at the end.
 * @param {{bills: NonNullable<import('../web/ledger.js').LedgerView['bills']>}} props
 */
function Bills({ bills }) {
  const open = bills.bills.filter((b) => b.pending_paise !== 0).length;
  const settled = bills.bills.length - open;
  /** @type {import('../components/RowsTable.jsx').Row[]} */
  const rows = bills.bills.map((b, i) => {
    const is_settled = b.pending_paise === 0;
    const muted = (/** @type {React.ReactNode} */ node) => (is_settled ? <span className="text-muted-foreground">{node}</span> : node);
    const pending = is_settled ? <span className="text-muted-foreground">Settled</span> : formatMoney(b.pending_paise);
    const due = b.due_date && b.due_date !== b.date ? formatDate(b.due_date) : '';
    return {
      key: `${b.name}#${i}`,
      cells: {
        name: muted(b.name),
        date: muted(formatDate(b.date)),
        due: muted(due),
        opening: muted(b.opening_paise ? formatMoney(b.opening_paise) : ''),
        movement: muted(b.movement_paise ? formatMoney(b.movement_paise) : ''),
        pending,
      },
      card: {
        title: muted(b.name),
        value: pending,
        meta: [formatDate(b.date), due && `Due ${due}`, b.opening_paise ? `Opening ${formatMoney(b.opening_paise)}` : ''],
      },
    };
  });
  if (bills.on_account_paise !== 0) {
    const value = formatMoney(bills.on_account_paise);
    rows.push({
      key: 'on-account',
      cells: { name: <span className="font-medium">On Account</span>, date: '', due: '', opening: '', movement: '', pending: value },
      card: { title: 'On Account', value, meta: ['Not on any bill'] },
    });
  }
  return (
    <Section title="Bills" id="bills">
      <p className="text-sm text-muted-foreground">
        {COUNT.format(open)} pending · {COUNT.format(settled)} settled
      </p>
      <RowsTable
        label="Bills"
        cards
        columns={[
          { key: 'name', label: 'Bill' },
          { key: 'date', label: 'Date', nowrap: true },
          { key: 'due', label: 'Due', nowrap: true },
          { key: 'opening', label: 'Opening', align: 'right' },
          { key: 'movement', label: 'Movement', align: 'right' },
          { key: 'pending', label: 'Pending', align: 'right' },
        ]}
        rows={rows}
      />
    </Section>
  );
}
