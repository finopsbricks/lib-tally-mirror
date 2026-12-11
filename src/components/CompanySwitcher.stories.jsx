// @ts-check
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Sidebar, SidebarHeader, SidebarInset, SidebarProvider } from '@alexjv89/lib-ui/primitives/sidebar';
import CompanySwitcher from './CompanySwitcher.jsx';

const companies = [
  { guid: 'cmp-1', name: 'Acme Traders' },
  { guid: 'cmp-2', name: 'Shree Ganesh Agro Industries Private Limited - (from 1-Apr-2024)' },
  { guid: 'cmp 3/x', name: 'Bharat Wholesale & Co' },
];

const phone = { viewport: { value: 'iphone13', isRotated: false } };

/** @type {import('@storybook/nextjs').Meta<typeof CompanySwitcher>} */
export default {
  title: 'Navigation/CompanySwitcher',
  component: CompanySwitcher,
  args: { companies, current: companies[0] },
  argTypes: { open: { control: 'boolean' } },
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: '/companies/cmp-1' } } },
  // In a sidebar, as AppSidebar places it. On a phone the sidebar is a closed sheet, so the
  // switcher sits in the page there, as it does inside the open sheet.
  render: (/** @type {any} */ { open = true, ...args }) => (
    <SidebarProvider open={open} onOpenChange={() => {}}>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <CompanySwitcher {...args} />
        </SidebarHeader>
      </Sidebar>
      <SidebarInset>
        <div className="w-72 p-2 sm:hidden">
          <CompanySwitcher {...args} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  ),
};

/** The current company's tile and name; the menu lists every company, the current one ticked, to the right. */
export const Desktop = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Acme Traders/ });
    await expect(button).toBeVisible();
    await userEvent.click(button);
    const menu = await within(document.body).findByRole('menu');
    const items = within(menu).getAllByRole('menuitem');
    await expect(items).toHaveLength(3);
    await expect(items[0]).toHaveAttribute('aria-current', 'true');
    await expect(items[0]).toHaveTextContent('✓');
    await expect(items[1]).not.toHaveAttribute('aria-current');
    await expect(items[0]).toHaveAttribute('href', '/companies/cmp-1');
    await expect(items[2]).toHaveAttribute('href', '/companies/cmp%203%2Fx');
    // The menu animates in: wait for it to settle before measuring.
    await waitFor(() => expect(menu.getBoundingClientRect().left).toBeGreaterThanOrEqual(button.getBoundingClientRect().right));
  },
};

/** A long name truncates in the button and in the menu. */
export const DesktopLongName = {
  args: { current: companies[1] },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Shree Ganesh/ });
    await expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    await userEvent.click(button);
    const menu = await within(document.body).findByRole('menu');
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
  },
};

/** Collapsed to icons: the tile alone, which opens the same menu. */
export const DesktopCollapsed = {
  args: { open: false },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Acme Traders/ });
    await expect(button.getBoundingClientRect().width).toBeLessThanOrEqual(32);
    await userEvent.click(button);
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getAllByRole('menuitem')).toHaveLength(3);
  },
};

/** Phone: the menu opens below the switcher. */
export const Phone = {
  globals: phone,
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBe(390);
    const button = within(canvasElement).getByRole('button', { name: /Acme Traders/ });
    await userEvent.click(button);
    const menu = await within(document.body).findByRole('menu');
    // The menu animates in: wait for it to settle before measuring.
    await waitFor(() => expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(button.getBoundingClientRect().bottom));
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
  },
};
