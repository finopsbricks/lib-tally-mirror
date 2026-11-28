// @ts-check
import { expect, userEvent, within } from 'storybook/test';
import ReportTree from './ReportTree.jsx';

const phone = { viewport: { value: 'iphone13', isRotated: false } };
const desktop = { viewport: { value: 'desktop', isRotated: false } };

/** @typedef {import('./ReportTree.jsx').ReportRow} ReportRow */

/**
 * @param {string} name
 * @param {(number|null)[]} amounts
 * @param {ReportRow[]} [children]
 * @returns {ReportRow}
 */
const row = (name, amounts, children = []) => ({
  key: name,
  name,
  href: `/companies/cmp-1/${children.length ? 'groups' : 'ledgers'}/${encodeURIComponent(name)}`,
  amounts,
  children,
});

/** A trial balance as Citara's: a long ledger name deep down, a group holding debit and credit ledgers. */
const trial_balance = [
  row('Capital Account', [15609535_42, null], [row('Reserves & Surplus', [15749765_42, null], [row('Profit brought forward', [15749765_42, null])]), row('Share Capital', [null, 140230_00])]),
  row('Current Liabilities', [null, 37614623_06], [
    row('Duties & Taxes', [2944630_78, null], [row('GST - UP', [2944630_78, null])]),
    row('Sundry Creditors', [null, 37853323_39], [
      row('Distributor Payable-Other', [null, 37853323_39], [row('Amrapali Sapphire Phase-2 Apartment Owners Association Noida Sector 45', [null, 37853323_39])]),
    ]),
  ]),
  row('Fixed Assets', [1030044_83, null], [row('Accumulated depreciation on Freehold Furniture and Fixtures', [null, 18317_00]), row('Electrical Equipment', [1048361_83, null])]),
  { key: 'pl', name: 'Profit & Loss A/c', href: '/companies/cmp-1/ledgers/pl', amounts: [19792739_58, null], children: [] },
];
const tb_total = { label: 'Total', amounts: [112299308_66, 112299308_66] };

/** @type {import('@storybook/nextjs').Meta<typeof ReportTree>} */
export default {
  title: 'Reports/ReportTree',
  component: ReportTree,
  args: { title: 'Account', heading: false, columns: ['Dr', 'Cr'], rows: trial_balance, total: tb_total, open_depth: 0 },
  render: (/** @type {any} */ args) => (
    <div className="p-3">
      <ReportTree {...args} />
    </div>
  ),
};

/**
 * @param {HTMLElement} canvasElement
 * @param {string} name
 */
const rowOf = (canvasElement, name) => /** @type {HTMLElement} */ (within(canvasElement).getByRole('link', { name }).closest('li')?.firstElementChild);

/** No sideways scroll: the page is no wider than the window. */
const fitsWidth = async () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);

/** The trial balance starts condensed; a group opens to its groups and ledgers, each a link, each figure in its side's column. */
export const DesktopTrialBalance = {
  globals: desktop,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('link', { name: 'Share Capital' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Open Capital Account' }));
    await expect(canvas.getByRole('button', { name: 'Close Capital Account' })).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByRole('link', { name: 'Capital Account' })).toHaveAttribute('href', '/companies/cmp-1/groups/Capital%20Account');
    await expect(canvas.getByRole('link', { name: 'Share Capital' })).toHaveAttribute('href', '/companies/cmp-1/ledgers/Share%20Capital');
    // Desktop: the figures share the name's line; a credit sits in the Cr column, the Dr one blank.
    const share = rowOf(canvasElement, 'Share Capital');
    const cells = share.lastElementChild?.children ?? [];
    await expect(cells[0]).toHaveTextContent(/^$/);
    await expect(cells[1]).toHaveTextContent('1,40,230.00');
    await expect(Math.abs(cells[1].getBoundingClientRect().top - share.getBoundingClientRect().top)).toBeLessThan(12);
    await expect(canvas.getByText('Total').closest('div')).toHaveTextContent('11,22,99,308.66');
    await fitsWidth();
  },
};

/** Phone: two columns go on a line under the name, so a long name deep down keeps its width; nothing scrolls sideways. */
export const PhoneTrialBalance = {
  globals: phone,
  args: { open_depth: 9 },
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(390);
    const deep = rowOf(canvasElement, 'Amrapali Sapphire Phase-2 Apartment Owners Association Noida Sector 45');
    const name = within(canvasElement).getByRole('link', { name: /Amrapali/ });
    const amounts = /** @type {HTMLElement} */ (deep.lastElementChild);
    await expect(amounts.getBoundingClientRect().top).toBeGreaterThanOrEqual(name.getBoundingClientRect().bottom - 1);
    await expect(amounts).toHaveTextContent('3,78,53,323.39');
    await fitsWidth();
  },
};

/** Just below the line (639): still the phone layout. */
export const BelowSmTrialBalance = {
  globals: { viewport: { value: 'below_sm', isRotated: false } },
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(639);
    const capital = rowOf(canvasElement, 'Capital Account');
    const name = within(canvasElement).getByRole('link', { name: 'Capital Account' });
    await expect(/** @type {HTMLElement} */ (capital.lastElementChild).getBoundingClientRect().top).toBeGreaterThanOrEqual(name.getBoundingClientRect().bottom - 1);
  },
};

/** At the line (640): the desktop layout, figures beside the name. */
export const AtSmTrialBalance = {
  globals: { viewport: { value: 'at_sm', isRotated: false } },
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(640);
    const capital = rowOf(canvasElement, 'Capital Account');
    await expect(Math.abs(/** @type {HTMLElement} */ (capital.lastElementChild).getBoundingClientRect().top - capital.getBoundingClientRect().top)).toBeLessThan(12);
    await fitsWidth();
  },
};

const liabilities = [
  row('Capital Account', [-15609535_42], [row('Reserves & Surplus', [-15749765_42]), row('Share Capital', [140230_00])]),
  row('Current Liabilities', [37614623_06], [row('Sundry Creditors', [37853323_39]), row('Duties & Taxes', [-2944630_78])]),
  {
    key: 'pl',
    name: 'Profit & Loss A/c',
    href: '/companies/cmp-1/ledgers/pl',
    amounts: [-33666352_80],
    children: [
      { key: 'opening', name: 'Opening balance', amounts: [-19792739_58], children: [] },
      { key: 'current', name: 'Current period', amounts: [-13873613_22], children: [] },
    ],
  },
];

/** A statement's side, one amount: an h2 heads it, a figure against its side has a minus, Profit & Loss A/c opens to its two lines. */
export const PhoneStatement = {
  globals: phone,
  args: { title: 'Liabilities', heading: true, columns: [''], rows: liabilities, total: { label: 'Total', amounts: [7702947_84] }, open_depth: 1 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Liabilities' })).toBeVisible();
    await expect(canvas.getByText('Opening balance')).toBeVisible();
    await expect(canvas.getByText('-1,97,92,739.58')).toBeVisible();
    // One amount stays beside the name on a phone.
    const share = rowOf(canvasElement, 'Share Capital');
    await expect(Math.abs(/** @type {HTMLElement} */ (share.lastElementChild).getBoundingClientRect().top - share.getBoundingClientRect().top)).toBeLessThan(12);
    await fitsWidth();
  },
};

/** Cash flow: In and Out, a ledger's figures coloured by direction, a group's muted. */
export const DesktopCashFlow = {
  globals: desktop,
  args: {
    title: 'Where it came from and went',
    heading: true,
    columns: ['In', 'Out'],
    tones: ['in', 'out'],
    rows: [row('Sundry Debtors', [57756484_01, null], [row('Acme Retail Private Limited', [57756484_01, null])]), row('Accrued Payroll', [null, 37148242_00], [row('Salary Payable', [null, 37148242_00])])],
    total: { label: 'Total', amounts: [57756484_01, 37148242_00] },
    open_depth: 1,
  },
  play: async ({ canvasElement }) => {
    const acme = rowOf(canvasElement, 'Acme Retail Private Limited');
    await expect(acme.lastElementChild?.children[0]).toHaveClass('text-amount-in');
    const salary = rowOf(canvasElement, 'Salary Payable');
    await expect(salary.lastElementChild?.children[1]).toHaveClass('text-amount-out');
    const debtors = rowOf(canvasElement, 'Sundry Debtors');
    await expect(debtors.lastElementChild?.children[0]).not.toHaveClass('text-amount-in');
  },
};

/** Nothing in the period: the tree says so. */
export const PhoneEmpty = {
  globals: phone,
  args: { rows: [], total: undefined, empty: 'No group or ledger has a balance at this date.' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No group or ledger has a balance at this date.')).toBeVisible();
  },
};
