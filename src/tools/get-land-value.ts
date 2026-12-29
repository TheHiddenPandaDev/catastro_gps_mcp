import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { LAND_VALUE_COUNTRIES, type Farmland, type OfficialLandValue } from "../types/index.js";
import { placeFrom, placeShape } from "./place.js";
import { compact, credits, firstOf, fromPlan, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

const MAX_OFFICIAL_VALUES = 10;

function describeOfficialValue(value: OfficialLandValue): Record<string, unknown> {
  const plot = value.standardPlot;
  return compact({
    price_per_m2: value.pricePerM2,
    date: value.date,
    share_pct: value.share,
    area_m2: value.area,
    development: value.development,
    uses: value.uses ?? [],
    building_types: value.buildingTypes,
    official_use: value.officialUse,
    development_charges: value.developmentCharges,
    urban_renewal: value.urbanRenewal,
    standard_plot: plot && compact({
      area_m2: plot.area,
      depth_m: plot.depth,
      width_m: plot.width,
      storeys: plot.storeys,
      floor_area_ratio: plot.floorAreaRatio,
      site_coverage: plot.siteCoverage,
      soil_index: plot.soilIndex,
      grassland_index: plot.grasslandIndex,
    }),
    zone: value.zone,
    zone_name: value.zoneName,
    municipality: value.municipality,
    official_sheet: value.officialSheet,
  });
}

function describeFarmland(farmland: Farmland): Record<string, unknown> {
  return compact({
    region: farmland.regionName ?? farmland.regionCode,
    prices: (farmland.prices ?? []).map((price) => ({
      land_type: price.landType,
      price_per_ha: price.pricePerHa,
      price_per_m2: price.pricePerM2,
      year: price.year,
      level: price.level,
    })),
    rents: (farmland.rents ?? []).map((rent) => ({
      land_type: rent.landType,
      rent_per_ha_per_year: rent.rentPerHaPerYear,
      year: rent.year,
      level: rent.level,
    })),
  });
}

export function registerGetLandValue(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_land_value",
    {
      ...readOnlyTool("Get Official Land Value"),
      description:
        "Official price of the land of a parcel or at a point. Germany: the official land value per m² of every " +
        "price zone the parcel touches, with the share inside each one and the kind of plot it is meant for, in " +
        "nine states (Berlin, Brandenburg, Hamburg, Hesse, Lower Saxony, Mecklenburg-Western Pomerania, North " +
        "Rhine-Westphalia, Saxony-Anhalt, Thuringia). The other countries: the average price and yearly rent of " +
        "farmland in the region, which are not the price of that parcel (level says whether the average is of the " +
        "region, a group of regions or the country). Not available in CH, CY, IS, LI and the UK. For what nearby " +
        `properties sold for, use get_nearby_sales. ${fromPlan("Developer")} Costs 1 unit, 0 when there is no price.`,
      inputSchema: z.object(placeShape(LAND_VALUE_COUNTRIES, "omit it to auto-detect.")).strict(),
    },
    async (input) => {
      const { place, error } = placeFrom(input);
      if (error) return error;
      try {
        const { data: d, quota } = await client.getLandValue(place);
        const values = firstOf(d.officialValues, MAX_OFFICIAL_VALUES);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          area_m2: d.area,
          currency: d.currency,
          official_values: values.shown.map(describeOfficialValue),
          official_values_left_out: values.leftOut,
          farmland: d.farmland && describeFarmland(d.farmland),
          ...credits(d),
        }), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
