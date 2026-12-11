// @ts-check
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@alexjv89/lib-ui/primitives/sidebar';
import AppSidebar from './AppSidebar.jsx';

const companies = [
  { guid: 'cmp-1', name: 'Acme Traders' },
  { guid: 'cmp-2', name: 'Shree Ganesh Agro Industries Private Limited - (from 1-Apr-2024)' },
  { guid: 'cmp 3/x', name: 'Bharat Wholesale & Co' },
];

const phone = { viewport: { value: 'iphone13', isRotated: false } };

/**
 * On a phone the sidebar is off screen until the trigger opens it as a sheet. Waits for the
 * phone layout (no sidebar in the page) before tapping, then returns the sheet.
 * @param {HTMLElement} canvasElement
 */
async function openSheet(canvasElement) {
  await expect(window.innerWidth).toBe(390);
  const canvas = within(canvasElement);
  await waitFor(() => expect(canvas.queryByRole('link', { name: /Tally Sync|Home/ })).toBeNull());
  await userEvent.click(canvas.getByRole('button', { name: 'Toggle Sidebar' }));
  return within(document.body).findByRole('dialog');
}

/**
 * @param {string} pathname
 */
const at = (pathname) => ({ nextjs: { appDirectory: true, navigation: { pathname } } });

/** @type {import('@storybook/nextjs').Meta<typeof AppSidebar>} */
export default {
  title: 'Navigation/AppSidebar',
  component: AppSidebar,
  args: { companies, version: '0.3.0' },
  argTypes: { open: { control: 'boolean' } },
  render: (/** @type {any} */ { open = true, ...args }) => (
    <SidebarProvider open={open} onOpenChange={() => {}}>
      <AppSidebar {...args} />
      <SidebarInset>
        <header className="flex h-12 items-center border-b px-4">
          <SidebarTrigger />
        </header>
        <main className="p-4">Page</main>
      </SidebarInset>
    </SidebarProvider>
  ),
};

/** Inside a company, on a ledger's page: the switcher names the company; Ledgers is the current item of its set. */
export const DesktopInCompany = {
  parameters: at('/companies/cmp-1/ledgers/led-1'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Tally Sync' })).toHaveAttribute('href', '/');
    await expect(canvas.getByRole('button', { name: /Acme Traders/ })).toBeVisible();
    const nav = canvas.getByRole('navigation', { name: 'Main' });
    await expect(within(nav).getByRole('link', { name: 'Ledgers' })).toHaveAttribute('aria-current', 'true');
    await expect(within(nav).getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
    await expect(within(nav).getByText('Masters')).toBeVisible();
    await expect(within(nav).getByText('Transactions')).toBeVisible();
    // The company label and the Companies list are gone.
    await expect(within(nav).queryByText('Acme Traders')).toBeNull();
    await expect(canvas.queryByRole('link', { name: 'All companies' })).toBeNull();
    await expect(canvas.getByText('v0.3.0')).toBeVisible();
  },
};

/** Overview is current only on its own page. */
export const DesktopOverview = {
  parameters: at('/companies/cmp-1'),
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: 'Main' });
    await expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
  },
};

/** A long company name truncates in the switcher; nothing spills out of the sidebar. */
export const DesktopLongName = {
  parameters: at('/companies/cmp-2/vouchers'),
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Shree Ganesh/ });
    await expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(256);
  },
};

/** A guid with characters a URL escapes: the switcher still finds the company, and links stay encoded. */
export const DesktopEncodedGuid = {
  parameters: at('/companies/cmp%203%2Fx/groups'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: /Bharat Wholesale/ })).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Groups' })).toHaveAttribute('href', '/companies/cmp%203%2Fx/groups');
  },
};

/** All companies: no company, so the logo alone. */
export const DesktopAllCompanies = {
  parameters: at('/'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Tally Sync' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: /Acme|Shree|Bharat/ })).toBeNull();
    await expect(canvas.queryByRole('navigation', { name: 'Main' })).toBeNull();
  },
};

/** Collapsed to icons: the logo alone (named Home), the switcher's tile, the pages' icons; no version. */
export const DesktopCollapsed = {
  args: { open: false },
  parameters: at('/companies/cmp-1/ledgers'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    await expect(canvas.queryByText('Tally Sync')).toBeNull();
    const switcher = canvas.getByRole('button', { name: /Acme Traders/ });
    await expect(switcher.getBoundingClientRect().width).toBeLessThanOrEqual(32);
    await expect(canvas.queryByText('v0.3.0')).toBeNull();
    await expect(canvas.getByRole('link', { name: 'Ledgers' })).toHaveAttribute('aria-current', 'page');
  },
};

/** Collapsed: the switcher's tile opens the same menu, to the right. */
export const DesktopCollapsedMenu = {
  args: { open: false },
  parameters: at('/companies/cmp-1/ledgers'),
  play: async ({ canvasElement }) => {
    const switcher = within(canvasElement).getByRole('button', { name: /Acme Traders/ });
    await userEvent.click(switcher);
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getAllByRole('menuitem')).toHaveLength(3);
    // The menu animates in: wait for it to settle before measuring.
    await waitFor(() => expect(menu.getBoundingClientRect().left).toBeGreaterThanOrEqual(switcher.getBoundingClientRect().right));
  },
};

/** On a report: Reports, after Transactions, lists the four; the report is the current page. */
export const DesktopOnReport = {
  parameters: at('/companies/cmp-1/reports/balance-sheet'),
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: 'Main' });
    const labels = within(nav).getAllByText(/^(Masters|Transactions|Reports)$/).map((el) => el.textContent);
    await expect(labels).toEqual(['Masters', 'Transactions', 'Reports']);
    for (const [name, path] of [
      ['Trial balance', 'trial-balance'],
      ['Balance sheet', 'balance-sheet'],
      ['Profit and loss', 'profit-loss'],
      ['Cash flow', 'cash-flow'],
    ]) {
      await expect(within(nav).getByRole('link', { name })).toHaveAttribute('href', `/companies/cmp-1/reports/${path}`);
    }
    await expect(within(nav).getByRole('link', { name: 'Balance sheet' })).toHaveAttribute('aria-current', 'page');
    await expect(within(nav).getByRole('link', { name: 'Trial balance' })).not.toHaveAttribute('aria-current');
  },
};

/** Phone: the sheet reaches the Reports at its foot; picking one closes it. */
export const PhoneOnReport = {
  globals: phone,
  parameters: at('/companies/cmp-1/reports/trial-balance'),
  play: async ({ canvasElement }) => {
    const body = within(document.body);
    const sheet = await openSheet(canvasElement);
    const cash_flow = within(sheet).getByRole('link', { name: 'Cash flow' });
    cash_flow.scrollIntoView();
    await waitFor(() => expect(cash_flow.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight));
    await expect(within(sheet).getByRole('link', { name: 'Trial balance' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(cash_flow);
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** Phone: the sidebar is a sheet from the trigger; picking a page closes it. */
export const PhoneInCompany = {
  globals: phone,
  parameters: at('/companies/cmp-1/ledgers'),
  play: async ({ canvasElement }) => {
    const body = within(document.body);
    await expect(body.queryByRole('dialog')).toBeNull();
    const sheet = await openSheet(canvasElement);
    await expect(within(sheet).getByRole('button', { name: /Acme Traders/ })).toBeVisible();
    await userEvent.click(within(sheet).getByRole('link', { name: 'Groups' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** Phone: the switcher's menu opens below it; picking a company closes the sheet. */
export const PhoneSwitchCompany = {
  globals: phone,
  parameters: at('/companies/cmp-1/ledgers'),
  play: async ({ canvasElement }) => {
    const body = within(document.body);
    const sheet = await openSheet(canvasElement);
    const switcher = within(sheet).getByRole('button', { name: /Acme Traders/ });
    await userEvent.click(switcher);
    const menu = await body.findByRole('menu');
    // The menu animates in: wait for it to settle before measuring.
    await waitFor(() => expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(switcher.getBoundingClientRect().bottom));
    const bharat = within(menu).getByRole('menuitem', { name: /Bharat Wholesale/ });
    await expect(bharat).toHaveAttribute('href', '/companies/cmp%203%2Fx');
    await userEvent.click(bharat);
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** Phone, All companies: the sheet holds the logo alone. */
export const PhoneAllCompanies = {
  globals: phone,
  parameters: at('/'),
  play: async ({ canvasElement }) => {
    const sheet = await openSheet(canvasElement);
    await expect(within(sheet).getByRole('link', { name: 'Tally Sync' })).toBeVisible();
    await expect(within(sheet).queryByRole('navigation', { name: 'Main' })).toBeNull();
  },
};
