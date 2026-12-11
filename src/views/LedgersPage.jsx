// @ts-check
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Search } from 'lucide-react';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@alexjv89/lib-ui/primitives/select';
import GroupPicker from '../components/GroupPicker.jsx';
import LedgersTable from '../components/LedgersTable.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import { TYPE_ORDER } from '../web/chart.js';
import { LEDGER_SORTS, readLedgers } from '../web/ledger.js';
import { accountTypeLabel } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * The table's sort (lib-ui DataTable server mode: `sort_by`, `sort_order`) as `readLedgers`
 * takes it. Closing Dr and Closing Cr both order by the closing balance, which is negative for
 * a debit: descending on Closing Dr is the closing ascending, so the largest debit comes first.
 * @param {string|undefined} sort_by
 * @param {string|undefined} sort_order
 * @returns {{sort: typeof LEDGER_SORTS[number], dir: 'asc'|'desc'}}
 */
function toReaderSort(sort_by, sort_order) {
  const dir = String(sort_order).toUpperCase() === 'ASC' ? 'asc' : 'desc';
  const flip = dir === 'asc' ? 'desc' : 'asc';
  if (sort_by === 'closing_cr') return { sort: 'closing', dir };
  if (sort_by === 'closing_dr') return { sort: 'closing', dir: flip };
  if (LEDGER_SORTS.includes(/** @type {any} */ (sort_by)) && sort_by !== 'closing') return { sort: /** @type {any} */ (sort_by), dir };
  return { sort: 'name', dir: 'asc' };
}

/**
 * A company's ledgers: name, group, type, closing Dr and Cr, lines and GSTIN, filtered by
 * name (or alias or GSTIN), type and parent group (anywhere under it), sorted and paged on the
 * server. The filters are a GET form, as on the chart page; the sort and page are in the URL.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {q?: string, type?: string, group?: string, sort_by?: string, sort_order?: string, page?: string}}} props
 */
export default async function LedgersPage({ mirror, search = {} }) {
  const filters = {
    q: String(search.q ?? '').trim(),
    type: TYPE_ORDER.includes(/** @type {any} */ (search.type)) ? String(search.type) : '',
    group: String(search.group ?? ''),
  };
  const list = await mirror.read((db) => readLedgers(db, { ...filters, type: /** @type {any} */ (filters.type), ...toReaderSort(search.sort_by, search.sort_order), page: Number(search.page) || 1 }));
  if (!list) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/ledgers`;
  const filtered = Boolean(filters.q || filters.type || filters.group);

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Ledgers' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {list === 'outdated' ? (
          <>
            <PageHeader header="Ledgers" />
            {mirror.waiting ?? <WaitingForSync what="ledgers" plural />}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <PageHeader header="Ledgers" />
              <p className="text-sm text-muted-foreground">
                {filtered ? `${COUNT.format(list.total)} ${list.total === 1 ? 'ledger matches' : 'ledgers match'}` : `${COUNT.format(list.total)} ledgers`} · closing balances as of
                the last sync
              </p>
            </div>
            <form method="get" role="search" aria-label="Filter ledgers" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {search.sort_by && <input type="hidden" name="sort_by" value={search.sort_by} />}
              {search.sort_order && <input type="hidden" name="sort_order" value={search.sort_order} />}
              <Input type="search" name="q" defaultValue={filters.q} placeholder="Name, alias or GSTIN…" aria-label="Name, alias or GSTIN" className="sm:w-64" />
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Select name="type" defaultValue={filters.type || 'all'}>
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
                <GroupPicker groups={list.groups} value={filters.group} className="w-full sm:w-56" />
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="outline">
                  <Search aria-hidden="true" />
                  Filter
                </Button>
                {filtered && (
                  <Button asChild variant="ghost">
                    <Link href={href}>Clear</Link>
                  </Button>
                )}
              </div>
            </form>
            {list.total === 0 ? (
              <div className="flex flex-col items-start gap-2">
                <AlertBox
                  color="info"
                  title="No ledgers match these filters"
                  message="The search looks for the text anywhere in a ledger's name, alias or GSTIN; a parent group takes in the groups under it."
                />
                <Button asChild variant="outline" size="sm">
                  <Link href={href}>Clear filters</Link>
                </Button>
              </div>
            ) : (
              <LedgersTable rows={list.rows} total={list.total} page_size={list.page_size} company_href={company_href} />
            )}
          </>
        )}
      </MainContainer>
    </>
  );
}
