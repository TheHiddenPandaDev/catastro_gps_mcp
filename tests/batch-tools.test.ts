import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { BATCH_TABLE, FINISHED_BATCH, PENDING_BATCH } from "./fixtures.js";
import { connectClient, installFetchMock, jsonResponse, lastRequest, toolJson, toolText } from "./helpers.js";

const BATCH_ID = PENDING_BATCH.id;
const BATCH_PATH = `/v1/batch/${BATCH_ID}`;
const MAX_FILE_LENGTH = 40_000;

describe("batch tools", () => {
  let fetchMock: ReturnType<typeof installFetchMock>;
  let client: Client;

  beforeEach(async () => {
    fetchMock = installFetchMock();
    vi.spyOn(console, "error").mockImplementation(() => {});
    client = await connectClient();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });

  async function descriptionOf(name: string): Promise<string> {
    const { tools } = await client.listTools();
    return tools.find((tool) => tool.name === name)?.description ?? "";
  }

  describe("start_batch", () => {
    const rows = [
      { reference: "46250A01200034" },
      { address: "Calle Gloria 51, Santa Cruz de Mudela", country: "ES" },
      { address: "Damrak 1, Amsterdam", country: "NL" },
    ];

    it("sends the rows and gives the id to read them with", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: PENDING_BATCH }, 202));

      const result = await call("start_batch", { rows, layers: ["parcel", "risks"] });

      const { url, method, body, headers } = lastRequest(fetchMock);
      expect(method).toBe("POST");
      expect(url.pathname).toBe("/v1/batch");
      expect(url.search).toBe("");
      expect(headers["Content-Type"]).toBe("application/json");
      expect(body).toEqual({ references: rows, layers: ["parcel", "risks"] });
      expect(toolJson(result)).toEqual({
        batch_id: BATCH_ID,
        status: "pending",
        layers: ["parcel", "risks"],
        rows: 3,
        units_reserved: 8,
        next_step: expect.stringContaining("get_batch"),
      });
    });

    it("sends the country and the day of the whole batch", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: PENDING_BATCH }, 202));

      await call("start_batch", {
        rows: [{ address: "Damrak 1, Amsterdam" }], country: "NL", layers: ["weather"], date: "2025-07-03",
      });

      expect(lastRequest(fetchMock).body).toEqual({
        references: [{ address: "Damrak 1, Amsterdam" }], country: "NL", layers: ["weather"], date: "2025-07-03",
      });
    });

    it.each([
      ["a row without a parcel", { rows: [rows[0], { country: "ES" }] }, /^MCP_001: rows\[1\]/],
      ["an address without a country", { rows: [rows[0], { address: "Damrak 1" }] }, /^MCP_005: rows\[1\]/],
      ["the weather without a day", { rows, layers: ["weather"] }, /^MCP_006: /],
      ["half a period", { rows, from: "2025-07-01" }, /^MCP_006: /],
      ["no rows", { rows: [] }, /rows/],
      ["too many rows", { rows: Array.from({ length: 101 }, () => rows[0]) }, /rows/],
      ["a layer that does not exist", { rows, layers: ["gold"] }, /layers/],
      ["a reference that is too long", { rows: [{ reference: "1".repeat(65) }] }, /reference/],
      ["a country that is not covered", { rows: [{ reference: "R", country: "CH" }] }, /country/],
      ["an argument that does not exist in a row", { rows: [{ reference: "R", latitude: 40 }] }, /latitude/],
    ])("refuses %s before calling", async (_case, args, explanation) => {
      const result = await call("start_batch", args);

      expect(result.isError).toBe(true);
      expect(toolText(result)).toMatch(explanation);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      [400, "BAT_012", "Unknown layer.", /^BAT_012: Unknown layer\.$/],
      [401, "KEY_AUTH_002", "Invalid API key", /^KEY_AUTH_002: Unknown API key/],
      [403, "KEY_PLAN_001", "This needs the Growth plan.", /^KEY_PLAN_001: This needs the Growth plan\.\nNothing was/],
      [403, "BAT_016", "Batch jobs need an API key that belongs to an organisation.", /^BAT_016: Batch jobs need/],
      [429, "BAT_015", "This batch needs up to 2000 units.", /^BAT_015: This batch needs up to 2000 units\.$/],
      [429, "KEY_AUTH_004", "Used up.", /^KEY_AUTH_004: Monthly quota used up/],
      [503, "BAT_500", "The batch could not be queued right now.", /^BAT_500: .*failed calls are not charged/],
    ])("explains a %i %s", async (status, code, message, explanation) => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: false, code, message }, status));

      const result = await call("start_batch", { rows });

      expect(result.isError).toBe(true);
      expect(toolText(result)).toMatch(explanation);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("says its plan, its cost and that calling it twice charges twice", async () => {
      const description = await descriptionOf("start_batch");

      expect(description).toContain("From the Startup plan");
      expect(description).toContain("rows not found and layers without data are given back");
      expect(description).toContain("up to 100 parcels");
      expect(description).toContain("Calling it twice makes, and charges, two batches");
      expect(description).toContain("Denmark, Sweden and Croatia have no address search");
    });
  });

  describe("get_batch", () => {
    it("gives the progress of a running batch and asks to come back", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: PENDING_BATCH }));

      const result = await call("get_batch", { batch_id: BATCH_ID });

      const { url, method } = lastRequest(fetchMock);
      expect(method).toBe("GET");
      expect(url.pathname).toBe(BATCH_PATH);
      expect(Object.fromEntries(url.searchParams)).toEqual({ limit: "10" });
      expect(toolJson(result)).toEqual({
        batch_id: BATCH_ID,
        status: "pending",
        layers: ["parcel", "risks"],
        rows: 3,
        rows_processed: 0,
        rows_ok: 0,
        rows_failed: 0,
        units_reserved: 8,
        created_at: "2026-12-29T10:00:00Z",
        results: [],
        next_step: expect.stringContaining("call get_batch again"),
      });
    });

    it("gives each row with its data, what failed and the closest addresses", async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: FINISHED_BATCH }));

      const result = await call("get_batch", { batch_id: BATCH_ID, limit: 3, cursor: "0" });

      expect(Object.fromEntries(lastRequest(fetchMock).url.searchParams)).toEqual({ limit: "3", cursor: "0" });
      const body = toolJson(result) as Record<string, any>;
      expect(body).toMatchObject({
        status: "partial_failure",
        rows_ok: 2,
        rows_failed: 1,
        units_charged: 4,
        units_returned: 4,
        summary: { risks: { flood: { high: 1, none: 1 } } },
        next_cursor: "3",
      });
      expect(body).not.toHaveProperty("units_reserved");
      expect(body).not.toHaveProperty("next_step");
      expect(body.results[0].layers.parcel.municipality).toBe("ALZIRA");
      expect(body.results[0].layer_errors.risks).toContain("Not charged");
      expect(body.results[1]).toMatchObject({ matched_address: "CALLE GLORIA 51", reference: "9872023VH5797S" });
      expect(body.results[2]).toEqual({
        index: 2,
        address: "Calle Gloria 510, Santa Cruz de Mudela",
        status: "not_found",
        country: "ES",
        units: 0,
        error: expect.stringContaining("exact address"),
        similar_addresses: [{ reference: "9872024VH5797S", address: "CALLE GLORIA 49" }],
      });
    });

    it.each([
      ["csv", BATCH_TABLE],
      ["geojson", JSON.stringify({ type: "FeatureCollection", features: [] })],
    ])("gives the %s file as it is, with the quota", async (format, file) => {
      fetchMock.mockResolvedValueOnce(new Response(file, { headers: { "X-Quota-Remaining": "14992" } }));

      const result = await call("get_batch", { batch_id: BATCH_ID, format });

      expect(lastRequest(fetchMock).url.pathname).toBe(BATCH_PATH);
      expect(Object.fromEntries(lastRequest(fetchMock).url.searchParams)).toEqual({ format });
      expect(toolJson(result)).toEqual({ batch_id: BATCH_ID, format, file, quota: { remaining: 14992 } });
    });

    it("cuts a long table at the end of a row and says where the rest is", async () => {
      const row = "0,46250A01200034,ok,ES,ALZIRA,high,2,\n";
      fetchMock.mockResolvedValueOnce(new Response(row.repeat(2000)));

      const body = toolJson(await call("get_batch", { batch_id: BATCH_ID, format: "csv" })) as Record<string, string>;

      expect(body.file.length).toBeLessThanOrEqual(MAX_FILE_LENGTH + 1);
      expect(body.file.length % row.length).toBe(0);
      expect(body.file_cut).toContain(`GET ${BATCH_PATH}?format=csv`);
    });

    it("never gives half of a geolocation file", async () => {
      fetchMock.mockResolvedValueOnce(new Response("x".repeat(MAX_FILE_LENGTH + 1)));

      const body = toolJson(await call("get_batch", { batch_id: BATCH_ID, format: "geojson" }));

      expect(body).not.toHaveProperty("file");
      expect(body.file_left_out).toContain(`GET ${BATCH_PATH}?format=geojson`);
    });

    it.each([
      [400, "BAT_020", "The geojson file needs a batch with the eudr layer.", "geojson", /^BAT_020: The geojson file/],
      [401, "KEY_AUTH_002", "Invalid API key", "json", /^KEY_AUTH_002: Unknown API key/],
      [403, "KEY_PLAN_001", "This needs the Startup plan.", "json", /^KEY_PLAN_001: This needs the Startup plan/],
      [404, "BAT_017", "No batch with this id was found.", "csv", /^BAT_017: No batch with this id was found\.$/],
      [429, "KEY_RATE_002", "Too many.", "json", /^KEY_RATE_002: Per-minute limit/],
      [503, "BAT_501", "Temporarily unavailable.", "json", /^BAT_501: .*Temporarily unavailable/],
    ])("explains a %i %s", async (status, code, message, format, explanation) => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ success: false, code, message }, status));

      const result = await call("get_batch", { batch_id: BATCH_ID, format });

      expect(result.isError).toBe(true);
      expect(toolText(result)).toMatch(explanation);
    });

    it.each([
      ["an id that is not one", { batch_id: "latest" }],
      ["too many rows per page", { batch_id: BATCH_ID, limit: 51 }],
      ["a format that does not exist", { batch_id: BATCH_ID, format: "xlsx" }],
    ])("refuses %s before calling", async (_case, args) => {
      const result = await call("get_batch", args);

      expect(result.isError).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("says its plan and that reading is free", async () => {
      const description = await descriptionOf("get_batch");

      expect(description).toContain("From the Startup plan");
      expect(description).toContain("Reading is free");
    });
  });
});
