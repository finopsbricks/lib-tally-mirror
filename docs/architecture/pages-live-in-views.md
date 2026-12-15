# Pages Live in views/

The body of each mirror page lives in `src/views/`, not in the apps (tally-sync and
tally.finopsbricks.com). There is one async server component per page, from `OverviewPage`
to `CashFlowPage`: the files in `src/views/`. An app's page file only resolves its company,
builds a `Mirror` (`src/views/mirror.js`) and renders the view:

```jsx
// tally-sync: src/app/companies/[guid]/ledgers/[ledger_guid]/page.jsx
export default async function Page({ params, searchParams }) {
  return <LedgerPage mirror={await companyMirror(params)} ledger_guid={(await params).ledger_guid} search={await searchParams} />;
}
```

## The Mirror

A `Mirror` is what differs between the two mirrors:

- `read(reader)`: the reader's answer, `null` for no such company, `'outdated'` while it can't be read.
- `company_href`: `/companies/<guid>` or `/orgs/<o_id>`.
- `crumbs`: the breadcrumbs down to the company.
- `waiting`: the waiting state in the mirror's words; the local mirror's `WaitingForSync` when not given.
- `scroll_area`: the shell scrolls an inner area, not the document.

A list or report takes the URL's `search`. A detail page takes its object's GUID, as in the URL.
`OverviewPage` takes the company's `readCompanyMirror` answer, and slots for each mirror's own
parts (`notice`, `health`, `history`).

## Rule

What differs between the two mirrors goes through the `Mirror` or a slot (as `OverviewPage`
takes `notice`, `health` and `history`). Do not copy a view into an app to change it.
