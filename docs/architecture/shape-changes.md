# Change the Mirror's Shape

The shape of the mirror's tables is `src/shape/definitions.yaml` and the code in `src/shape/`.

After you change either:

1. Run `npm run gen`. It writes the generated tables and `sql/postgres.sql`.
2. Raise `MIRROR_SCHEMA_VERSION` in `src/shape/schema.js`. A company file with another version
   reads as `'outdated'`, and the cloud needs the steps in [the Postgres tables](postgres-tables.md).
