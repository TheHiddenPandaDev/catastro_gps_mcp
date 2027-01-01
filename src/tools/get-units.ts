import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { UNITS_COUNTRIES, type Construction, type Unit, type UnitPart } from "../types/index.js";
import { compact, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

function part(item: UnitPart) {
  return compact({ use: item.use, floor: item.floor, door: item.door, area_m2: item.area });
}

function unit(item: Unit) {
  return compact({
    reference: item.reference,
    stair: item.staircase,
    floor: item.floor,
    door: item.door,
    use: item.use,
    area_m2: item.area,
    private_area_m2: item.privateArea,
    common_area_m2: item.commonArea,
    parts: item.parts?.map(part),
    participation_pct: item.ownershipShare,
    year: item.yearBuilt,
    description: item.description,
  });
}

function construction(item: Construction) {
  return compact({
    stair: item.staircase,
    floor: item.floor,
    door: item.door,
    use: item.use,
    area_m2: item.area,
    description: item.description,
  });
}

export function registerGetUnits(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_units",
    {
      ...readOnlyTool("Get Units of a Building (Spain)"),
      description:
        "Every unit (dwelling, shop, garage, storage) of a Spanish building (finca), up to 200 per page, " +
        "with stair, floor, door, use, area, participation coefficient and year. In ES the area is also split " +
        "into private_area_m2 and common_area_m2, with parts by use (dwelling, garage, storage). " +
        "Spain only: ES (14-character " +
        "finca reference, e.g. from search_address), PV (Basque Country) and NA (Navarre) with the foral " +
        "reference of any unit or the finca key; the foral data carry no participation coefficient. When " +
        "truncated is true, call again with cursor = next_cursor. Costs one quota unit per unit served " +
        "(minimum 1 per page), so a 120-dwelling building costs 120 units; repeat pages within the plan's " +
        "per-finca cap (Startup/Growth contracts) are free.",
      inputSchema: {
        reference: z.string().min(6).max(25)
          .describe("ES: 14-character finca reference. PV/NA: foral unit reference or finca key"),
        country: z.enum(UNITS_COUNTRIES).optional()
          .describe("ES (default), PV or NA. Optional for foral references detected by their shape"),
        cursor: z.string().regex(/^[0-9A-Z]{6,24}$/).optional()
          .describe("next_cursor of the previous page"),
      },
    },
    async ({ reference, country, cursor }) => {
      try {
        const { data, quota } = await client.getUnits(reference, country, cursor);
        const units = data.units ?? [];
        return jsonResult(compact({
          reference: data.reference,
          address: data.address,
          postal_code: data.postalCode,
          municipality: data.municipality,
          region: data.region,
          general_use: data.mainUse,
          construction_year: data.yearBuilt,
          total_units_in_finca: data.propertyUnitCount ?? units.length,
          units_in_page: units.length,
          units: units.map(unit),
          constructions: (data.constructions ?? []).map(construction),
          truncated: data.truncated ?? false,
          next_cursor: data.truncated ? data.nextCursor : undefined,
          data_source: data.dataSource,
          data_date: data.dataDate,
          attribution: data.attribution,
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
