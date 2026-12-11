// @ts-check
import Link from 'next/link';
import TextLink from '../components/TextLink.jsx';
import { ledgerHref } from '../components/ledgerCells.jsx';
import { notFound } from 'next/navigation';
import { Search } from 'lucide-react';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import Pagination from '@alexjv89/lib-ui/components/Pagination';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@alexjv89/lib-ui/primitives/select';
import ChartTree from '../components/ChartTree.jsx';
import ChartViewToggle from '../components/ChartViewToggle.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import RowsTable from '../components/RowsTable.jsx';
import { readChart, TYPE_ORDER } from '../web/chart.js';
import { accountTypeLabel, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');
const PAGE_SIZE = 100;

/**
 * @typedef {Object} Filters - the filters both views share, from the URL
 * @property {string} q - text in the name, any case
 * @property {string} type - an AccountType, or 'all'
 * @property {'group'|'ledger'|'all'} kind
 */

/**
 * A company's chart of accounts: its groups and ledgers as the tree Tally keeps them in
 * (?view=tree, the default), or as one list (?view=table). Both take the same filters, and
 * they and the table's page are GET params, as on the table pages, so both render on the server.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {view?: string, q?: string, type?: string, kind?: string, page?: string}}} props
 */
export default async function ChartPage({ mirror, search = {} }) {
  const chart = await mirror.read((db) => readChart(db));
  if (!chart) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/chart`;
  const view = search.view === 'table' ? 'table' : 'tree';
  /** @type {Filters} */
  const filters = {
    q: String(search.q ?? '').trim(),
    type: TYPE_ORDER.includes(/** @type {any} */ (search.type)) ? String(search.type) : 'all',
    kind: search.kind === 'group' || search.kind === 'ledger' ? search.kind : 'all',
  };
  const view_href = view === 'table' ? `${href}?view=table` : href;
  // The toggle keeps the filters, so switching views shows the same accounts.
  const kept = new URLSearchParams(Object.entries(filters).filter(([, value]) => value && value !== 'all'));
  const tree_href = kept.size ? `${href}?${kept}` : href;
  const table_href = `${href}?${new URLSearchParams([['view', 'table'], ...kept])}`;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Chart of accounts' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {chart === 'outdated' ? (
          <>
            <PageHeader header="Chart of accounts" />
            {mirror.waiting ?? <WaitingForSync what="chart" />}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <PageHeader header="Chart of accounts" RightButtons={<ChartViewToggle view={view} tree_href={tree_href} table_href={table_href} />} />
              <p className="text-sm text-muted-foreground">
                {COUNT.format(chart.group_count)} groups · {COUNT.format(chart.ledger_count)} ledgers
                {chart.ungrouped_count > 0 && ` · ${COUNT.format(chart.ungrouped_count)} whose group is missing, under Ungrouped`}
                {' · '}closing balances as of the last sync
              </p>
            </div>
            <ChartFilters filters={filters} view={view} clear_href={view_href} />
            {view === 'tree' ? (
              <TreeView tree={chart.tree} filters={filters} clear_href={view_href} company_href={company_href} />
            ) : (
              <ChartTable rows={chart.rows} filters={filters} page_param={search.page} clear_href={view_href} company_href={company_href} />
            )}
            <ClosingNote chart={chart} />
          </>
        )}
      </MainContainer>
    </>
  );
}

/** @param {Filters} filters */
const hasFilters = (filters) => Boolean(filters.q) || filters.type !== 'all' || filters.kind !== 'all';

/**
 * The tree, filtered: only the primary groups of the chosen type; no ledgers for "Groups
 * only"; and with a name, the nodes whose name has it (of the chosen kind) plus the groups
 * on the way to them, opened so the path shows. A group that matches keeps everything under
 * it, so it can still be opened.
 * @param {{tree: import('../web/chart.js').ChartNode[], filters: Filters, clear_href: string, company_href: string}} props
 */
function TreeView({ tree, filters, clear_href, company_href }) {
  const { q, type, kind } = filters;
  const needle = q.toLowerCase();
  /** @returns {import('../components/ChartTree.jsx').TreeNode} */
  const slim = (/** @type {import('../web/chart.js').ChartNode} */ node) => ({
    kind: node.kind,
    guid: node.guid,
    name: node.name,
    type: node.type,
    closing_paise: node.closing_paise,
    lines: node.lines,
    children: node.children.filter((c) => kind !== 'group' || c.kind !== 'ledger').map(slim),
  });
  /** @returns {import('../components/ChartTree.jsx').TreeNode|null} */
  const find = (/** @type {import('../web/chart.js').ChartNode} */ node) => {
    if (kind === 'group' && node.kind === 'ledger') return null;
    const found = node.children.map(find).filter((n) => n !== null);
    const matches = node.name.toLowerCase().includes(needle) && (kind === 'all' || node.kind === kind || (kind === 'group' && node.kind === 'ungrouped'));
    if (matches && node.kind !== 'ledger') {
      const by_key = new Map(found.map((n) => [`${n.kind}:${n.name}`, n]));
      return { ...slim(node), open: found.length > 0, children: slim(node).children.map((c) => by_key.get(`${c.kind}:${c.name}`) ?? c) };
    }
    if (matches) return slim(node);
    return found.length > 0 ? { ...slim(node), open: true, children: found } : null;
  };

  const roots = tree.filter((n) => type === 'all' || n.type === type);
  const nodes = q ? roots.map(find).filter((n) => n !== null) : roots.map(slim);
  if (nodes.length === 0) return <NoMatch clear_href={clear_href} />;
  // A new filter starts a fresh tree, so groups open as it says rather than as they were left.
  return <ChartTree key={`${q}|${type}|${kind}`} nodes={nodes} company_href={company_href} />;
}

/**
 * Name, type, and groups or ledgers: the same form above both views.
 * @param {{filters: Filters, view: 'tree'|'table', clear_href: string}} props
 */
function ChartFilters({ filters, view, clear_href }) {
  return (
    <form method="get" role="search" aria-label="Filter accounts" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {view === 'table' && <input type="hidden" name="view" value="table" />}
      <Input type="search" name="q" defaultValue={filters.q} placeholder="Search names…" aria-label="Name" className="sm:w-64" />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Select name="type" defaultValue={filters.type}>
          <SelectTrigger aria-label="Type" className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {TYPE_ORDER.map((t) => (
              <SelectItem key={t} value={t}>
                {accountTypeLabel(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="kind" defaultValue={filters.kind}>
          <SelectTrigger aria-label="Groups or ledgers" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Groups and ledgers</SelectItem>
            <SelectItem value="group">Groups only</SelectItem>
            <SelectItem value="ledger">Ledgers only</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant="outline">
          <Search aria-hidden="true" />
          Filter
        </Button>
        {hasFilters(filters) && (
          <Button asChild variant="ghost">
            <Link href={clear_href}>Clear</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

/** @param {{clear_href: string}} props */
function NoMatch({ clear_href }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <AlertBox color="info" title="No accounts match these filters" message="The name filter looks for the text anywhere in a group's or ledger's name." />
      <Button asChild variant="outline" size="sm">
        <Link href={clear_href}>Clear filters</Link>
      </Button>
    </div>
  );
}

/**
 * Groups and ledgers in one list, by name, filtered by name, type and kind, a page at a time.
 * @param {{rows: import('../web/chart.js').ChartRow[], filters: Filters, page_param: string|undefined, clear_href: string, company_href: string}} props
 */
function ChartTable({ rows, filters, page_param, clear_href, company_href }) {
  const { q, type, kind } = filters;
  const filtered = rows.filter(
    (r) => (!q || r.name.toLowerCase().includes(q.toLowerCase())) && (type === 'all' || r.type === type) && (kind === 'all' || r.kind === kind),
  );
  const page_count = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(page_param) || 1), page_count);
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>

      {filtered.length === 0 ? (
        <NoMatch clear_href={clear_href} />
      ) : (
        <>
          <RowsTable
            label="Groups and ledgers"
            cards
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'type', label: 'Type', nowrap: true },
              { key: 'parent', label: 'Parent' },
              { key: 'opening', label: 'Opening', align: 'right' },
              { key: 'closing', label: 'Closing', align: 'right' },
              { key: 'lines', label: 'Lines', align: 'right' },
            ]}
            rows={shown.map((r) => {
              const is_group = r.kind === 'group';
              const muted = is_group ? 'text-muted-foreground' : undefined;
              const name_cell = is_group ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  {r.name}
                  <Badge variant="outline" className="font-normal">
                    group
                  </Badge>
                </span>
              ) : (
                <TextLink href={ledgerHref(company_href, r.guid)}>
                  {r.name}
                </TextLink>
              );
              const lines = COUNT.format(r.lines);
              return {
                key: `${r.kind}:${r.name}`,
                cells: {
                  name: name_cell,
                  type: accountTypeLabel(r.type),
                  parent: r.parent || '—',
                  opening: <span className={muted}>{formatMoney(r.opening_paise)}</span>,
                  closing: <span className={muted}>{formatMoney(r.closing_paise)}</span>,
                  lines: <span className={muted}>{lines}</span>,
                },
                card: {
                  title: name_cell,
                  value: <span className={muted}>{formatMoney(r.closing_paise)}</span>,
                  meta: [accountTypeLabel(r.type), r.parent && `in ${r.parent}`, `Opening ${formatMoney(r.opening_paise)}`, `${lines} ${r.lines === 1 ? 'line' : 'lines'}`],
                },
              };
            })}
          />
          <Pagination total={filtered.length} pageSize={PAGE_SIZE} page={page} />
        </>
      )}
    </>
  );
}

/**
 * Why the closings don't net to zero: the period's profit or loss is in them twice, once in
 * Profit & Loss A/c's closing and once in the income and expense ledgers. Anything else is
 * the change in stock, which isn't synced.
 * @param {{chart: import('../web/chart.js').Chart}} props
 */
function ClosingNote({ chart }) {
  const { closing_net_paise: net, profit_paise: profit } = chart;
  if (net === 0 && profit === 0) return null;
  // Tally's sign: a credit (positive) movement on the income and expense ledgers is a profit.
  const word = profit < 0 ? 'loss' : 'profit';
  const carried = "Profit & Loss A/c's closing carries it, and so do the income and expense ledgers.";
  return (
    <p className="text-sm text-muted-foreground">
      The ledgers' closing balances net to {formatMoney(net)}, not zero.{' '}
      {net === profit ? (
        <>That is the period&apos;s {word} (income less expenses): {carried}</>
      ) : (
        <>
          {formatMoney(profit)} of it is the period&apos;s {word} (income less expenses): {carried} The other {formatMoney(net - profit)} is the change in
          stock, which isn&apos;t synced.
        </>
      )}
    </p>
  );
}
