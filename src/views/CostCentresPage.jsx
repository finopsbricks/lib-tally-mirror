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
import CostCentresTable from '../components/CostCentresTable.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import { COST_CENTRE_SORTS, readCostCentres } from '../web/costCentres.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * The table's sort (lib-ui DataTable server mode: `sort_by`, `sort_order`) as
 * `readCostCentres` takes it. Dr and Cr both order by the net amount, which is negative for a
 * debit: descending on Dr is the amount ascending, so the largest debit comes first.
 * @param {string|undefined} sort_by
 * @param {string|undefined} sort_order
 * @returns {{sort: string, dir: 'asc'|'desc'}}
 */
function toReaderSort(sort_by, sort_order) {
  const dir = String(sort_order).toUpperCase() === 'ASC' ? 'asc' : 'desc';
  const flip = dir === 'asc' ? 'desc' : 'asc';
  if (sort_by === 'cr') return { sort: 'amount', dir };
  if (sort_by === 'dr') return { sort: 'amount', dir: flip };
  if (COST_CENTRE_SORTS.includes(/** @type {any} */ (sort_by)) && sort_by !== 'amount') return { sort: String(sort_by), dir };
  return { sort: 'name', dir: 'asc' };
}

/**
 * A company's cost centres: name, category, parent, allocations and their net amount as Dr
 * and Cr, filtered by name and category, sorted and paged on the server. The filters are a GET
 * form, as on the ledger list; the sort and page are in the URL.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {q?: string, category?: string, sort_by?: string, sort_order?: string, page?: string}}} props
 */
export default async function CostCentresPage({ mirror, search = {} }) {
  const filters = { q: String(search.q ?? '').trim(), category: search.category && search.category !== 'all' ? String(search.category) : '' };
  const list = await mirror.read((db) => readCostCentres(db, { ...filters, ...toReaderSort(search.sort_by, search.sort_order), page: Number(search.page) || 1 }));
  if (!list) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/cost-centres`;
  const filtered = Boolean(filters.q || filters.category);

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Cost centres' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {list === 'outdated' ? (
          <>
            <PageHeader header="Cost centres" />
            {mirror.waiting ?? <WaitingForSync what="cost centres" plural />}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <PageHeader header="Cost centres" />
              <p className="text-sm text-muted-foreground">
                {filtered
                  ? `${COUNT.format(list.total)} ${list.total === 1 ? 'cost centre matches' : 'cost centres match'}`
                  : `${COUNT.format(list.total)} ${list.total === 1 ? 'cost centre' : 'cost centres'}`}{' '}
                · allocations on vouchers that reach the books
              </p>
            </div>
            <form method="get" role="search" aria-label="Filter cost centres" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {search.sort_by && <input type="hidden" name="sort_by" value={search.sort_by} />}
              {search.sort_order && <input type="hidden" name="sort_order" value={search.sort_order} />}
              <Input type="search" name="q" defaultValue={filters.q} placeholder="Name…" aria-label="Name" className="sm:w-64" />
              <Select name="category" defaultValue={filters.category || 'all'}>
                <SelectTrigger aria-label="Category" className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {list.categories.map((c) => (
                    <SelectItem key={c.guid} value={c.guid}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                  title={filtered ? 'No cost centres match these filters' : 'No cost centres'}
                  message={filtered ? "The search looks for the text anywhere in a cost centre's name." : 'This company has no cost centres in Tally.'}
                />
                {filtered && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={href}>Clear filters</Link>
                  </Button>
                )}
              </div>
            ) : (
              <CostCentresTable rows={list.rows} total={list.total} page_size={list.page_size} company_href={company_href} />
            )}
          </>
        )}
      </MainContainer>
    </>
  );
}
