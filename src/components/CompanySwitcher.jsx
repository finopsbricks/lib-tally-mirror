'use client';
// @ts-check

import Link from 'next/link';
import { ChevronsUpDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@alexjv89/lib-ui/primitives/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@alexjv89/lib-ui/primitives/sidebar';

/**
 * A company's Overview, `/companies/<guid>`.
 * @param {string} guid
 * @returns {string}
 */
export function companyHref(guid) {
  return `/companies/${encodeURIComponent(guid)}`;
}

/**
 * The current company, as the Ledger app's org switcher: its initial on a tile and its name,
 * opening a menu of every company with the current one ticked. Picking one goes to its
 * Overview and closes the phone sheet. Collapsed to icons, only the tile shows.
 * @param {{companies: {guid: string, name: string}[], current: {guid: string, name: string}}} props
 */
export default function CompanySwitcher({ companies, current }) {
  const { isMobile, setOpenMobile } = useSidebar();
  const closeSheet = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <span className="text-sm font-semibold" aria-hidden="true">
                  {current.name.charAt(0)}
                </span>
              </div>
              <span className="flex-1 truncate text-left text-sm font-semibold">{current.name}</span>
              <ChevronsUpDown className="ml-auto" aria-hidden="true" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            align="start"
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}
          >
            <DropdownMenuLabel className="text-xs text-muted-foreground">Companies</DropdownMenuLabel>
            {companies.map((company) => {
              const is_current = company.guid === current.guid;
              return (
                <DropdownMenuItem key={company.guid} asChild className="gap-2 p-2">
                  <Link href={companyHref(company.guid)} onClick={closeSheet} aria-current={is_current ? 'true' : undefined}>
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
                      <span className="text-xs font-semibold" aria-hidden="true">
                        {company.name.charAt(0)}
                      </span>
                    </div>
                    <span className="truncate">{company.name}</span>
                    {is_current && <DropdownMenuShortcut>✓</DropdownMenuShortcut>}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
