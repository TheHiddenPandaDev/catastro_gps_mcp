import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { AREA_COUNTRIES, type AreaShape, type ParcelInArea } from "../types/index.js";
import { boxInput, cornersOf, latitudeInput, longitudeInput, onlyOne } from "./place.js";
import {
  compact,
  credits,
  errorResult,
  handleToolError,
  jsonResult,
  notListed,
  readOnlyTool,
  triableFrom,
} from "./shared.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_RADIUS_M = 1784;
const MIN_CORNERS = 3;
const MAX_CORNERS = 100;

function describeParcel(parcel: ParcelInArea): Record<string, unknown> {
  return compact({
    reference: parcel.reference,
    country: parcel.country,
    label: parcel.label,
    latitude: parcel.latitude,
    longitude: parcel.longitude,
    measured_area_m2: parcel.measuredArea,
    area_inside_m2: parcel.areaInside,
    share_inside_pct: parcel.shareInside,
    geometry_cut: parcel.geometryCut,
    geometry: parcel.geometry,
  });
}

export function registerSearchArea(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "search_area",
    {
      ...readOnlyTool("Search Parcels Inside an Area"),
      description:
        "Every cadastral parcel inside a circle, a rectangle or a polygon of up to 10 km², with its reference, a " +
        "point inside it, its measured area and how much of it lies inside. total counts them all; parcels lists " +
        "the first ones and parcels_left_out says how many are missing. Countries: ES (with NA and PV), FR, IT, " +
        "PT, IE, AT, HR, LV and DE (North Rhine-Westphalia and Brandenburg). For the parcel at one point use " +
        "get_parcel, and for the ones around a parcel get_neighbors. " +
        `${triableFrom("Growth")} Costs 1 unit per parcel listed, 0 when there is none.`,
      inputSchema: z.object({
        country: z.enum(AREA_COUNTRIES).describe("Country code of the area"),
        latitude: latitudeInput().optional().describe("Latitude of the centre of a circle, WGS84"),
        longitude: longitudeInput().optional().describe("Longitude of the centre of a circle, WGS84"),
        radius_m: z.number().positive().max(MAX_RADIUS_M).optional().describe("Radius of the circle, up to 1784 m"),
        box: boxInput("Up to 10 km²."),
        polygon: z
          .array(z.object({ latitude: latitudeInput(), longitude: longitudeInput() }).strict())
          .min(MIN_CORNERS)
          .max(MAX_CORNERS)
          .optional()
          .describe("Corners of a polygon, 3 to 100, in order and without crossing sides, instead of a circle"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_LIMIT)
          .optional()
          .describe(`Parcels to list, 1 to ${MAX_LIMIT} (default ${DEFAULT_LIMIT}). Each one costs 1 unit`),
        cursor: z
          .string()
          .min(1)
          .optional()
          .describe("next_cursor of the previous answer, with the same area, to list the next parcels"),
        include_geometry: z.boolean().optional().describe("Add the outline of each parcel as GeoJSON. Default false"),
      }).strict(),
    },
    async ({ country, latitude, longitude, radius_m, box, polygon, limit, cursor, include_geometry }) => {
      const circle = latitude !== undefined && longitude !== undefined && radius_m !== undefined
        ? { lat: latitude, lng: longitude, radius: radius_m }
        : undefined;
      const shape = onlyOne<AreaShape>(
        circle,
        box && { bbox: cornersOf(box) },
        polygon && { polygon: polygon.flatMap((corner) => [corner.longitude, corner.latitude]) },
      );
      if (!shape) {
        return errorResult(
          "MCP_007",
          "Give one area: a circle ('latitude', 'longitude' and 'radius_m'), a 'box' or a 'polygon'.",
        );
      }
      try {
        const { data: d, quota } = await client.searchArea({
          country,
          ...shape,
          geometry: include_geometry ? "polygon" : "none",
          limit: limit ?? DEFAULT_LIMIT,
          cursor,
        });
        const parcels = d.items ?? [];
        return jsonResult(compact({
          country: d.country,
          area: { shape: d.area.shape, surface_m2: d.area.surface },
          total: d.total,
          parcels: parcels.map(describeParcel),
          parcels_left_out: cursor ? undefined : notListed(d.total, parcels.length),
          next_cursor: d.nextCursor,
          quota_cut: d.quotaCut,
          units_spent: d.unitsSpent,
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
