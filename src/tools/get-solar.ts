import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { REFERENCE_COUNTRIES } from "../types/index.js";
import { handleToolError, jsonResult, readOnlyTool } from "./shared.js";

export function registerGetSolar(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_solar_potential",
    {
      ...readOnlyTool("Get Solar Potential"),
      description:
        "Photovoltaic potential of a parcel: yearly production, savings, payback, CO2 avoided, optimal tilt and " +
        "orientation. installable_kwp is the installation the figures are for, and potential_kwp the largest one " +
        "that fits; mounting says roof or ground. An indicative estimate, not an offer. Works in every country that " +
        "get_parcel serves by reference. Costs 1 unit, 0 when available is false.",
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
        const { data: d, quota } = await client.getSolarPotential(reference, country);
        return jsonResult({
          available: d.available,
          status: d.status,
          installable_kwp: d.installableKw,
          potential_kwp: d.potentialKw ?? null,
          mounting: d.mounting ?? null,
          production_kwh_year: d.annualProductionKwh,
          savings_eur_year: d.annualSavingsEur,
          payback_years: d.paybackYears,
          installation_cost_eur: d.installationCostEur ?? null,
          co2_avoided_kg_year: d.co2AvoidedKg,
          mean_irradiation: d.irradiationKwhM2,
          solar_grade: d.solarGrade,
          optimal_orientation: d.optimalOrientation ?? null,
          optimal_tilt_deg: d.tiltAngleDeg ?? null,
          note: d.economics?.note ?? null,
          source: d.source ?? "PVGIS",
        }, quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
