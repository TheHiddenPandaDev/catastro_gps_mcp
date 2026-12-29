---
name: ts-mcp-server
description: Use when adding MCP tools, modifying the server setup, working with the CatastroGPS API client, handling errors and quota, or structuring tool responses in the MCP server.
metadata:
  author: Dani Roman
  version: "2026.12.29"
  triggers: MCP tool, server.ts, tool registration, catastrogps-api client, quota, tool response, get_parcel, get_solar, stdio, Streamable HTTP
---

> TypeScript MCP server for Catastro GPS. Each tool in its own file. All HTTP calls through the client. Score as
> qualitative factors and market data as totals: never the formula, never a single sale.

## Structure

```
src/
  index.ts                 → stdio entry point
  http.ts, remote.ts       → Streamable HTTP entry point (Fly `parcelgps-mcp`), each request on the caller's key
  server.ts                → server setup, tool registration, defaults (API URL, timeout)
  client/catastrogps-api.ts → the ONLY place that calls the API; reads the quota headers; CatastroGPSApiError
  tools/<tool-name>.ts     → one tool per file, `register<Tool>(server, client)`
  tools/place.ts           → inputs of place: parcel or point with country, rectangle, and their errors
  tools/period.ts          → inputs of a day or a period, and their error
  tools/shared.ts          → errors, annotations, quota, credits, cut lists
  types/index.ts           → country lists and response types
tests/                     → vitest, with `installFetchMock()` and `connectClient()` from helpers.ts
```

## Adding a tool

1. Read the operation in the API contract (`backend/internal/conversion/infrastructure/http/publicv1/openapi.json`):
   parameters, plan, units, error codes, countries of its `country` enum.
2. Types and country list in `src/types/index.ts`; one method in the client.
3. `src/tools/<tool-name>.ts`:

```typescript
export function registerGetParcelCompanies(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_parcel_companies",
    {
      ...readOnlyTool("Get Companies of a French Parcel"),
      description: `What it gives, countries, limits. ${fromPlan("Startup")} Costs 1 unit, 0 when there is none.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("French cadastral reference, 14 characters"),
      }).strict(),
    },
    async ({ reference }) => {
      try {
        const { data: d, quota } = await client.getParcelCompanies(reference);
        const companies = firstOf(d.companies, MAX_COMPANIES);
        return jsonResult(compact({
          reference: d.reference,
          companies: companies.shown,
          companies_left_out: companies.leftOut,
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
```

4. Register it in `src/server.ts` and add it to `manifest.json` (a test compares both), the README tables and
   `CLAUDE.md`.
5. Tests: happy path, cut lists, invalid inputs without a call, and a row in `tests/new-tools-errors.test.ts`.

## Rules

- `snake_case` names in inputs and outputs, with the unit in the name: `area_m2`, `height_m`, `share_pct`.
- `...readOnlyTool("Title")` in every tool, or `...sendingTool("Title")` when it sends something: a test walks all of
  them.
- `z.object({...}).strict()` in new tools: an unknown argument is refused, never ignored.
- Build every zod piece anew (`latitudeInput()`): a reused instance becomes a `$ref` that some clients cannot read.
- Validate before calling: local errors are `MCP_00N` and spend nothing.
- `handleToolError` for every failure. `KEY_PLAN_001` passes on the sentence of the API and is not retried. `429
  KEY_AUTH_004` is the quota; `KEY_RATE_002` is the limit per minute. There is no retry in this server.
- The key goes in a header, `Authorization: Bearer` or `X-API-Key`. `?api_key=` is still accepted, never suggested.
- `notice`, `attribution` and `sources` always go with the data. What is estimated never mixes with what is measured or
  official.
- Descriptions of price tools do not name the sources (a test checks it).
- One version in `src/version.ts`, `package.json`, `package-lock.json`, `server.json` (twice), `manifest.json` and
  `smithery.yaml` (a test checks it).
- Public coverage: "official cadastre of 25 European countries, partial in Sweden and Scotland". Address search: 24
  countries. No other figure.
