import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CatastroGPSClient } from "./client/catastrogps-api.js";
import { registerGetParcel } from "./tools/get-parcel.js";
import { registerSearchAddress } from "./tools/search-address.js";
import { registerGetBoundaries } from "./tools/get-boundaries.js";
import { registerGetSolar } from "./tools/get-solar.js";
import { registerGetTerrain } from "./tools/get-terrain.js";
import { registerGetGroundMotion } from "./tools/get-ground-motion.js";
import { registerGetAgriculture } from "./tools/get-agriculture.js";
import { registerGetMarket } from "./tools/get-market.js";
import { registerGetScore } from "./tools/get-score.js";
import { registerGetValueHistory } from "./tools/get-value-history.js";
import { registerCompareParcels } from "./tools/compare-parcels.js";
import { registerGetUnits } from "./tools/get-units.js";
import { registerResolveReference } from "./tools/resolve-reference.js";
import { registerGetParcelSubparcels } from "./tools/get-parcel-subparcels.js";
import { registerGetParcelSIGPAC } from "./tools/get-parcel-sigpac.js";
import { registerGetCropCatalog } from "./tools/get-crop-catalog.js";
import { registerGetNeighbors } from "./tools/get-neighbors.js";
import { registerListProvinces } from "./tools/list-provinces.js";
import { registerListMunicipalities } from "./tools/list-municipalities.js";
import { registerListStreets } from "./tools/list-streets.js";
import { registerGetBuildings } from "./tools/get-buildings.js";
import { registerGetPlanning } from "./tools/get-planning.js";
import { registerGetEnergyCertificates } from "./tools/get-energy-certificates.js";
import { registerGetPastWeather } from "./tools/get-past-weather.js";
import { registerGetBuildingPermits } from "./tools/get-building-permits.js";
import { registerGetCropHistory } from "./tools/get-crop-history.js";
import { registerGetDeclaredCrops } from "./tools/get-declared-crops.js";
import { registerGetElectricityGrid } from "./tools/get-electricity-grid.js";
import { registerGetEudrPlot } from "./tools/get-eudr-plot.js";
import { registerGetLandValue } from "./tools/get-land-value.js";
import { registerGetNearbySales } from "./tools/get-nearby-sales.js";
import { registerSearchParcels } from "./tools/search-parcels.js";
import { registerSearchFields } from "./tools/search-fields.js";
import { registerSearchArea } from "./tools/search-area.js";
import { registerGetParcelCompanies } from "./tools/get-parcel-companies.js";
import { registerGetRisksAtAddress } from "./tools/get-risks-at-address.js";
import { registerStartBatch } from "./tools/start-batch.js";
import { registerGetBatch } from "./tools/get-batch.js";
import { SERVER_VERSION } from "./version.js";
import type { ServerConfig } from "./types/index.js";

export const DEFAULT_API_URL = "https://api.parcelgps.com";
export const DEFAULT_TIMEOUT_MS = 30000;

export function createServer(config: ServerConfig): McpServer {
  const server = new McpServer({
    name: "catastrogps",
    version: SERVER_VERSION,
  });

  const client = new CatastroGPSClient(config);

  registerGetParcel(server, client);
  registerSearchAddress(server, client);
  registerGetBoundaries(server, client);
  registerGetSolar(server, client);
  registerGetTerrain(server, client);
  registerGetGroundMotion(server, client);
  registerGetAgriculture(server, client);
  registerGetMarket(server, client);
  registerGetScore(server, client);
  registerGetValueHistory(server, client);
  registerCompareParcels(server, client);
  registerGetUnits(server, client);
  registerResolveReference(server, client);
  registerGetParcelSubparcels(server, client);
  registerGetParcelSIGPAC(server, client);
  registerGetCropCatalog(server, client);
  registerGetNeighbors(server, client);
  registerListProvinces(server, client);
  registerListMunicipalities(server, client);
  registerListStreets(server, client);
  registerGetBuildings(server, client);
  registerGetPlanning(server, client);
  registerGetEnergyCertificates(server, client);
  registerGetPastWeather(server, client);
  registerGetCropHistory(server, client);
  registerGetDeclaredCrops(server, client);
  registerGetBuildingPermits(server, client);
  registerGetElectricityGrid(server, client);
  registerGetEudrPlot(server, client);
  registerGetLandValue(server, client);
  registerGetNearbySales(server, client);
  registerSearchParcels(server, client);
  registerSearchFields(server, client);
  registerSearchArea(server, client);
  registerGetParcelCompanies(server, client);
  registerGetRisksAtAddress(server, client);
  registerStartBatch(server, client);
  registerGetBatch(server, client);

  return server;
}

export type EndpointConfig = Omit<ServerConfig, "apiKey">;

export function loadEndpointConfig(): EndpointConfig {
  const timeout = parseInt(process.env.CATASTROGPS_TIMEOUT || "", 10);
  return {
    apiUrl: process.env.CATASTROGPS_API_URL || DEFAULT_API_URL,
    timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
  };
}

export function loadConfig(): ServerConfig {
  const apiKey = process.env.CATASTROGPS_API_KEY;
  if (!apiKey) {
    console.error(
      "[catastro-gps-mcp] ERROR: CATASTROGPS_API_KEY environment variable is required.\n" +
        "Get a free key (25 calls/month, failed lookups are free) at https://www.parcelgps.com/developers",
    );
    process.exit(1);
  }
  return { apiKey, ...loadEndpointConfig() };
}

export function sessionConfig(endpoint: EndpointConfig, apiKeyHeader: string | string[] | undefined): ServerConfig | null {
  const apiKey = (Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader)?.trim();
  if (!apiKey) return null;
  return { apiKey, ...endpoint };
}
