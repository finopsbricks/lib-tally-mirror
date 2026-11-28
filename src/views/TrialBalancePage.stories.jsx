// @ts-check
import { expect, within } from 'storybook/test';
import TrialBalancePage from './TrialBalancePage.jsx';
import { DESKTOP, PHONE, fixtures, inShell, noSidewaysScroll, storyMirror } from './storyMirror.jsx';

/** A report: the trial balance at a date, its tree and whether the totals agree. */
export default {
  title: 'Views/TrialBalancePage',
  component: TrialBalancePage,
  ...inShell('/reports/trial-balance'),
  args: { mirror: storyMirror(fixtures.trial_balance), search: { date: '2026-06-30' } },
};

/** Desktop: the date picker, the tree with Dr and Cr columns, the check line. */
export const Desktop = {
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('heading', { name: 'Trial balance' })).toBeInTheDocument();
    await expect(canvas.getByRole('form', { name: 'Date' })).toBeInTheDocument();
    await expect(canvas.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/companies/demo-traders-guid/reports');
  },
};

/** Phone: the same report, nothing scrolls sideways. */
export const Phone = {
  globals: PHONE,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(window.innerWidth).toBe(390);
    await expect(await canvas.findByRole('heading', { name: 'Trial balance' })).toBeInTheDocument();
    await expect(noSidewaysScroll()).toBe(true);
  },
};

/** Waiting: the report's own name in the local mirror's words. */
export const Waiting = {
  globals: PHONE,
  args: { mirror: storyMirror('outdated') },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText(/the trial balance shows here then/)).toBeInTheDocument();
  },
};
