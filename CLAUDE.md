# CLAUDE.md

Guidance for Claude Code when working with this package.

## Overview

`@fob/lib-tally-mirror` is the Tally mirror's shared code: shape, readers, API handlers and components. See README.md for the exports and how the two `MirrorDb` bindings work.

### Related Repositories

- **`apps/tally-sync`**: the local mirror (SQLite). Keeps the pull from Tally, the tie-out, `agent.db` and its own frame (company switcher, `/companies/[guid]/…` page files that mount `views/`, routes).
- **`apps/tally.finopsbricks.com`**: the cloud mirror (Postgres). Keeps the load of uploaded company files, auth, org shell and its routes; its `/orgs/[o_id]/…` page files mount `views/` too.
- **`~/ec2code/alex/lib-ui`**: the components' design system.

## Rules

- A reader's SQL is plain and portable: `?` placeholders, unqualified table names, no SQLite-only functions, no dates before year 1. Order by `db.pull_order` where Tally's order matters; Postgres has no order but what a query asks for.
- Every reader test runs on both databases (`tests/helpers/mirrors.js`); the Postgres load inserts rows in reverse to catch reliance on insertion order.
- After changing `src/shape/definitions.yaml` or `src/shape/`, run `npm run gen`; a shape change raises `MIRROR_SCHEMA_VERSION`.
- ES modules, JSDoc, `// @ts-check`, as in tally-sync. Components are `.jsx`.
- A page's body lives in `src/views/`, not in the apps: an app's page file only builds a `Mirror` (`views/mirror.js`) and renders the view. What differs between the mirrors goes through the `Mirror` or a slot, never a copy.
