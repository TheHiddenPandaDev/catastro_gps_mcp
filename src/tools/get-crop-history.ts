import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  CROP_HISTORY_COUNTRIES,
  CROP_LANGUAGES,
  type CropCampaign,
  type CropHistory,
  type DeclaredCrop,
} from "../types/index.js";
import {
  compact,
  credits,
  errorResult,
  firstOf,
  handleToolError,
  jsonResult,
  readOnlyTool,
  triableFrom,
} from "./shared.js";

const FIRST_CAMPAIGN = 2015;
const MAX_CROPS_A_YEAR = 5;

function describeCrop(crop: DeclaredCrop): Record<string, unknown> {
  return compact({
    crop: crop.name,
    group: crop.group,
    code: crop.code,
    official_name: crop.officialName,
    area_ha: crop.areaHa,
    share_pct: crop.share,
  });
}

function describeCampaign(campaign: CropCampaign): Record<string, unknown> {
  const crops = firstOf(campaign.crops, MAX_CROPS_A_YEAR);
  return compact({
    year: campaign.year,
    status: campaign.status,
    declared_share_pct: campaign.declaredShare,
    main_crop: campaign.mainCrop?.name,
    crops: crops.shown.length > 0 ? crops.shown.map(describeCrop) : undefined,
    crops_left_out: crops.leftOut,
  });
}

function describeHistory({ summary, ...history }: CropHistory): Record<string, unknown> {
  return compact({
    reference: history.reference,
    country: history.country,
    territory: history.territory,
    area_m2: history.surface,
    from: history.from,
    to: history.to,
    declared_years: summary.declaredCampaigns,
    different_main_crops: summary.differentMainCrops,
    main_crops: (summary.mainCrops ?? []).map((crop) => ({
      crop: crop.name, group: crop.group, years: crop.campaigns, last_year: crop.lastYear,
    })),
    latest_main_crop: summary.latestMainCrop && {
      crop: summary.latestMainCrop.name, group: summary.latestMainCrop.group, since: summary.latestMainCrop.since,
    },
    permanent_grassland_since: summary.permanentGrasslandSince,
    years: history.campaigns.map(describeCampaign),
    ...credits(history),
  });
}

export function registerGetCropHistory(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_crop_history",
    {
      ...readOnlyTool("Get Crop History"),
      description:
        "What farmers declared on a parcel each year for EU farm aid: the main crop, every other one with its area, " +
        "how often each one came back, since when the latest one repeats and since when the land is permanent " +
        "grassland. For crop insurance, a land purchase or checking the rotation. AT, BE (only Wallonia), FR " +
        "(overseas included) and SE since 2015, FI since 2021, PT since 2023; no other country. notDeclared means " +
        "that nobody asked for aid that year, not that nothing was grown; notResponding means that the register did " +
        `not answer for that year. Not an official certificate, and it never names anyone. ${triableFrom("Growth")} ` +
        "Costs 1 unit for the whole history, 0 when nothing was declared.",
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference. In SE, a farm block (SEJB…)"),
        country: z.enum(CROP_HISTORY_COUNTRIES).optional()
          .describe("Optional country code. Omit to auto-detect from the reference."),
        from_year: z.number().int().min(FIRST_CAMPAIGN).optional().describe("First year. Omit for the earliest one"),
        to_year: z.number().int().min(FIRST_CAMPAIGN).optional().describe("Last year. Omit for the latest one"),
        lang: z.enum(CROP_LANGUAGES).default("en").describe("Language of the crop names"),
      }).strict(),
    },
    async ({ reference, country, from_year, to_year, lang }) => {
      if (from_year !== undefined && to_year !== undefined && from_year > to_year) {
        return errorResult("MCP_006", "'from_year' cannot be later than 'to_year'.");
      }
      try {
        const { data, quota } = await client.getCropHistory(reference, { country, from: from_year, to: to_year, lang });
        return jsonResult(describeHistory(data), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
