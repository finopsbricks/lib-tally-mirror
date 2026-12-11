'use client';
// @ts-check

import { useState } from 'react';
import TextLink from './TextLink.jsx';
import { ledgerHref } from './ledgerCells.jsx';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { accountTypeLabel, drCr, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/**
 * @typedef {Object} TreeNode - a ChartNode with only what the tree shows
 * @property {'group'|'ledger'|'ungrouped'} kind
 * @property {string} guid
 * @property {string} name
 * @property {import('../web/chart.js').AccountType|null} type
 * @property {number} closing_paise
 * @property {number} lines
 * @property {boolean} [open] - starts open; set on the path to a filter's matches
 * @property {TreeNode[]} children
 */

/**
 * The chart of accounts as Tally nests it: primary groups, their groups, then ledgers. A
 * group's figures are the sums of everything under it, so they're muted and never read as
 * money of its own. Only the primary groups start open, unless a filter opened the path to
 * what it found; a closed group renders none of its children.
 *
 * Closings sit in a Dr and a Cr column from `sm` up. On phones there's room for one amount,
 * so it keeps its Dr or Cr suffix, and the lines and type move under the name. The Type
 * column shows from `lg`; below that the primary group's row says it.
 * @param {{nodes: TreeNode[], company_href: string}} props - `company_href` is `/companies/<guid>`;
 *   a ledger links to its page under it
 */
export default function ChartTree({ nodes, company_href }) {
  return (
    <div className="min-w-0 rounded-md border text-sm">
      <div className="flex items-center gap-3 bg-muted/50 px-3 py-2 font-medium text-muted-foreground">
        <span className="flex-1">Account</span>
        <span className="hidden w-20 lg:block">Type</span>
        <span className="hidden w-14 text-right sm:block">Lines</span>
        <span className="hidden w-28 text-right sm:block">Dr</span>
        <span className="hidden w-28 text-right sm:block">Cr</span>
        <span className="text-right sm:hidden">Closing</span>
      </div>
      <ul aria-label="Chart of accounts">
        {nodes.map((node) => (
          <Node key={`${node.kind}:${node.name}`} node={node} depth={0} company_href={company_href} />
        ))}
      </ul>
    </div>
  );
}

/**
 * One group or ledger, and under an open group its children.
 * @param {{node: TreeNode, depth: number, company_href: string}} props
 */
function Node({ node, depth, company_href }) {
  const [open, setOpen] = useState(node.open ?? depth < 1);
  const is_ledger = node.kind === 'ledger';
  const has_children = !is_ledger && node.children.length > 0;
  const lines = `${COUNT.format(node.lines)} ${node.lines === 1 ? 'line' : 'lines'}`;
  const { dr, cr } = drCr(node.closing_paise);
  const muted = is_ledger ? undefined : 'text-muted-foreground';
  // Phones indent less, so a ledger six levels down still has room for its name.
  const indent = /** @type {React.CSSProperties} */ ({ '--depth': depth });
  // Under the name below lg: the type, on the top-level rows only (every row under them has
  // the same one); and below sm, the lines.
  const show_type = depth === 0 && node.type !== null;

  const name = is_ledger ? (
    <TextLink href={ledgerHref(company_href, node.guid)} className="min-w-0 break-words">
      {node.name}
    </TextLink>
  ) : (
    <span className="min-w-0 break-words">{node.name}</span>
  );

  return (
    <li>
      <div
        style={indent}
        className="flex items-start gap-3 border-t py-2 pr-3 pl-[calc(0.25rem+var(--depth)*0.75rem)] hover:bg-muted/40 sm:pl-[calc(0.5rem+var(--depth)*1.25rem)]"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          {has_children ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="flex min-w-0 items-start gap-1 rounded-sm text-left font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {open ? (
                <ChevronDown aria-hidden="true" className="mt-0.5 size-4 w-5 shrink-0" />
              ) : (
                <ChevronRight aria-hidden="true" className="mt-0.5 size-4 w-5 shrink-0" />
              )}
              {name}
            </button>
          ) : (
            <span className={cn('flex min-w-0 items-start gap-1', !is_ledger && 'font-medium text-muted-foreground')}>
              <span aria-hidden="true" className="w-5 shrink-0" />
              {name}
            </span>
          )}
          <span className={cn('pl-6 text-muted-foreground', show_type ? 'lg:hidden' : 'sm:hidden')}>
            {show_type && accountTypeLabel(node.type)}
            <span className="sm:hidden">
              {show_type && ' · '}
              {lines}
            </span>
          </span>
        </span>
        <span className="hidden w-20 shrink-0 text-muted-foreground lg:block">{accountTypeLabel(node.type)}</span>
        <span className="hidden w-14 shrink-0 text-right tabular-nums text-muted-foreground sm:block">{COUNT.format(node.lines)}</span>
        <span className={cn('hidden w-28 shrink-0 whitespace-nowrap text-right tabular-nums sm:block', muted)}>{dr}</span>
        <span className={cn('hidden w-28 shrink-0 whitespace-nowrap text-right tabular-nums sm:block', muted)}>{cr}</span>
        <span className={cn('shrink-0 whitespace-nowrap text-right tabular-nums sm:hidden', muted)}>{node.closing_paise ? formatMoney(node.closing_paise) : ''}</span>
      </div>
      {has_children && open && (
        <ul>
          {node.children.map((child) => (
            <Node key={`${child.kind}:${child.name}`} node={child} depth={depth + 1} company_href={company_href} />
          ))}
        </ul>
      )}
    </li>
  );
}
