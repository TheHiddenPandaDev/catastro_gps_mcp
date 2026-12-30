import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { CROP_LANGUAGES, FIELD_COUNTRIES, type CropField } from "../types/index.js";
import { boxInput, cornersOf, latitudeInput, longitudeInput, onlyOne } from "./place.js";
import {
  compact,
  credits,
  errorResult,
  firstOf,
  handleToolError,
  jsonResult,
  notListed,
  readOnlyTool,
  triableFrom,
} from "./shared.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const MAX_CROPS = 15;
const MIN_RADIUS_M = 100;
const MAX_RADIUS_M = 50000;

function describeField(field: CropField): Record<string, unknown> {
  return compact({
    crop: field.crop.name,
    official_crop: field.crop.officialName,
    year: field.year,
    area_ha: field.areaHa,
    latitude: field.latitude,
    longitude: field.longitude,
    distance_m: field.distance,
    irrigated: field.irrigated,
    organic: field.organic,
    sigpac: field.sigpac,
    geometry: field.geometry,
  });
}

export function registerSearchFields(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "search_fields",
    {
      ...readOnlyTool("Search Fields by Crop"),
      description:
        "Fields where farmers declared a crop, around a point or inside a rectangle: for example, vineyards of more " +
        "than 2 hectares within 20 km. crops and total add up every field that matches; fields lists the first " +
        "ones and fields_left_out says how many are missing. A field is not a cadastral parcel, and land without " +
        "an aid application is missing. Countries: AT, BE, BG, CZ (land use, not crop), DE (North " +
        "Rhine-Westphalia, Lower Saxony, Bremen, Hamburg, Brandenburg, Berlin), DK, ES (with NA and PV), FI, FR, " +
        `IE, LV, NL, PL, PT, SE, SI and SK. ${triableFrom("Growth")} Costs 1 unit per field listed, 1 with limit=0, ` +
        "0 when nothing matches.",
      inputSchema: z.object({
        country: z.enum(FIELD_COUNTRIES).describe("Country code of the place"),
        latitude: latitudeInput().optional().describe("Latitude of the centre, WGS84"),
        longitude: longitudeInput().optional().describe("Longitude of the centre, WGS84"),
        radius_m: z
          .number()
          .min(MIN_RADIUS_M)
          .max(MAX_RADIUS_M)
          .optional()
          .describe("Metres around the point, 100 to 50000 (default 5000)"),
        box: boxInput("Up to 100 km on each side."),
        crops: z
          .array(z.string().min(1))
          .min(1)
          .optional()
          .describe("Crops or classes in English: vineyard, wheat, maize, cereals… The error of a wrong one is free " +
            "and lists the valid ones"),
        min_area_ha: z.number().min(0).optional().describe("Smallest field, in hectares"),
        max_area_ha: z.number().min(0).optional().describe("Largest field, in hectares"),
        irrigated: z.boolean().optional().describe("Only irrigated fields, or only the rest. Spain only"),
        organic: z.boolean().optional().describe("Only organic fields, or only the rest. BG, CZ, DE, FI, FR and IE"),
        sort: z
          .enum(["distance", "area"])
          .optional()
          .describe("Nearest first (default around a point) or largest first (default in a rectangle)"),
        limit: z
          .number()
          .int()
          .min(0)
          .max(MAX_LIMIT)
          .optional()
          .describe(`Fields to list, 0 to ${MAX_LIMIT} (default ${DEFAULT_LIMIT}). 0 gives only the totals`),
        cursor: z
          .string()
          .min(1)
          .optional()
          .describe("next_cursor of the previous answer, with the same filters, to list the next fields"),
        include_geometry: z.boolean().optional().describe("Add the outline of each field as GeoJSON. Default false"),
        lang: z.enum(CROP_LANGUAGES).optional().describe("Language of crop names (default English)"),
      }).strict(),
    },
    async (input) => {
      const { country, latitude, longitude, box, cursor } = input;
      const place = onlyOne(
        latitude !== undefined && longitude !== undefined
          ? { lat: latitude, lng: longitude, radius: input.radius_m }
          : undefined,
        box && { bbox: cornersOf(box) },
      );
      if (!place) {
        return errorResult(
          "MCP_007",
          "Say where to search, in one way: 'latitude' and 'longitude' (with 'radius_m' if you want), or 'box'.",
        );
      }
      try {
        const { data: d, quota } = await client.searchFields({
          country,
          ...place,
          crop: input.crops,
          minAreaHa: input.min_area_ha,
          maxAreaHa: input.max_area_ha,
          irrigated: input.irrigated,
          organic: input.organic,
          sort: input.sort,
          limit: input.limit ?? DEFAULT_LIMIT,
          cursor,
          geometry: input.include_geometry ? "polygon" : undefined,
          lang: input.lang,
        });
        const crops = firstOf(d.crops, MAX_CROPS);
        const fields = d.fields ?? [];
        return jsonResult(compact({
          country: d.country,
          radius_m: d.radius,
          total: { fields: d.matches, area_ha: d.totalAreaHa },
          crops: crops.shown.map(({ name, fields: count, areaHa }) => ({ crop: name, fields: count, area_ha: areaHa })),
          crops_left_out: crops.leftOut,
          land_use_only: d.landUseOnly,
          fields: fields.map(describeField),
          fields_left_out: cursor ? undefined : notListed(d.matches, fields.length),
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
