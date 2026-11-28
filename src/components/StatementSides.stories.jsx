// @ts-check
import { expect, within } from 'storybook/test';
import ReportTree from './ReportTree.jsx';
import { StatementSides } from './reportParts.jsx';

/** @param {string} name @param {number} paise */
const ledger = (name, paise) => ({ key: name, name, href: `/companies/cmp-1/ledgers/${name}`, amounts: [paise], children: [] });

/** @type {import('@storybook/nextjs').Meta<typeof StatementSides>} */
export default {
  title: 'Reports/StatementSides',
  component: StatementSides,
  render: () => (
    <div className="p-3">
      <StatementSides>
        <ReportTree title="Liabilities" columns={['']} rows={[ledger('Capital Account', 10000000), ledger('Sundry Creditors', 89859036)]} total={{ label: 'Total', amounts: [99859036] }} />
        <ReportTree title="Assets" columns={['']} rows={[ledger('Accumulated depreciation on Freehold Computer & End User Devices', 99859036)]} total={{ label: 'Total', amounts: [99859036] }} />
      </StatementSides>
    </div>
  ),
};

/** @param {HTMLElement} canvasElement */
const sides = (canvasElement) => {
  const canvas = within(canvasElement);
  return [canvas.getByRole('region', { name: 'Liabilities' }), canvas.getByRole('region', { name: 'Assets' })].map((el) => el.getBoundingClientRect());
};

/** Desktop: Liabilities beside Assets, as Tally lays them out. */
export const Desktop = {
  globals: { viewport: { value: 'desktop', isRotated: false } },
  play: async ({ canvasElement }) => {
    const [liabilities, assets] = sides(canvasElement);
    await expect(assets.left).toBeGreaterThan(liabilities.right);
    await expect(assets.top).toBe(liabilities.top);
  },
};

/** Phone: the sides stack, Liabilities first; nothing scrolls sideways. */
export const Phone = {
  globals: { viewport: { value: 'iphone13', isRotated: false } },
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(390);
    const [liabilities, assets] = sides(canvasElement);
    await expect(assets.top).toBeGreaterThan(liabilities.bottom);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
