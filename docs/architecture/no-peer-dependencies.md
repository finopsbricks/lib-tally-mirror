# The UI Dependencies Are Not Peer Dependencies

The components need the app's `react`, `next` and `@alexjv89/lib-ui`. The cloud's Postgres
binding needs `pg`, an optional peer.

`react`, `next` and `@alexjv89/lib-ui` are not peer dependencies, on purpose. tally-sync bundles
this package into its npm tarball. npm takes whatever a bundled package depends on, peers too,
as part of the bundle, so it would install them empty.

An app that uses the components lists `@fob/lib-tally-mirror` and `@alexjv89/lib-ui` in
`transpilePackages`, and adds an `@source` for each package's `src` to its CSS.
