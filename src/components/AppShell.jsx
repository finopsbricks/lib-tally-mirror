'use client';
// @ts-check

import { AppLayout } from '@alexjv89/lib-ui';
import AppSidebar from './AppSidebar.jsx';

/**
 * lib-ui's app shell with this app's sidebar.
 * @param {{companies: {guid: string, name: string}[], version: string, children: React.ReactNode}} props
 */
export default function AppShell({ companies, version, children }) {
  return (
    <AppLayout sidebar={AppSidebar} sidebarProps={{ companies, version }}>
      {children}
    </AppLayout>
  );
}
