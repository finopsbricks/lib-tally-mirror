// @ts-check
import { expect, within } from 'storybook/test';
import LedgersPage from './LedgersPage.jsx';
import { DESKTOP, PHONE, fixtures, inShell, noSidewaysScroll, storyMirror } from './storyMirror.jsx';

/** A list page: the ledgers with their filters, as both mirrors mount it. */
export default {
  title: 'Views/LedgersPage',
  component: LedgersPage,
  ...inShell('/ledgers'),
  args: { mirror: storyMirror(fixtures.ledgers), search: {} },
};

/** Desktop: the filters in a row, the ledgers as a table, linking under the mirror's base. */
export const Desktop = {
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('heading', { name: 'Ledgers' })).toBeInTheDocument();
    await expect(canvas.getByRole('table')).toBeInTheDocument();
    await expect(canvas.getByRole('link', { name: 'Acme Logistics' })).toHaveAttribute('href', expect.stringMatching(/^\/companies\/demo-traders-guid\/ledgers\//));
    await expect(canvas.getByRole('search', { name: 'Filter ledgers' })).toBeInTheDocument();
  },
};

/** Phone: the ledgers as cards, nothing scrolls sideways. */
export const Phone = {
  globals: PHONE,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(window.innerWidth).toBe(390);
    await expect(await canvas.findByRole('list', { name: 'Ledgers' })).toBeInTheDocument();
    await expect(canvas.queryByRole('table')).toBeNull();
    await expect(noSidewaysScroll()).toBe(true);
  },
};

/** Under the cloud's base, the links follow the base the mirror gives. */
export const CloudBase = {
  globals: DESKTOP,
  args: { mirror: storyMirror(fixtures.ledgers, { company_href: '/orgs/acme', crumbs: [{ text: 'Orgs', href: '/orgs' }, { text: 'Acme', href: '/orgs/acme' }] }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('link', { name: 'Acme Logistics' })).toHaveAttribute('href', expect.stringMatching(/^\/orgs\/acme\/ledgers\//));
    await expect(canvas.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/orgs/acme');
  },
};

/** Waiting, in the local mirror's words: an older tally-sync wrote the file. */
export const WaitingOnPhone = {
  globals: PHONE,
  args: { mirror: storyMirror('outdated') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Waiting for the next sync')).toBeInTheDocument();
    await expect(canvas.getByText(/the ledgers show here then/)).toBeInTheDocument();
    await expect(noSidewaysScroll()).toBe(true);
  },
};

/** Waiting, in the mirror's own words (the cloud's, through `waiting`). */
export const WaitingInTheMirrorsWords = {
  globals: DESKTOP,
  args: { mirror: storyMirror('outdated', { waiting: <p>Waiting for the agent&apos;s next upload</p> }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Waiting for the agent's next upload")).toBeInTheDocument();
    await expect(canvas.queryByText('Waiting for the next sync')).toBeNull();
  },
};
