// @ts-check
import { notFound } from 'next/navigation';
import AlertBox from '@alexjv89/lib-ui/components/AlertBox';
import AppBreadcrumbs from '@alexjv89/lib-ui/components/AppBreadcrumbs';
import PageHeader from '@alexjv89/lib-ui/components/PageHeader';
import DetailFields from '../components/DetailFields.jsx';
import { LedgerLink } from '../components/ledgerCells.jsx';
import LedgerLines from '../components/LedgerLines.jsx';
import MainContainer from '../components/MainContainer.jsx';
import { WaitingForSync } from '../components/reportParts.jsx';
import Section from '../components/Section.jsx';
import { entryAllocations } from '../components/voucherAllocations.jsx';
import { VoucherTypeLink } from '../components/voucherTypeCells.jsx';
import { readVoucher } from '../web/vouchers.js';
import { formatDate } from '../web/format.js';

const yes_no = (/** @type {unknown} */ flag) => (Number(flag) ? 'Yes' : 'No');

/**
 * One voucher as Tally has it: the header and narration, whether it reaches the books, its
 * ledger lines (Ledger, Type, Dr, Cr, with totals) with each line's bill, bank and cost-centre
 * allocations under it, and its details down to the GUID. Every reference is a link.
 * @param {{mirror: import('./mirror.js').Mirror, voucher_guid: string}} props
 *   `voucher_guid` as in the URL
 */
export default async function VoucherPage({ mirror, voucher_guid: raw_voucher_guid }) {
  const voucher_guid = decodeURIComponent(raw_voucher_guid);
  const detail = await mirror.read((db) => readVoucher(db, voucher_guid));
  if (!detail) notFound();
  const { company_href } = mirror;

  if (detail === 'outdated') {
    return (
      <>
        <AppBreadcrumbs
          breadcrumbs={[
            ...mirror.crumbs,
            { text: 'Vouchers', href: `${company_href}/vouchers` },
            { text: 'Voucher' },
          ]}
        />
        <MainContainer scroll_area={mirror.scroll_area}>
          <PageHeader header="Voucher" />
          {mirror.waiting ?? <WaitingForSync what="voucher" />}
        </MainContainer>
      </>
    );
  }

  const { voucher, derived } = detail;
  const { guids } = derived;
  const ref = (/** @type {Record<string, string>} */ by_name, /** @type {string|null} */ name) => (name === null ? null : { guid: by_name[name] ?? '', name });
  const voucher_type_ref = ref(guids.voucher_types, voucher.voucher_type);
  const party_ref = ref(guids.ledgers, voucher.party_ledger);
  const type_name = String(voucher.voucher_type);
  const number = voucher.voucher_number ? String(voucher.voucher_number) : 'No number';
  const title = `${type_name} ${number}`;
  const date = formatDate(String(voucher.date ?? ''));
  const type_link = voucher_type_ref ? <VoucherTypeLink voucher_type={voucher_type_ref} company_href={company_href} /> : '';
  const party_link = party_ref ? <LedgerLink ledger={party_ref} company_href={company_href} /> : '';

  return (
    <>
      <AppBreadcrumbs
        breadcrumbs={[
          ...mirror.crumbs,
          { text: 'Vouchers', href: `${company_href}/vouchers` },
          { text: title },
        ]}
      />
      <MainContainer scroll_area={mirror.scroll_area}>
        <div className="flex flex-col gap-1">
          <PageHeader header={{ code: type_name, name: number }} />
          <p className="break-words text-sm text-muted-foreground">
            {date}
            {party_ref && (
              <>
                {' · Party: '}
                {party_link}
              </>
            )}
          </p>
        </div>

        {!derived.posts && (
          <AlertBox
            color="info"
            title="Not in the books"
            message={
              Number(voucher.is_accounting_voucher)
                ? `${type_name} vouchers don't post to the ledgers, so this one is left out of their balances.`
                : `This ${type_name} isn't an accounting voucher in Tally, so its lines don't post to the ledgers and are left out of their balances.`
            }
          />
        )}

        {voucher.narration && <p className="max-w-prose whitespace-pre-line break-words text-base">{String(voucher.narration)}</p>}

        <Section title="Ledger lines" id="ledger-lines">
          {voucher.ledger_entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">This voucher has no ledger lines.</p>
          ) : (
            <LedgerLines
              company_href={company_href}
              lines={voucher.ledger_entries.map((entry, i) => ({
                key: String(i + 1),
                ledger: { guid: guids.ledgers[entry.ledger ?? ''] ?? '', name: String(entry.ledger) },
                type: derived.account_types[entry.ledger ?? ''] ?? null,
                amount_paise: Number(entry.amount_paise),
                allocations: entryAllocations(entry, guids.cost_centres, company_href),
              }))}
            />
          )}
        </Section>

        <DetailFields
          title="Details"
          id="details"
          fields={[
            { label: 'Date', value: date },
            { label: 'Type', value: type_link },
            { label: 'Number', value: voucher.voucher_number ? String(voucher.voucher_number) : '' },
            { label: 'Party', value: party_link },
            { label: 'Reference', value: String(voucher.reference_number ?? '') },
            { label: 'Reference date', value: formatDate(/** @type {string} */ (voucher.reference_date)) },
            { label: 'Place of supply', value: String(voucher.place_of_supply ?? '') },
            { label: 'Invoice', value: yes_no(voucher.is_invoice) },
            { label: 'Accounting voucher', value: yes_no(voucher.is_accounting_voucher) },
            { label: 'Inventory voucher', value: yes_no(voucher.is_inventory_voucher) },
            { label: 'Order voucher', value: yes_no(voucher.is_order_voucher) },
            { label: 'GUID', value: String(voucher.guid), mono: true, wide: true },
          ]}
        />
      </MainContainer>
    </>
  );
}
