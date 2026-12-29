import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { REFERENCE_COUNTRIES, type ScoreData } from "../types/index.js";
import { handleToolError, jsonResult, readOnlyTool } from "./shared.js";

type FactorLevel = "high" | "medium" | "low" | "not_available";

const FACTOR_NAMES = ["solar", "agriculture", "market", "accessibility", "risk"] as const;

const HIGH_FROM = 7;
const MEDIUM_FROM = 4;

const AMOUNT_OF_RISK: Record<FactorLevel, FactorLevel> = {
  high: "low",
  medium: "medium",
  low: "high",
  not_available: "not_available",
};

export function factorLevel(value: number | undefined): FactorLevel {
  if (value === undefined) return "not_available";
  if (value >= HIGH_FROM) return "high";
  if (value >= MEDIUM_FROM) return "medium";
  return "low";
}

export function qualitativeFactors({ components, availableComponents }: ScoreData): Record<string, FactorLevel> {
  const factors: Record<string, FactorLevel> = {};
  for (const name of FACTOR_NAMES) {
    factors[name] = factorLevel(availableComponents?.[name] ? components?.[name] : undefined);
  }
  return { ...factors, risk: AMOUNT_OF_RISK[factors.risk] };
}

export function registerGetScore(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_investment_score",
    {
      ...readOnlyTool("Get Investment Score"),
      description:
        "Investment score (0-100) for a parcel with a rating (excellent, good, moderate, low, " +
        "very_low or no_data) and qualitative factor levels (high/medium/low/not_available), never the formula. " +
        "It looks at natural hazards (risk: floods and wildfires, plus drought and frost on farmland), farming " +
        "(vigour of the crop by satellite, only on farmland), nearby services (accessibility: schools, health care, " +
        "transport, shops), solar power and recent sales (market, France). Only what has official data counts; with " +
        "too little of it the rating is no_data and nothing is charged. risk=low is good: few known hazards. " +
        "capped_by_flood_risk=true means that a flood zone holds the score down. Works in every country that " +
        "get_parcel serves by reference. Costs 1 unit.",
      inputSchema: {
        reference: z.string().min(1).describe("Official cadastral reference"),
        country: z
          .enum(REFERENCE_COUNTRIES)
          .optional()
          .describe("Optional country code. Omit to auto-detect."),
      },
    },
    async ({ reference, country }) => {
      try {
        const { data, quota } = await client.getInvestmentScore(reference, country);
        const s = data;
        return jsonResult({
          reference,
          country: country ?? null,
          score: s.score,
          rating: s.rating,
          recommendation: s.recommendation ?? null,
          factors: qualitativeFactors(s),
          capped_by_flood_risk: s.cappedByFloodRisk ?? false,
          risk_factors: s.riskFactors ?? [],
          opportunity_factors: s.opportunityFactors ?? [],
          note: "Score based on the data available for this parcel. Factor levels are qualitative; a low risk is good.",
        }, quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
