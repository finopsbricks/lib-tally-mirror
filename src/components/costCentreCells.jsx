// @ts-check
// Links to cost centres and cost categories, and a category's allocation flags in words. No
// 'use client', so server pages and client tables both use them, as ledgerCells.jsx does.

import TextLink from './TextLink.jsx';

/** @typedef {{guid: string, name: string}} Ref */
/** @typedef {import('../web/costCentres.js').CostCategoryRow} CostCategoryRow */

/**
 * A cost centre's page.
 * @param {string} company_href
 * @param {string} centre_guid
 */
export const costCentreHref = (company_href, centre_guid) => `${company_href}/cost-centres/${encodeURIComponent(centre_guid)}`;

/**
 * A cost category's page.
 * @param {string} company_href
 * @param {string} category_guid
 */
export const costCategoryHref = (company_href, category_guid) => `${company_href}/cost-categories/${encodeURIComponent(category_guid)}`;

/**
 * A cost centre's name as a link to its page; plain text when the mirror has no such centre.
 * @param {{centre: Ref, company_href: string, className?: string}} props
 */
export function CostCentreLink({ centre, company_href, className }) {
  if (!centre.guid) return <span className={className}>{centre.name}</span>;
  return (
    <TextLink href={costCentreHref(company_href, centre.guid)} className={className}>
      {centre.name}
    </TextLink>
  );
}

/**
 * A cost category's name as a link to its page; plain text when the mirror has no such category.
 * @param {{category: Ref, company_href: string, className?: string}} props
 */
export function CostCategoryLink({ category, company_href, className }) {
  if (!category.guid) return <span className={className}>{category.name}</span>;
  return (
    <TextLink href={costCategoryHref(company_href, category.guid)} className={className}>
      {category.name}
    </TextLink>
  );
}

/**
 * What lines Tally lets allocate to a category, in words.
 * @param {CostCategoryRow} r
 */
export function allocatesText(r) {
  if (r.allocate_revenue && r.allocate_non_revenue) return 'Income, expense and balance-sheet lines';
  if (r.allocate_revenue) return 'Income and expense lines';
  if (r.allocate_non_revenue) return 'Balance-sheet lines';
  return 'No lines';
}
