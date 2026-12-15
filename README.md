# lib-tally-mirror

`@fob/lib-tally-mirror` is the Tally mirror's shared code: the shape of its tables, the readers that answer in the [mirror spec](https://github.com/finopsbricks/tally-sync/blob/main/docs/wip/mirror-spec.md)'s data model, the API handlers over them, and the page components. Both mirrors use it, so they give the same answers:

- **the local mirror**, [tally-sync](https://github.com/finopsbricks/tally-sync): a SQLite file per company on the Tally PC
- **the cloud mirror**, tally.finopsbricks.com: the same tables in Postgres, one org per company

## Install

Private. Taken by tag, like `@alexjv89/lib-ui`:

```json
"@fob/lib-tally-mirror": "github:finopsbricks/lib-tally-mirror#v0.8.0"
```

The components need the app's `react`, `next` and `@alexjv89/lib-ui`; the cloud's binding needs `pg` ([why they are not peer dependencies](docs/architecture/no-peer-dependencies.md)).

## Example

An app's page file builds a `Mirror` and renders the view:

```jsx
export default async function Page({ params, searchParams }) {
  return <LedgerPage mirror={await companyMirror(params)} ledger_guid={(await params).ledger_guid} search={await searchParams} />;
}
```

## Develop

Needs Node.js 22.13 or later (`node:sqlite`) and a Postgres server for the tests. The tests create and drop a scratch database, `lib_tally_mirror_test`, on the local server as the current user, or on `TEST_PG_URL` (a server URL without a database).

```
npm install
npm test
```

The other commands are the `scripts` in `package.json`.

## Docs

- [Exports](docs/reference/exports.md) and [the API](docs/reference/api.md): resources, amounts, report trees
- [How it works](docs/architecture/): the views, the readers on SQLite and Postgres, the Postgres tables, shape changes
- [Run the contract suite against a running mirror](docs/guides/run-the-contract-suite.md)
- [Release a version](docs/guides/release.md) · [Changelog](CHANGELOG.md)

## Licence

Apache-2.0. `definitions.yaml` is derived from Tally Database Loader (MIT): see [NOTICE](NOTICE).
