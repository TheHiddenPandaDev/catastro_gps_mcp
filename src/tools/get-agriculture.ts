import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { AGRICULTURE_COUNTRIES } from "../types/index.js";
import { handleToolError, jsonResult, readOnlyTool } from "./shared.js";

export function registerGetAgriculture(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_agriculture",
    {
      ...readOnlyTool("Get Agricultural Data"),
      description:
        "Agricultural context for a rural parcel: land use and main crop from the agricultural " +
        "parcel registry (SIGPAC in Spain, with slope, altitude and irrigation), vegetation index " +
        "(NDVI), nitrate vulnerable zone and, with a paid plan, a reference crop price. Countries: ES, PV, NA, PT, " +
        "FR, IT, DE, AT, NL, CZ and PL; richest in Spain. Values from official registries (land use, crop) stay in " +
        "the source language. Costs 1 unit, 0 when there is nothing.",
      inputSchema: {
        reference: z.string().min(1).describe("Official cadastral reference of a rural parcel"),
        country: z
          .enum(AGRICULTURE_COUNTRIES)
          .optional()
          .describe("Optional country code: ES, PV, NA, PT, FR, IT, DE, AT, NL, CZ or PL. Omit to auto-detect."),
      },
    },
    async ({ reference, country }) => {
      try {
        const { data, quota } = await client.getAgriculture(reference, country);
        return jsonResult({ reference, country: country ?? null, agriculture: data }, quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
