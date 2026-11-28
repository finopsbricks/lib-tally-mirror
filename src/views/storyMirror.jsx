// @ts-check
// The Mirror the views' stories hand them: the readers' answers for the demo company, from
// tests/fixtures/views.json (scripts/gen-view-fixtures.mjs), since a story can't open a company
// file in the browser. Only stories import this.

import AppShell from '../components/AppShell.jsx';
import fixtures from '../../tests/fixtures/views.json';

export { fixtures };

export const PHONE = { viewport: { value: 'iphone13', isRotated: false } };
export const DESKTOP = { viewport: { value: 'desktop', isRotated: false } };

/**
 * A Mirror whose every read answers `answer`, at the local mirror's base.
 * @param {unknown} answer - what the view's reader would return, or 'outdated'
 * @param {Partial<import('./mirror.js').Mirror>} [more]
 * @returns {import('./mirror.js').Mirror}
 */
export function storyMirror(answer, more = {}) {
  const company_href = '/companies/demo-traders-guid';
  return {
    read: async () => /** @type {any} */ (answer),
    company_href,
    crumbs: [
      { text: 'Companies', href: '/' },
      { text: 'Demo Traders Pvt Ltd', href: company_href },
    ],
    ...more,
  };
}

/** Nothing on the page scrolls sideways. */
export const noSidewaysScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

/**
 * The views' stories in the local mirror's shell, on the demo company's pages, as tally-sync
 * mounts them: the breadcrumb bar needs the shell's sidebar.
 * @param {string} pathname - the page's path under the company
 */
export function inShell(pathname) {
  return {
    decorators: [
      (/** @type {() => React.ReactNode} */ Story) => (
        <AppShell companies={[{ guid: 'demo-traders-guid', name: 'Demo Traders Pvt Ltd' }]} version="0.4.0">
          <Story />
        </AppShell>
      ),
    ],
    parameters: { nextjs: { appDirectory: true, navigation: { pathname: `/companies/demo-traders-guid${pathname}` } } },
  };
}
