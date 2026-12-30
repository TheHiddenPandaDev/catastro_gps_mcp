import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { REFERENCE_COUNTRIES, type Building, type ParcelBuildings } from "../types/index.js";
import { compact, credits, firstOf, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_BUILDINGS = 20;
const OPEN_MAP = "community";

function openMapsOf({ sources }: ParcelBuildings): Set<string | undefined> {
  return new Set((sources ?? []).filter(({ basis }) => basis === OPEN_MAP).map(({ id }) => id));
}

function describeBuilding(building: Building, openMaps: Set<string | undefined>): Record<string, unknown> {
  const fromOpenMaps = Object.entries(building.sources).filter(([, source]) => openMaps.has(source));
  return compact({
    use: building.use,
    official_use: building.officialUse?.name,
    condition: building.condition,
    in_register: building.inRegister,
    height_m: building.height,
    floors_above_ground: building.floorsAboveGround,
    floors_below_ground: building.floorsBelowGround,
    construction_year: building.yearBuilt,
    renovation_year: building.renovationYear,
    dwellings: building.dwellings,
    footprint_m2: building.footprint,
    built_area_m2: building.builtArea,
    share_inside_parcel_pct: building.shareInside,
    estimated: building.estimates && compact({
      height_m: building.estimates.height,
      floors_above_ground: building.estimates.floorsAboveGround,
    }),
    from_open_maps: fromOpenMaps.length > 0 ? fromOpenMaps.map(([value]) => value) : undefined,
    geometry: building.geometry,
  });
}

export function registerGetBuildings(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_buildings",
    {
      ...readOnlyTool("Get Buildings on a Parcel"),
      description:
        "Buildings that stand on a parcel: use, condition, height, floors, construction year, dwellings and floor " +
        "area where the official register has them, and how much of the parcel is built on. in_register=false marks " +
        "a building that is on the maps and not in the register; estimated holds calculated values, and " +
        "from_open_maps names the values that come from maps made by their users: neither is official. The " +
        `${MAX_BUILDINGS} buildings that take up most ground are listed and buildings_left_out counts the rest; the ` +
        "summary covers all of them. Works by reference in 25 European countries and on the farm blocks of Sweden. " +
        `${triableFrom("Startup")} Costs 1 unit, 0 when there is no building.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference"),
        country: z.enum(REFERENCE_COUNTRIES).optional().describe("Optional country code. Omit to auto-detect."),
        include_geometry: z
          .boolean()
          .optional()
          .describe("Add the outline of each building as GeoJSON. Default false; leave it out unless you need to draw"),
      }).strict(),
    },
    async ({ reference, country, include_geometry }) => {
      try {
        const { data: d, quota } = await client.getBuildings(
          reference,
          country,
          include_geometry ? "polygon" : undefined,
        );
        const buildings = firstOf(d.buildings, MAX_BUILDINGS);
        const openMaps = openMapsOf(d);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          parcel_area_m2: d.parcelArea,
          summary: compact({
            buildings: d.summary.buildings,
            not_in_register: d.summary.notInRegister,
            footprint_m2: d.summary.footprint,
            covered_share_pct: d.summary.coveredShare,
            built_area_m2: d.summary.builtArea,
            dwellings: d.summary.dwellings,
            floors_above_ground: d.summary.floorsAboveGround,
            height_m: d.summary.height,
            oldest_year: d.summary.oldestYear,
            newest_year: d.summary.newestYear,
            renovation_year: d.summary.renovationYear,
          }),
          buildings: buildings.shown.map((building) => describeBuilding(building, openMaps)),
          buildings_left_out: buildings.leftOut,
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
