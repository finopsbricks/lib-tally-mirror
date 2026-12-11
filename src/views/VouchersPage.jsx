// @ts-check
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Search, X } from 'lucide-react';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import { Button, buttonVariants } from '@alexjv89/lib-ui/primitives/button';
import { Input } from '@alexjv89/lib-ui/primitives/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@alexjv89/lib-ui/primitives/select';
import DayBookTable from '../components/DayBookTable.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import { LedgerLink } from '../components/ledgerCells.jsx';
import { readMasterObject } from '../web/model.js';
import { readVouchers, VOUCHER_SORTS } from '../web/vouchers.js';

const COUNT = new Intl.NumberFormat('en-IN');
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The table's sort (lib-ui DataTable server mode: `sort_by`, `sort_order`) as `readVouchers`
 * takes it. The column ids are the reader's sort keys; no sort is date, newest first.
 * @param {string|undefined} sort_by
 * @param {string|undefined} sort_order
 * @returns {{sort: typeof VOUCHER_SORTS[number], dir: 'asc'|'desc'}}
 */
function toReaderSort(sort_by, sort_order) {
  if (!VOUCHER_SORTS.includes(/** @type {any} */ (sort_by))) return { sort: 'date', dir: 'desc' };
  return { sort: /** @type {any} */ (sort_by), dir: String(sort_order).toUpperCase() === 'ASC' ? 'asc' : 'desc' };
}

/**
 * The URL of this list with some params changed and the page dropped, for a link that
 * removes one filter and keeps the rest.
 * @param {string} href
 * @param {Record<string, string|undefined>} search
 * @param {Record<string, string>} changes - '' removes the param
 */
function withParams(href, search, changes) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ...changes })) if (value && key !== 'page') params.set(key, value);
  const query = params.toString();
  return query ? `${href}?${query}` : href;
}

/**
 * A company's day book: every voucher with its date, type, number, party, narration and
 * amount, filtered by dates, voucher type (taking in the types built on it), party and text,
 * newest first, sorted and paged on the server. A ledger links here with `?party=<guid>`.
 * @param {{mirror: import('./mirror.js').Mirror, search?: {from?: string, to?: string, type?: string, party?: string, q?: string, sort_by?: string, sort_order?: string, page?: string}}} props
 */
export default async function VouchersPage({ mirror, search = {} }) {
  const filters = {
    from: ISO_DATE.test(String(search.from ?? '')) ? String(search.from) : '',
    to: ISO_DATE.test(String(search.to ?? '')) ? String(search.to) : '',
    type: String(search.type ?? '') === 'all' ? '' : String(search.type ?? ''),
    party: String(search.party ?? ''),
    q: String(search.q ?? '').trim(),
  };
  const list = await mirror.read((db) => readVouchers(db, { ...filters, ...toReaderSort(search.sort_by, search.sort_order), page: Number(search.page) || 1 }));
  if (!list) notFound();

  const { company_href } = mirror;
  const href = `${company_href}/vouchers`;
  const filtered = Boolean(filters.from || filters.to || filters.type || filters.party || filters.q);

  return (
    <>
      <AppBreadcrumbs breadcrumbs={[...mirror.crumbs, { text: 'Vouchers' }]} />
      <MainContainer scroll_area={mirror.scroll_area}>
        {list === 'outdated' ? (
          <>
            <PageHeader header="Vouchers" />
            {mirror.waiting ?? <WaitingForSync what="vouchers" plural />}
          </>
        ) : (
          <DayBook list={list} filters={filters} search={search} mirror={mirror} company_href={company_href} href={href} filtered={filtered} />
        )}
      </MainContainer>
    </>
  );
}

/**
 * The day book's header, filters and list.
 * @param {{
 *   list: Awaited<ReturnType<typeof readVouchers>>,
 *   filters: {from: string, to: string, type: string, party: string, q: string},
 *   search: Record<string, string|undefined>,
 *   mirror: import('./mirror.js').Mirror, company_href: string, href: string, filtered: boolean,
 * }} props
 */
async function DayBook({ list, filters, search, mirror, company_href, href, filtered }) {
  const type = list.voucher_types.find((t) => t.guid === filters.type);
  const party = filters.party ? await partyRef(list.rows, filters.party, mirror) : null;
  const counted = filtered ? `${COUNT.format(list.total)} ${list.total === 1 ? 'voucher matches' : 'vouchers match'}` : `${COUNT.format(list.total)} vouchers`;

  return (
    <>
      <div className="flex flex-col gap-1">
        <PageHeader header="Vouchers" />
        <p className="text-sm text-muted-foreground">
          {counted}
          {type && ` · ${type.name} takes in the types built on it`} · the day book, newest first
        </p>
      </div>
      <form method="get" role="search" aria-label="Filter vouchers" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {search.sort_by && <input type="hidden" name="sort_by" value={search.sort_by} />}
        {search.sort_order && <input type="hidden" name="sort_order" value={search.sort_order} />}
        {filters.party && <input type="hidden" name="party" value={filters.party} />}
        <Input type="search" name="q" defaultValue={filters.q} placeholder="Number, narration or party…" aria-label="Number, narration or party" className="sm:w-64" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Input type="date" name="from" defaultValue={filters.from} aria-label="From date" title="From" className="sm:w-40" />
          <Input type="date" name="to" defaultValue={filters.to} aria-label="To date" title="To" className="sm:w-40" />
        </div>
        <Select name="type" defaultValue={type ? type.guid : 'all'}>
          <SelectTrigger aria-label="Voucher type" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All voucher types</SelectItem>
            {list.voucher_types.map((t) => (
              <SelectItem key={t.guid} value={t.guid}>
                {t.name}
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
      {party && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="text-muted-foreground">Party:</span>
          <LedgerLink ledger={party} company_href={company_href} className="font-medium break-words" />
          {/* Not Button asChild: lib-ui's Button wraps an asChild child in a span, which leaves this two-part link unstyled. */}
          <Link
            href={withParams(href, search, { party: '' })}
            aria-label={`Clear the party filter (${party.name})`}
            className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-7 px-2 text-muted-foreground' })}
          >
            <X aria-hidden="true" />
            Clear party
          </Link>
        </div>
      )}
      {list.total === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <AlertBox
            color="info"
            title="No vouchers match these filters"
            message="The search looks for the text in a voucher's number, narration or party; the dates include both ends."
          />
          <Button asChild variant="outline" size="sm">
            <Link href={href}>Clear filters</Link>
          </Button>
        </div>
      ) : (
        <DayBookTable rows={list.rows} total={list.total} page_size={list.page_size} company_href={company_href} />
      )}
    </>
  );
}

/**
 * The filtered party's name, for showing which party the day book is filtered to: from a row
 * on this page when there is one, else from the ledger itself (a party with no vouchers in the
 * other filters' range).
 * @param {import('../web/vouchers.js').VoucherRow[]} rows
 * @param {string} party_guid
 * @param {import('./mirror.js').Mirror} mirror
 * @returns {Promise<{guid: string, name: string}>}
 */
async function partyRef(rows, party_guid, mirror) {
  const on_page = rows.find((r) => r.party?.guid === party_guid)?.party;
  if (on_page) return on_page;
  const ledger = await mirror.read((db) => readMasterObject(db, 'ledgers', party_guid));
  if (ledger && ledger !== 'outdated') return { guid: party_guid, name: String(ledger.name) };
  return { guid: '', name: 'A ledger not in this company' };
}
