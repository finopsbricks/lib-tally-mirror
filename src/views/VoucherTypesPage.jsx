// @ts-check
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Search } from 'lucide-react';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import VoucherTypesTable from '../components/VoucherTypesTable.jsx';
import { VOUCHER_TYPE_SORTS, readVoucherTypes } from '../web/vouchers.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * The table's sort (lib-ui DataTable server mode: `sort_by`, `sort_order`) as
 * `readVoucherTypes` takes it; by name A–Z by default.
 * @param {string|undefined} sort_by
 * @param {string|undefined} sort_order
 */
function toReaderSort(sort_by, sort_order) {
  if (!VOUCHER_TYPE_SORTS.includes(/** @type {any} */ (sort_by))) return { sort: 'name', dir: 'asc' };
  return { sort: String(sort_by), dir: String(sort_order).toUpperCase() === 'ASC' ? 'asc' : 'desc' };
}

/**
 * A company's voucher types: name, built on, base type, whether it posts, numbering and
 * vouchers, searched by name or base type and sorted on the server. A company has a few dozen,
 * so there's no paging.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {q?: string, sort_by?: string, sort_order?: string}}} props
 */
export default async function VoucherTypesPage({ mirror, search = {} }) {
  const q = String(search.q ?? '').trim();
  const list = await mirror.read((db) => readVoucherTypes(db, { q, ...toReaderSort(search.sort_by, search.sort_order) }));
  if (!list) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/voucher-types`;
  const total = list === 'outdated' ? 0 : list.rows.length;

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Voucher types' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {list === 'outdated' ? (
          <>
            <PageHeader header="Voucher types" />
            {mirror.waiting ?? <WaitingForSync what="voucher types" plural />}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <PageHeader header="Voucher types" />
              <p className="text-sm text-muted-foreground">
                {q ? `${COUNT.format(total)} ${total === 1 ? 'voucher type matches' : 'voucher types match'}` : `${COUNT.format(total)} voucher types`} · vouchers counted
                by their own type
              </p>
            </div>
            <form method="get" role="search" aria-label="Filter voucher types" className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {search.sort_by && <input type="hidden" name="sort_by" value={search.sort_by} />}
              {search.sort_order && <input type="hidden" name="sort_order" value={search.sort_order} />}
              <Input type="search" name="q" defaultValue={q} placeholder="Name or base type…" aria-label="Name or base type" className="sm:w-64" />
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
                <AlertBox color="info" title="No voucher types match" message="The search looks for the text anywhere in a voucher type's name or its base type." />
                <Button asChild variant="outline" size="sm">
                  <Link href={href}>Clear search</Link>
                </Button>
              </div>
            ) : (
              <VoucherTypesTable rows={list.rows} company_href={company_href} />
            )}
          </>
        )}
      </MainContainer>
    </>
  );
}
