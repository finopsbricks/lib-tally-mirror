'use client';
// @ts-check

import { useIsMobile } from '@alexjv89/lib-ui/hooks/use-mobile';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@alexjv89/lib-ui/primitives/table';
import { GroupLink } from './GroupsTable.jsx';
import { DrCrCells, DrCrHeads, LedgerLink } from './ledgerCells.jsx';
import { drCr, formatMoney } from '../web/format.js';

const COUNT = new Intl.NumberFormat('en-IN');

/** @typedef {import('../web/chart.js').ChartNode} ChartNode */

/**
 * What is directly under a group, as Tally's Group Summary lists it: its groups in Tally's
 * order, then its ledgers by name, each with its lines and its closing in a Dr and a Cr column,
 * and the group's total at the foot. A group's figures are the sums of what's under it, so a
 * child group's name and figures are muted, as in the chart's tree; a ledger's are not.
 *
 * On phones each one is a card with its closing as "50,000.00 Dr" (tally-sync docs/architecture/local-mirror.md,
 * The UI; design-standards foundations/responsive › Wide tables become cards).
 * @param {{nodes: ChartNode[], closing_paise: number, company_href: string}} props
 *   `closing_paise` is the group's own rolled-up closing, for the total
 */
export default function GroupChildren({ nodes, closing_paise, company_href }) {
  const is_mobile = useIsMobile();
  const total = drCr(closing_paise);

  if (is_mobile) {
    return (
      <ul aria-label="Under this group" className="flex flex-col gap-2">
        {nodes.map((c) => {
          const is_group = c.kind === 'group';
          return (
            <li key={c.guid || c.name} className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <Name node={c} company_href={company_href} className="line-clamp-2 min-w-0 font-medium" />
                <span className={cn('shrink-0 whitespace-nowrap text-right tabular-nums', is_group && 'text-muted-foreground')}>{formatMoney(c.closing_paise)}</span>
              </div>
              <div className="text-muted-foreground">
                {[is_group ? 'Group' : 'Ledger', is_group && `${COUNT.format(c.ledger_count)} ${c.ledger_count === 1 ? 'ledger' : 'ledgers'}`, `${COUNT.format(c.lines)} ${c.lines === 1 ? 'line' : 'lines'}`]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  const right = 'text-right tabular-nums whitespace-nowrap align-top';
  return (
    <div className="min-w-0 rounded-md border">
      <Table variant="compact" aria-label="Under this group">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="h-9">Name</TableHead>
            <TableHead className="h-9 text-right lg:w-24">Ledgers</TableHead>
            <TableHead className="h-9 text-right lg:w-24">Lines</TableHead>
            <DrCrHeads className="lg:w-36" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {nodes.map((c) => {
            const is_group = c.kind === 'group';
            const muted = is_group ? 'text-muted-foreground' : undefined;
            return (
              <TableRow key={c.guid || c.name}>
                <TableCell className="align-top whitespace-normal">
                  <Name node={c} company_href={company_href} className={is_group ? 'font-medium' : undefined} />
                </TableCell>
                <TableCell className={cn(right, 'text-muted-foreground')}>{is_group ? COUNT.format(c.ledger_count) : ''}</TableCell>
                <TableCell className={cn(right, 'text-muted-foreground')}>{COUNT.format(c.lines)}</TableCell>
                <DrCrCells paise={c.closing_paise} className={muted} />
              </TableRow>
            );
          })}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3} className="font-medium">
              Total
            </TableCell>
            <TableCell className={cn(right, 'font-medium')}>{total.dr}</TableCell>
            <TableCell className={cn(right, 'font-medium')}>{total.cr}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

/**
 * A child's name as a link to its page: a group's or a ledger's.
 * @param {{node: ChartNode, company_href: string, className?: string}} props
 */
function Name({ node, company_href, className }) {
  const ref = { guid: node.guid, name: node.name };
  return node.kind === 'group' ? <GroupLink group={ref} company_href={company_href} className={className} /> : <LedgerLink ledger={ref} company_href={company_href} className={className} />;
}
