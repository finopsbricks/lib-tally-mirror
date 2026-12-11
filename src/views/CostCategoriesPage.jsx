// @ts-check
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Search } from 'lucide-react';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import CostCategoriesTable from '../components/CostCategoriesTable.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import { COST_CATEGORY_SORTS, readCostCategories } from '../web/costCentres.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * The table's sort (lib-ui DataTable server mode: `sort_by`, `sort_order`) as
 * `readCostCategories` takes it; by name A–Z by default.
 * @param {string|undefined} sort_by
 * @param {string|undefined} sort_order
 */
function toReaderSort(sort_by, sort_order) {
  if (!COST_CATEGORY_SORTS.includes(/** @type {any} */ (sort_by))) return { sort: 'name', dir: 'asc' };
  return { sort: String(sort_by), dir: String(sort_order).toUpperCase() === 'ASC' ? 'asc' : 'desc' };
}

/**
 * A company's cost categories: name, cost centres, allocations and which lines Tally lets
 * allocate to it, searched by name and sorted on the server. A few dozen at most: no paging.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {q?: string, sort_by?: string, sort_order?: string}}} props
 */
export default async function CostCategoriesPage({ mirror, search = {} }) {
  const q = String(search.q ?? '').trim();
  const list = await mirror.read((db) => readCostCategories(db, { q, ...toReaderSort(search.sort_by, search.sort_order) }));
  if (!list) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/cost-categories`;
  const total = list === 'outdated' ? 0 : list.rows.length;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Cost categories' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {list === 'outdated' ? (
          <>
            <PageHeader header="Cost categories" />
            {mirror.waiting ?? <WaitingForSync what="cost categories" plural />}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <PageHeader header="Cost categories" />
              <p className="text-sm text-muted-foreground">
                {q
                  ? `${COUNT.format(total)} ${total === 1 ? 'cost category matches' : 'cost categories match'}`
                  : `${COUNT.format(total)} ${total === 1 ? 'cost category' : 'cost categories'}`}{' '}
                · allocations on vouchers that reach the books
              </p>
            </div>
            <form method="get" role="search" aria-label="Filter cost categories" className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {search.sort_by && <input type="hidden" name="sort_by" value={search.sort_by} />}
              {search.sort_order && <input type="hidden" name="sort_order" value={search.sort_order} />}
              <Input type="search" name="q" defaultValue={q} placeholder="Name…" aria-label="Name" className="sm:w-64" />
              <div className="flex gap-2">
                <Button type="submit" variant="outline">
                  <Search aria-hidden="true" />
                  Filter
                </Button>
                {q && (
                  <Button asChild variant="ghost">
                    <Link href={href}>Clear</Link>
                  </Button>
                )}
              </div>
            </form>
            {total === 0 ? (
              <div className="flex flex-col items-start gap-2">
                <AlertBox
                  color="info"
                  title={q ? 'No cost categories match' : 'No cost categories'}
                  message={q ? "The search looks for the text anywhere in a cost category's name." : 'This company has no cost categories in Tally.'}
                />
                {q && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={href}>Clear search</Link>
                  </Button>
                )}
              </div>
            ) : (
              <CostCategoriesTable rows={list.rows} company_href={company_href} />
            )}
          </>
        )}
      </MainContainer>
    </>
  );
}
