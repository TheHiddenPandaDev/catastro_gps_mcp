import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { PLANNING_COUNTRIES, type PlanningZone } from "../types/index.js";
import { placeFrom, placeShape } from "./place.js";
import { compact, credits, firstOf, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_ZONES = 10;

function describeZone(zone: PlanningZone): Record<string, unknown> {
  return compact({
    level: zone.level,
    code: zone.code,
    name: zone.name,
    land_class: zone.landClass,
    use: zone.use,
    official_class: zone.officialClass?.name ?? zone.officialClass?.code,
    share_pct: zone.share,
    area_m2: zone.area,
    limits: zone.limits && compact({
      max_floors: zone.limits.maxFloors,
      max_height_m: zone.limits.maxHeight,
      max_floor_area_ratio: zone.limits.maxFloorAreaRatio,
      max_site_coverage: zone.limits.maxSiteCoverage,
      max_floor_area_m2: zone.limits.maxFloorArea,
      min_plot_area_m2: zone.limits.minPlotArea,
    }),
    plan: zone.plan && compact({
      name: zone.plan.name,
      type: zone.plan.type,
      approved_on: zone.plan.approvedOn,
      in_force_since: zone.plan.inForceSince,
      expires_on: zone.plan.expiresOn,
    }),
    document_url: zone.documentUrl,
  });
}

export function registerGetPlanning(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_planning",
    {
      ...readOnlyTool("Get Planning Zones"),
      description:
        "What may be built on a parcel or at a point: every planning zone it touches, the share of the parcel " +
        "inside each one, the class of the land (urban, to be developed, rural), the main use, the plan and the " +
        "official document with the rules. Building limits (floors, height, floor area ratio, coverage) come only " +
        "where they are published as data, for instance Denmark, Lithuania, Cyprus, Hamburg and Madrid. Zones of " +
        "different levels overlap, so shares can add up to more than 100. Only the municipality can certify it. " +
        "Countries: ES, PV, NA, FR, BE, NL, LU, IE, DK, EE, LT, AT, CY; and in part DE (ten states), IT (Lombardy, " +
        "Veneto, Bolzano, Turin), CZ (Prague), FI (Helsinki, Tampere) and LV (Riga). " +
        `${triableFrom("Startup")} Costs 1 unit, 0 when there is no zone.`,
      inputSchema: z.object(placeShape(PLANNING_COUNTRIES, "omit it to auto-detect.")).strict(),
    },
    async (input) => {
      const { place, error } = placeFrom(input);
      if (error) return error;
      try {
        const { data: d, quota } = await client.getPlanning(place);
        const zones = firstOf(d.zones, MAX_ZONES);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          area_m2: d.area,
          land_classes: (d.landClasses ?? []).map((entry) => ({ land_class: entry.landClass, share_pct: entry.share })),
          zones: zones.shown.map(describeZone),
          zones_left_out: zones.leftOut,
          ...credits(d),
        }), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
