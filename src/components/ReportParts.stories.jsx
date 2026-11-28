// @ts-check
import { expect, within } from 'storybook/test';
import { BooksFromNote, CheckLine, SummaryLines } from './reportParts.jsx';

const phone = { viewport: { value: 'iphone13', isRotated: false } };
const desktop = { viewport: { value: 'desktop', isRotated: false } };

/** @type {import('@storybook/nextjs').Meta} */
export default {
  title: 'Reports/Parts',
  render: (/** @type {any} */ args) => (
    <div className="flex flex-col gap-3 p-3">
      <BooksFromNote books_from="2026-04-01" from={args.from} />
      <SummaryLines
        label="Net profit"
        lines={[
          { label: 'Gross loss', paise: 1364018_60 },
          { label: 'Add indirect income', paise: 2_00 },
          { label: 'Less indirect expenses', paise: 12509596_62 },
          { label: 'Net loss', paise: 13873613_22 },
        ]}
      />
      <CheckLine difference_paise={args.difference_paise} agrees="Debits equal credits." title="Debits and credits differ" />
    </div>
  ),
  args: { from: '2026-03-31', difference_paise: 0 },
};

/** A date before the books start gets the note; the lines sum down to a strong last one; the report agrees. */
export const Desktop = {
  globals: desktop,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/The books start on 1 Apr 2026/)).toBeVisible();
    const last = canvas.getByText('Net loss').closest('div');
    await expect(last).toHaveClass('font-semibold');
    await expect(last).toHaveTextContent('1,38,73,613.22');
    await expect(canvas.getByText('Agrees')).toBeVisible();
  },
};

/** Phone: a date from the books' start has no note; a report off by something says by how much; nothing scrolls sideways. */
export const PhoneOff = {
  globals: phone,
  args: { from: '2026-04-01', difference_paise: -500_00 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(/The books start/)).toBeNull();
    await expect(canvas.getByRole('alert')).toHaveTextContent('Off by 500.00');
    await expect(canvas.queryByText('Agrees')).toBeNull();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
