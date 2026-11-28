// @ts-check
// What a page body needs from the app that mounts it. The views are the mirror's pages, the same
// in the local mirror (tally-sync: a company file under /companies/<guid>) and the cloud mirror
// (tally.finopsbricks.com: an org's rows under /orgs/<o_id>). Each app's page file resolves its
// company, builds a Mirror and renders the view; the view does the rest.

/**
 * @typedef {Object} Mirror
 * @property {<T>(read: (db: import('../web/query.js').MirrorDb) => Promise<T>) => Promise<T|'outdated'|null>} read
 *   runs a reader on the company: null when there is no such company (the page is not found),
 *   'outdated' when the mirror can't be read yet (the page shows `waiting`)
 * @property {string} company_href - the company's base path, which every link is built from:
 *   `/companies/<guid>` or `/orgs/<o_id>`
 * @property {{text: string, href?: string}[]} crumbs - the breadcrumbs down to the company,
 *   which the page adds its own to: `Companies › <company>` or `Orgs › <org>`
 * @property {import('react').ReactNode} [waiting] - what a page shows while the mirror is
 *   'outdated', in the mirror's words; the local mirror's WaitingForSync when not given
 * @property {boolean} [scroll_area] - the app's shell holds the page to the viewport and
 *   scrolls the area under the breadcrumb bar, not the document (MainContainer)
 */

export {};
