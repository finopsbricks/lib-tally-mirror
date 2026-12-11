// @ts-check
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Card } from '@alexjv89/lib-ui/primitives/card';
import GroupChildren from '../components/GroupChildren.jsx';
import { GroupLink } from '../components/GroupsTable.jsx';
import { TypeTag } from '../components/ledgerCells.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import Section from '../components/Section.jsx';
import { readGroup } from '../web/group.js';
import { formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * One group, as Tally's Group Summary shows it: its path and type, its nature, its rolled-up
 * balance, and the groups and ledgers directly under it, each linking to its page
 * (docs/architecture/local-mirror.md, The UI).
 * @param {{mirror: import('./mirror.js').Mirror, group_guid: string}} props
 *   `group_guid` as in the URL
 */
export default async function GroupPage({ mirror, group_guid: raw_group_guid }) {
  const group_guid = decodeURIComponent(raw_group_guid);
  const view = await mirror.read((db) => readGroup(db, group_guid));
  if (!view) notFound();

  const { company_href } = mirror;
  const crumbs = (/** @type {string} */ last) => [
    ...mirror.crumbs,
    { text: 'Groups', href: `${company_href}/groups` },
    { text: last },
  ];

  if (view === 'outdated') {
    return (
      <>
        <AppBreadcrumbs breadcrumbs={crumbs('Group')} />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Group" />
          {mirror.waiting ?? <WaitingForSync what="group" />}
        </MainContainer>
      </>
    );
  }

  const { group, path, node } = view;
  const name = String(group.name);
  const groups = node.children.filter((c) => c.kind === 'group').length;
  const ledgers = node.children.length - groups;
  const under = [groups && `${COUNT.format(groups)} ${groups === 1 ? 'group' : 'groups'}`, ledgers && `${COUNT.format(ledgers)} ${ledgers === 1 ? 'ledger' : 'ledgers'}`]
    .filter(Boolean)
    .join(' and ');

  return (
    <>
      <AppBreadcrumbs breadcrumbs={crumbs(name)} />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={name} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="break-words">
              {path.length === 0
                ? 'Primary group'
                : path.map((g, i) => (
                    <Fragment key={g.guid || g.name}>
                      {i > 0 && <span aria-hidden="true"> › </span>}
                      <GroupLink group={g} company_href={company_href} />
                    </Fragment>
                  ))}
            </span>
            <TypeTag type={node.type} />
          </div>
        </div>

        <div className="grid items-start gap-4 md:grid-cols-[1fr_auto]">
          <BalanceCard node={node} />
          <section aria-labelledby="details-nature" className="flex min-w-0 flex-col gap-2 md:order-first">
            <h4 id="details-nature" className="text-base font-semibold">
              Nature
            </h4>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-3 lg:gap-x-8">
              <Field label="Statement" value={Number(group.is_revenue) ? 'Profit & loss' : 'Balance sheet'} />
              <Field label="Affects gross profit" value={Number(group.affects_gross_profit) ? 'Yes' : 'No'} />
              <Field label="Built-in group" value={Number(group.is_reserved) ? `Yes${group.reserved_name && group.reserved_name !== group.name ? ` (${group.reserved_name})` : ''}` : 'No'} />
              <Field label="GUID" value={String(group.guid)} mono />
            </dl>
          </section>
        </div>

        <Section title="Under this group" id="under">
          {node.children.length === 0 ? (
            <p className="text-sm text-muted-foreground">No group or ledger is under this group.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {under} directly under it, groups first.
              </p>
              <GroupChildren nodes={node.children} closing_paise={node.closing_paise} company_href={company_href} />
            </>
          )}
        </Section>
      </MainContainer>
    </>
  );
}

/**
 * @param {{label: string, value: string, mono?: boolean}} props
 */
function Field({ label, value, mono = false }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono text-xs [overflow-wrap:anywhere]' : 'break-words'}>{value || '—'}</dd>
    </div>
  );
}

/**
 * The group's closing as Dr or Cr, rolled up from the ledgers under it, with its opening and
 * counts. A group holds no balance of its own, which the card says. An in-page surface: a
 * hairline border, no shadow (design-standards Depth), the same card as the ledger page's.
 * @param {{node: import('../web/chart.js').ChartNode}} props
 */
function BalanceCard({ node }) {
  const row = 'flex justify-between gap-6';
  return (
    <Card className="gap-3 p-4 shadow-none md:max-w-80 md:min-w-64">
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Closing balance</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(node.closing_paise) || '0.00'}</div>
        <p className="mt-1 text-sm text-muted-foreground">A group holds no balance of its own: this is the sum of the ledgers under it.</p>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        <div className={row}>
          <dt className="text-muted-foreground">Opening</dt>
          <dd className="tabular-nums">{formatMoney(node.opening_paise) || '0.00'}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Ledgers under it</dt>
          <dd className="tabular-nums">{COUNT.format(node.ledger_count)}</dd>
        </div>
        <div className={row}>
          <dt className="text-muted-foreground">Lines</dt>
          <dd className="tabular-nums">{COUNT.format(node.lines)}</dd>
        </div>
      </dl>
    </Card>
  );
}
