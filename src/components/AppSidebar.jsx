'use client';
// @ts-check

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftRight, BookOpen, FileType, FolderTree, Gauge, Landmark, ListTree, ReceiptText, Scale, Target, Tags, TrendingUp } from 'lucide-react';
import Logo from '@alexjv89/lib-ui/components/Logo';
import { Separator } from '@alexjv89/lib-ui/primitives/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@alexjv89/lib-ui/primitives/sidebar';
import CompanySwitcher, { companyHref } from './CompanySwitcher.jsx';

/**
 * @typedef {{title: string, url: string, icon: import('lucide-react').LucideIcon, exact?: boolean}} NavLink
 * @typedef {{label: string, items: NavLink[]}} NavSection
 */

/**
 * A company's pages, by section. Each later page is one line here. List only pages that
 * exist. Overview's section has no label: the switcher above it names the company. The
 * Reports index is reached from each report's breadcrumbs. The cloud mirror's sidebar lists
 * the same sections from its org's base, then its own.
 * @param {string} href the company's page: `/companies/<guid>`, or `/orgs/<o_id>` in the cloud
 * @returns {NavSection[]}
 */
export function companySections(href) {
  return [
    { label: '', items: [{ title: 'Overview', url: href, icon: Gauge, exact: true }] },
    {
      label: 'Masters',
      items: [
        { title: 'Chart of accounts', url: `${href}/chart`, icon: ListTree },
        { title: 'Groups', url: `${href}/groups`, icon: FolderTree },
        { title: 'Ledgers', url: `${href}/ledgers`, icon: BookOpen },
        { title: 'Voucher types', url: `${href}/voucher-types`, icon: FileType },
        { title: 'Cost categories', url: `${href}/cost-categories`, icon: Tags },
        { title: 'Cost centres', url: `${href}/cost-centres`, icon: Target },
      ],
    },
    { label: 'Transactions', items: [{ title: 'Vouchers', url: `${href}/vouchers`, icon: ReceiptText }] },
    {
      label: 'Reports',
      items: [
        { title: 'Trial balance', url: `${href}/reports/trial-balance`, icon: Scale },
        { title: 'Balance sheet', url: `${href}/reports/balance-sheet`, icon: Landmark },
        { title: 'Profit and loss', url: `${href}/reports/profit-loss`, icon: TrendingUp },
        { title: 'Cash flow', url: `${href}/reports/cash-flow`, icon: ArrowLeftRight },
      ],
    },
  ];
}

/**
 * The app's navigation, as the Ledger app's: the logo (linking to All companies), then,
 * inside a company (`/companies/<guid>/...`), the company switcher and that company's
 * pages, and the version at the foot. On All companies there is no company, so the logo
 * alone. No user: the UI runs on one PC with no sign-in.
 * @param {{companies: {guid: string, name: string}[], version: string}} props
 */
export default function AppSidebar({ companies, version }) {
  const pathname = usePathname();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const is_collapsed = state === 'collapsed' && !isMobile;
  const closeSheet = () => {
    if (isMobile) setOpenMobile(false);
  };

  const isUnder = (/** @type {string} */ url) => pathname === url || pathname.startsWith(`${url}/`);

  const company = companies.find((c) => isUnder(companyHref(c.guid)));
  const sections = company
    ? companySections(companyHref(company.guid)).map((section) => ({
        ...section,
        items: section.items.map((item) => ({ ...item, active: item.exact ? pathname === item.url : isUnder(item.url) })),
      }))
    : [];

  return (
    <Sidebar collapsible="icon">
      <div className="flex-none">
        {/* The logo's link closes the phone sheet, as the pages' links do. */}
        <div className={`flex items-center py-2 ${is_collapsed ? 'px-0' : 'px-2'}`} onClick={closeSheet}>
          <Logo offering={is_collapsed ? '' : 'Tally Sync'} href="/" className="px-2" />
        </div>
        {company && (
          <>
            <Separator className="py-0" />
            <SidebarHeader>
              <CompanySwitcher companies={companies} current={company} />
            </SidebarHeader>
          </>
        )}
      </div>
      <SidebarContent>
        {sections.length > 0 && (
          <nav aria-label="Main">
            {sections.map((section) => (
              <NavGroup key={section.label} label={section.label} items={section.items} onNavigate={closeSheet} />
            ))}
          </nav>
        )}
      </SidebarContent>
      <SidebarFooter>
        {!is_collapsed && <p className="px-2 text-xs text-muted-foreground">v{version}</p>}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/**
 * One group of sidebar links, labelled unless `label` is ''. The label hides when the
 * sidebar is collapsed to icons; each item keeps its name as a tooltip there. Collapsed, lib-ui pulls the hidden
 * label up over the previous group's last item, so it must not take that item's clicks.
 * An active item on another page of its section (the company, on its chart) is the
 * current item of its set, not the current page.
 * @param {{label: string, items: (NavLink & {active: boolean})[], onNavigate: () => void}} props
 */
export function NavGroup({ label, items, onNavigate }) {
  const pathname = usePathname();
  return (
    <SidebarGroup>
      {label && (
        <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
          <span className="truncate">{label}</span>
        </SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton asChild tooltip={item.title} isActive={item.active}>
                <Link href={item.url} onClick={onNavigate} aria-current={item.active ? (pathname === item.url ? 'page' : 'true') : undefined}>
                  <item.icon size={16} aria-hidden="true" />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
