// @ts-check
// Links to voucher types and to the day book filtered to one. No 'use client', so server pages
// and client tables both use them, as ledgerCells.jsx does for ledgers.

import TextLink from './TextLink.jsx';

/**
 * A voucher type's page.
 * @param {string} company_href
 * @param {string} type_guid
 */
export const voucherTypeHref = (company_href, type_guid) => `${company_href}/voucher-types/${encodeURIComponent(type_guid)}`;

/**
 * The day book filtered to a voucher type (and the types built on it).
 * @param {string} company_href
 * @param {string} type_guid
 */
export const dayBookHref = (company_href, type_guid) => `${company_href}/vouchers?type=${encodeURIComponent(type_guid)}`;

/**
 * A voucher type's name as a link to its page; plain text when the mirror has no such type.
 * @param {{voucher_type: {guid: string, name: string}, company_href: string, className?: string}} props
 */
export function VoucherTypeLink({ voucher_type, company_href, className }) {
  if (!voucher_type.guid) return <span className={className}>{voucher_type.name}</span>;
  return (
    <TextLink href={voucherTypeHref(company_href, voucher_type.guid)} className={className}>
      {voucher_type.name}
    </TextLink>
  );
}
