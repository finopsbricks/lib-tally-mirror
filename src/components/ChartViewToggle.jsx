'use client';
// @ts-check

import { useRouter } from 'next/navigation';
import { Network, Table2 } from 'lucide-react';
import OutlineToggleGroup from '@alexjv89/lib-ui/components/OutlineToggleGroup';

/**
 * Tree or Table for the chart of accounts (design-standards SegmentedControl: a view kept in
 * the URL, segments are buttons). Icons only on phones, so it shares the title's row.
 * @param {{view: 'tree'|'table', tree_href: string, table_href: string}} props - each view's URL,
 *   with the filters kept
 */
export default function ChartViewToggle({ view, tree_href, table_href }) {
  const router = useRouter();
  return (
    <OutlineToggleGroup
      value={view}
      onValueChange={(/** @type {string} */ next) => router.push(next === 'table' ? table_href : tree_href)}
      size="compact"
      options={[
        {
          value: 'tree',
          ariaLabel: 'Tree view',
          label: (
            <>
              <Network aria-hidden="true" />
              <span className="hidden sm:inline">Tree</span>
            </>
          ),
        },
        {
          value: 'table',
          ariaLabel: 'Table view',
          label: (
            <>
              <Table2 aria-hidden="true" />
              <span className="hidden sm:inline">Table</span>
            </>
          ),
        },
      ]}
    />
  );
}
