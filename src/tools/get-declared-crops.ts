import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { CROP_LANGUAGES, FIELD_COUNTRIES, type ParcelCrop, type ParcelCrops } from "../types/index.js";
import {
  compact,
  credits,
  firstOf,
  handleToolError,
  jsonResult,
  readOnlyTool,
  triableFrom,
} from "./shared.js";

const MAX_CROPS = 15;

function describeCrop(crop: ParcelCrop): Record<string, unknown> {
  return compact({
    crop: crop.name,
    group: crop.group,
    code: crop.code,
    official_name: crop.officialName,
    year: crop.year,
    area_ha: crop.areaHa,
    share_pct: crop.share,
    irrigated: crop.irrigated,
    organic: crop.organic,
    sigpac: crop.sigpac,
  });
}

function describeParcel(parcel: ParcelCrops): Record<string, unknown> {
  const crops = firstOf(parcel.crops, MAX_CROPS);
  return compact({
    reference: parcel.reference,
    country: parcel.country,
    area_m2: parcel.surface,
    status: parcel.status,
    declared_share_pct: parcel.declaredShare,
    main_crop: parcel.mainCrop?.name,
    crops: crops.shown.map(describeCrop),
    crops_left_out: crops.leftOut,
    ...credits(parcel),
  });
}

export function registerGetDeclaredCrops(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_declared_crops",
    {
      ...readOnlyTool("Get Declared Crops"),
      description:
        "What is grown on one parcel: the crops farmers declared on it for EU farm aid in the last published year, " +
        "with hectares, share of the parcel, official code and name, irrigation and SIGPAC enclosures (Spain) and " +
        "organic farming where it is published. AT, BE, BG, CZ, DE (North Rhine-Westphalia, Lower Saxony, Bremen, " +
        "Hamburg, Brandenburg, Berlin), DK, ES (with NA and PV), FI, FR, IE, LV, NL, PL, PT, SE, SI and SK. " +
        "notDeclared means that nobody asked for aid for that land, not that nothing is grown. For earlier years use " +
        "get_crop_history; for the fields around, search_fields. It never names anyone. " +
        `${triableFrom("Growth")} Costs 1 unit, 0 when nothing was declared.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference. In SE, a farm block (SEJB…)"),
        country: z.enum(FIELD_COUNTRIES).optional()
          .describe("Optional country code. Omit to auto-detect from the reference."),
        lang: z.enum(CROP_LANGUAGES).default("en").describe("Language of the crop names"),
      }).strict(),
    },
    async ({ reference, country, lang }) => {
      try {
        const { data, quota } = await client.getDeclaredCrops(reference, { country, lang });
        return jsonResult(describeParcel(data), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
