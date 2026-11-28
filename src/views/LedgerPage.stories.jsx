// @ts-check
import { expect, within } from 'storybook/test';
import LedgerPage from './LedgerPage.jsx';
import { DESKTOP, PHONE, fixtures, inShell, noSidewaysScroll, storyMirror } from './storyMirror.jsx';

/** A detail page: one ledger with its balance, details, entries and bills. */
export default {
  title: 'Views/LedgerPage',
  component: LedgerPage,
  ...inShell('/ledgers/x'),
  args: { mirror: storyMirror(fixtures.ledger), ledger_guid: fixtures.ledger_guid, search: {} },
};

/** Desktop: the balance card beside the details, the entries and bills as tables. */
export const Desktop = {
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('heading', { name: 'Acme Logistics' })).toBeInTheDocument();
    await expect(canvas.getByRole('table', { name: 'Entries' })).toBeInTheDocument();
    await expect(canvas.getByRole('table', { name: 'Bills' })).toBeInTheDocument();
    await expect(within(canvas.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', { name: 'Ledgers' })).toHaveAttribute('href', '/companies/demo-traders-guid/ledgers');
  },
};

/** Phone: entries and bills as cards, nothing scrolls sideways. */
export const Phone = {
  globals: PHONE,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(window.innerWidth).toBe(390);
    await expect(await canvas.findByRole('list', { name: 'Entries' })).toBeInTheDocument();
    await expect(canvas.getByRole('list', { name: 'Bills' })).toBeInTheDocument();
    await expect(canvas.queryByRole('table', { name: 'Entries' })).toBeNull();
    await expect(noSidewaysScroll()).toBe(true);
  },
};
