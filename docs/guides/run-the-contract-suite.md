# Run the Contract Suite Against a Running Mirror

`tests/contract/mirrorApi.contract.test.js` checks the API's answers for the demo company
(`tests/fixtures/demoCompany.js`). By default it calls the handlers in process, on SQLite and
Postgres. Point it at a running mirror that holds the demo company, and it checks that mirror over HTTP.

| Variable | What |
|----------|------|
| `MIRROR_API_URL` | the company's API base: `http://127.0.0.1:7780/api/v1/companies/demo-traders-guid` for the local mirror, `https://<host>/api/v1` for the cloud. Unset: the handlers in process |
| `MIRROR_API_KEY`, `MIRROR_API_SECRET` | the cloud's `api-key` and `api-secret` headers. Unset: none are sent |

```
MIRROR_API_URL=http://127.0.0.1:7780/api/v1/companies/demo-traders-guid npm test -- tests/contract
MIRROR_API_URL=https://<host>/api/v1 MIRROR_API_KEY=… MIRROR_API_SECRET=… npm test -- tests/contract
```

## Related Notes

- [The API](../reference/api.md)
