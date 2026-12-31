import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { BATCH_COUNTRIES, BATCH_LAYERS, type BatchRow } from "../types/index.js";
import { periodFrom, periodShape } from "./period.js";
import {
  compact,
  errorResult,
  fromPlan,
  handleToolError,
  jsonResult,
  sendingTool,
  type ToolError,
} from "./shared.js";

const MAX_ROWS = 100;
const MAX_REFERENCE_LENGTH = 64;
const MAX_ADDRESS_LENGTH = 200;
const WEATHER = "weather";

function rowError(rows: BatchRow[], country: string | undefined): ToolError | undefined {
  const empty = rows.findIndex((row) => !row.reference && !row.address);
  if (empty >= 0) return errorResult("MCP_001", `rows[${empty}] needs a 'reference' or an 'address'.`);
  const withoutCountry = rows.findIndex((row) => !row.reference && !row.country && !country);
  if (withoutCountry < 0) return undefined;
  return errorResult("MCP_005", `rows[${withoutCountry}] is an address: pass its 'country', there or for all rows.`);
}

export function registerStartBatch(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "start_batch",
    {
      ...sendingTool("Start a Batch"),
      description:
        `Look up a list of up to ${MAX_ROWS} parcels at once, by reference or by postal address, with the layers of ` +
        "data you choose. It answers at once with a batch_id: read the results with get_batch. An address needs its " +
        "country and its exact house number: when no parcel has it, the row brings the closest addresses. " +
        "Sweden and Croatia have no address search: send references there. Each row spends units on its layers and " +
        "on finding its address; rows not found and layers without data are given back when the batch ends. Calling " +
        "it twice makes, and charges, two batches. For longer lists, up to 1,000 rows, use the API or an SDK. " +
        fromPlan("Startup"),
      inputSchema: z.object({
        rows: z
          .array(z.object({
            reference: z
              .string()
              .min(1)
              .max(MAX_REFERENCE_LENGTH)
              .optional()
              .describe("Official cadastral reference. Pass it, or an address"),
            address: z
              .string()
              .min(1)
              .max(MAX_ADDRESS_LENGTH)
              .optional()
              .describe("Street and number, then municipality and/or postcode"),
            country: z.enum(BATCH_COUNTRIES).optional().describe("Country of this row, when it is not the batch's"),
          }).strict())
          .min(1)
          .max(MAX_ROWS)
          .describe("The parcels, in the order you want them back"),
        layers: z
          .array(z.enum(BATCH_LAYERS))
          .min(1)
          .optional()
          .describe(
            "What to read of each parcel. Default parcel (position, area, use, address). grid, crop-history, " +
              "declared-crops, building-permits, eudr and companies need the Growth plan",
          ),
        country: z
          .enum(BATCH_COUNTRIES)
          .optional()
          .describe("Country of every row without its own. Use ES for addresses in the Basque Country and Navarre"),
        ...periodShape("Only for the weather layer. "),
      }).strict(),
    },
    async ({ rows, layers, country, ...days }) => {
      const wrongRow = rowError(rows, country);
      if (wrongRow) return wrongRow;
      const asksForDays = layers?.includes(WEATHER) || Object.values(days).some(Boolean);
      const { period, error } = asksForDays ? periodFrom(days) : {};
      if (error) return error;
      try {
        const { data: d, quota } = await client.startBatch({ references: rows, layers, country, ...period });
        return jsonResult(compact({
          batch_id: d.id,
          status: d.status,
          layers: d.layers,
          rows: d.referenceCount,
          units_reserved: d.unitsCharged,
          next_step: "Call get_batch with this batch_id. It is free, and a short batch takes some seconds.",
        }), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
