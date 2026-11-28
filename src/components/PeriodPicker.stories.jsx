// @ts-check
import { expect, within } from 'storybook/test';
import { PeriodPicker } from './reportParts.jsx';

const phone = { viewport: { value: 'iphone13', isRotated: false } };
const desktop = { viewport: { value: 'desktop', isRotated: false } };
const base = '/companies/cmp-1/reports/profit-loss';

/** @type {import('@storybook/nextjs').Meta<typeof PeriodPicker>} */
export default {
  title: 'Reports/PeriodPicker',
  component: PeriodPicker,
  args: { base, date_from: '2026-04-01', date_to: '2026-11-27' },
  render: (/** @type {any} */ args) => (
    <div className="p-3">
      <PeriodPicker {...args} />
    </div>
  ),
};

const fitsWidth = async () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);

/** A period: From and To submit to the report; the financial year's quarters and the whole year are links. */
export const DesktopPeriod = {
  globals: desktop,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('From')).toHaveValue('2026-04-01');
    await expect(canvas.getByLabelText('To')).toHaveValue('2026-11-27');
    await expect(canvas.getByRole('form', { name: 'Period' })).toHaveAttribute('action', base);
    const presets = within(canvas.getByRole('navigation', { name: 'Financial year presets' })).getAllByRole('link');
    await expect(presets.map((p) => p.textContent)).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'FY 26-27']);
    await expect(presets[3]).toHaveAttribute('href', `${base}?date_from=2027-01-01&date_to=2027-03-31`);
    // The financial year to date isn't a preset, so none is current.
    for (const p of presets) await expect(p).not.toHaveAttribute('aria-current');
    // Desktop: the presets sit on the form's row.
    await expect(Math.abs(presets[0].getBoundingClientRect().bottom - canvas.getByRole('button', { name: 'Show' }).getBoundingClientRect().bottom)).toBeLessThan(8);
  },
};

/** A preset's own period marks it current. */
export const DesktopPresetCurrent = {
  globals: desktop,
  args: { date_from: '2026-07-01', date_to: '2026-09-30' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: 'Q2' })).toHaveAttribute('aria-current', 'true');
  },
};

/** Phone: the dates and Show fit the width, the presets wrap under them; nothing scrolls sideways. */
export const PhonePeriod = {
  globals: phone,
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(390);
    const canvas = within(canvasElement);
    const q1 = canvas.getByRole('link', { name: 'Q1' });
    await expect(q1.getBoundingClientRect().top).toBeGreaterThan(canvas.getByRole('button', { name: 'Show' }).getBoundingClientRect().bottom);
    await fitsWidth();
  },
};

/** An as-at date, for the trial balance and balance sheet: one date, no presets. */
export const PhoneDate = {
  globals: phone,
  args: { base: '/companies/cmp-1/reports/balance-sheet', as_of: '2026-11-27', date_from: undefined, date_to: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('As at')).toHaveValue('2026-11-27');
    await expect(canvas.queryByRole('navigation')).toBeNull();
    await fitsWidth();
  },
};
