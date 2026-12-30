import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { ENERGY_COUNTRIES, type EnergyCertificate, type EnergyRatings } from "../types/index.js";
import { compact, credits, firstOf, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_CERTIFICATES = 10;

function describeRatings(ratings: EnergyRatings | undefined): Record<string, unknown> | undefined {
  return ratings && compact({ most_frequent: ratings.mostFrequent, best: ratings.best, worst: ratings.worst });
}

function describeCertificate(certificate: EnergyCertificate): Record<string, unknown> {
  return compact({
    registration_number: certificate.registrationNumber,
    issued_on: certificate.issuedOn,
    expires_on: certificate.expiresOn,
    status: certificate.status,
    energy_rating: certificate.energyRating,
    emissions_rating: certificate.emissionsRating,
    primary_energy_kwh_m2_year: certificate.primaryEnergy,
    emissions_kg_co2_m2_year: certificate.emissions,
    stage: certificate.stage,
    use: certificate.use,
    area_m2: certificate.area,
    construction_year: certificate.builtYear,
    reason: certificate.reason,
    unit: certificate.unit && compact({
      reference: certificate.unit.reference,
      stair: certificate.unit.stair,
      floor: certificate.unit.floor,
      door: certificate.unit.door,
    }),
    covered_units: certificate.coveredUnits,
    linked_by: certificate.linkedBy,
  });
}

export function registerGetEnergyCertificates(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_energy_certificates",
    {
      ...readOnlyTool("Get Energy Certificates"),
      description:
        "Energy certificates registered on a parcel, a building or a dwelling: letters, primary energy, emissions, " +
        `dates, use, area and the dwelling each one is for. The newest ${MAX_CERTIFICATES} are listed and ` +
        "certificates_left_out counts the rest; the summary covers all of them. Spain (12 regions, the Basque " +
        "Country and Navarre), France since July 2021, Latvia since 2013 and Italy (Piedmont). In Spain, 14 " +
        "characters give the whole parcel and 20 one dwelling. No certificate here does not mean that none exists. " +
        `${triableFrom("Startup")} Costs 1 unit, 0 when there is none.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference (in Spain, 14 or 20 characters)"),
        country: z.enum(ENERGY_COUNTRIES).optional().describe("Optional country code. Omit to auto-detect."),
      }).strict(),
    },
    async ({ reference, country }) => {
      try {
        const { data: d, quota } = await client.getEnergy(reference, country);
        const certificates = firstOf(d.certificates, MAX_CERTIFICATES);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          summary: compact({
            certificates: d.summary.certificates,
            units: d.summary.units,
            latest_issued_on: d.summary.latestIssuedOn,
            energy_rating: describeRatings(d.summary.energyRating),
            emissions_rating: describeRatings(d.summary.emissionsRating),
          }),
          certificates: certificates.shown.map(describeCertificate),
          certificates_left_out: certificates.leftOut,
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
