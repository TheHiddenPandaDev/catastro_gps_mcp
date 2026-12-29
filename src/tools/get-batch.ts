import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import type { Batch, BatchFileFormat, BatchResult } from "../types/index.js";
import { compact, fromPlan, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

const DEFAULT_ROWS = 10;
const MAX_ROWS = 50;
const MAX_FILE_LENGTH = 40_000;
const RUNNING = ["pending", "processing"];

function describeRow(row: BatchResult): Record<string, unknown> {
  return compact({
    index: row.index,
    reference: row.reference,
    address: row.address,
    matched_address: row.matchedAddress,
    status: row.status,
    country: row.country,
    units: row.units,
    layers: row.layers,
    layer_errors: row.layerErrors,
    error: row.error,
    similar_addresses: row.similarAddresses,
  });
}

function describeUnits(batch: Batch, running: boolean): Record<string, unknown> {
  if (running) return { units_reserved: batch.unitsCharged };
  return { units_charged: batch.unitsCharged, units_returned: batch.unitsReturned };
}

function describeBatch(batch: Batch): Record<string, unknown> {
  const running = RUNNING.includes(batch.status);
  return compact({
    batch_id: batch.id,
    status: batch.status,
    layers: batch.layers,
    rows: batch.referenceCount,
    rows_processed: batch.processed,
    rows_ok: batch.succeeded,
    rows_failed: batch.failed,
    ...describeUnits(batch, running),
    created_at: batch.createdAt,
    completed_at: batch.completedAt,
    summary: batch.summary,
    results: batch.results.map(describeRow),
    next_cursor: batch.nextCursor,
    next_step: running ? "Still running: wait some seconds and call get_batch again." : undefined,
  });
}

function describeFile(id: string, format: BatchFileFormat, file: string): Record<string, unknown> {
  if (file.length <= MAX_FILE_LENGTH) return { batch_id: id, format, file };
  const address = `/v1/batch/${id}?format=${format}`;
  const download = `The whole file has ${file.length} characters: download it from the API with GET ${address}`;
  if (format === "geojson") return { batch_id: id, format, file_left_out: download };
  const lastRow = file.lastIndexOf("\n", MAX_FILE_LENGTH);
  return { batch_id: id, format, file: file.slice(0, lastRow + 1), file_cut: `Only the first rows. ${download}` };
}

export function registerGetBatch(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_batch",
    {
      ...readOnlyTool("Get a Batch"),
      description:
        "Progress and results of a batch of start_batch: how many rows are done, what it cost, how many parcels " +
        "have each level (summary) and the data of each row, in the order you sent them. A row is ok, not_found or " +
        "error; an address without a parcel brings similar_addresses. format=csv gives one line per row with the " +
        "main figures, the best choice to compare many parcels; format=geojson gives the file of the eudr layer. " +
        `Reading is free, for 30 days. ${fromPlan("Startup")}`,
      inputSchema: z.object({
        batch_id: z.string().uuid().describe("The batch_id that start_batch gave"),
        format: z
          .enum(["json", "csv", "geojson"])
          .optional()
          .describe("Default json. Ask for a file once the batch has ended"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_ROWS)
          .optional()
          .describe(`Rows per page with json (1-${MAX_ROWS}, default ${DEFAULT_ROWS})`),
        cursor: z.string().min(1).optional().describe("next_cursor of the previous page, with json"),
      }).strict(),
    },
    async ({ batch_id, format, limit, cursor }) => {
      try {
        if (format === "csv" || format === "geojson") {
          const { content, quota } = await client.getBatchFile(batch_id, format);
          return jsonResult(describeFile(batch_id, format, content), quota);
        }
        const { data, quota } = await client.getBatch(batch_id, { limit: limit ?? DEFAULT_ROWS, cursor });
        return jsonResult(describeBatch(data), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
