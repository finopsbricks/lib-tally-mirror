// @ts-check
import { expect, within } from 'storybook/test';
import { Badge } from '@alexjv89/lib-ui/primitives/badge';
import OverviewPage from './OverviewPage.jsx';
import { DESKTOP, PHONE, fixtures, inShell, noSidewaysScroll } from './storyMirror.jsx';

/** The overview's shared part, with each mirror's own parts in its slots. */
export default {
  title: 'Views/OverviewPage',
  component: OverviewPage,
  ...inShell(''),
  args: {
    crumbs: [{ text: 'Companies', href: '/' }, { text: 'Demo Traders Pvt Ltd' }],
    company_href: '/companies/demo-traders-guid',
    name: 'Demo Traders Pvt Ltd',
    badge: <Badge variant="success">Synced</Badge>,
    meta: ['Loaded in Tally', 'Books from 1 Apr 2026'],
    history: <section aria-label="Recent syncs">A mirror's own history goes here.</section>,
    mirror: fixtures.company,
  },
};

/** Desktop: the tie-out, the mirror's history, then masters and transactions side by side. */
export const Desktop = {
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('heading', { name: 'Demo Traders Pvt Ltd' })).toBeInTheDocument();
    await expect(canvas.getByRole('heading', { name: 'Tie-out' })).toBeInTheDocument();
    await expect(canvas.getByRole('region', { name: 'Recent syncs' })).toBeInTheDocument();
    await expect(within(canvas.getByRole('table', { name: 'Masters' })).getByRole('link', { name: 'Ledgers' })).toHaveAttribute('href', '/companies/demo-traders-guid/ledgers');
    const [masters, transactions] = [canvas.getByRole('table', { name: 'Masters' }), canvas.getByRole('table', { name: 'Transactions' })].map((t) => t.getBoundingClientRect());
    await expect(transactions.left).toBeGreaterThan(masters.right);
  },
};

/** Phone: the same blocks stacked, nothing scrolls sideways. */
export const Phone = {
  globals: PHONE,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(window.innerWidth).toBe(390);
    const [masters, transactions] = [await canvas.findByRole('table', { name: 'Masters' }), canvas.getByRole('table', { name: 'Transactions' })].map((t) => t.getBoundingClientRect());
    await expect(transactions.top).toBeGreaterThan(masters.bottom);
    await expect(noSidewaysScroll()).toBe(true);
  },
};

/** Nothing mirrored yet: the notice, no tie-out and no objects. */
export const NothingMirrored = {
  globals: PHONE,
  args: { mirror: null, history: undefined, notice: <p>Not synced yet</p> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Not synced yet')).toBeInTheDocument();
    await expect(canvas.queryByRole('heading', { name: 'Tie-out' })).toBeNull();
    await expect(canvas.queryByRole('table')).toBeNull();
  },
};
