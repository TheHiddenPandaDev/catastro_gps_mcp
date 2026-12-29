import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { ADDRESS_COUNTRIES, type AddressCandidate } from "../types/index.js";
import { compact, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

function candidate(item: AddressCandidate) {
  return compact({
    reference: item.reference,
    country: item.country,
    address: item.address,
    cadastre_address: item.cadastreAddress,
    number: item.number,
    postal_code: item.postalCode,
    municipality: item.municipality,
    region: item.region,
    latitude: item.latitude,
    longitude: item.longitude,
    confidence: item.confidence,
    number_matches: item.numberMatches,
    municipality_matches: item.municipalityMatches,
    use: item.use,
    dwellings: item.dwellings,
    construction_year: item.yearBuilt,
  });
}

export function registerSearchAddress(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "search_address",
    {
      ...readOnlyTool("Search Address"),
      description:
        "Turn a postal address typed as free text into cadastral parcels, ranked by confidence (0 to 1; " +
        "0.75 or more means the house number and the municipality match). Spain (default, CartoCiudad; " +
        "Basque Country and Navarre entrances come back with country ES and their foral reference), FR, IT, " +
        "DE (not Bavaria), AT, NL, BE, PL, CZ, NO, FI, EE, LV, LT, SI, SK, BG, GR, CY, LU, IS, IE, " +
        "UK (Scotland only) and PT (not Lisbon, Porto or Coimbra). Denmark, Sweden and " +
        "Croatia have no address search. Include the street number and the municipality or postcode, e.g. " +
        "'Calle Gran Via 31, Madrid' or '8 boulevard du Port, Amiens'. In Spain the 14-character reference " +
        "is the building (finca): call get_units for its dwellings or get_parcel for the outline. " +
        "Costs 1 quota unit when it returns candidates; misses are free.",
      inputSchema: {
        address: z
          .string()
          .min(3)
          .max(200)
          .describe("Free-text address: street and number, then municipality and/or postcode"),
        country: z
          .enum(ADDRESS_COUNTRIES)
          .optional()
          .describe("Country of the address. Default ES (also returns Basque Country and Navarre)."),
        limit: z.number().int().min(1).max(MAX_LIMIT).optional()
          .describe(`Maximum candidates (1-${MAX_LIMIT}, default ${DEFAULT_LIMIT})`),
      },
    },
    async ({ address, country, limit }) => {
      try {
        const { data, quota } = await client.searchAddressCandidates(address, country, limit);
        const candidates = data.candidates ?? [];
        return jsonResult({
          query: data.query?.text ?? address,
          country: country ?? "ES",
          total: candidates.length,
          candidates: candidates.map(candidate),
          attribution: data.attribution ?? null,
        }, quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
