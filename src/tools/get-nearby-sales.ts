import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  SALE_LAND_USES,
  SALE_PROPERTY_TYPES,
  SALES_COUNTRIES,
  type Sales,
  type SalesFigures,
  type SalesStatistic,
} from "../types/index.js";
import { placeFrom, placeShape } from "./place.js";
import { compact, credits, firstOf, fromPlan, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

const MIN_RADIUS_M = 50;
const MAX_RADIUS_M = 5000;
const MAX_GROUPS = 10;
const MIN_SALES_FOR_PRICES = 5;
const FEWEST_SALES_ASKED = 1;
const DEED_DATE_PATTERN = /^\d{4}(-\d{2}-\d{2})?$/;

const areaLimit = (describe: string) => z.number().min(0).optional().describe(describe);

function pricesOf(figures: SalesFigures): Record<string, unknown> {
  if (figures.sales < MIN_SALES_FOR_PRICES) return {};
  return {
    median_price: figures.medianPrice,
    median_price_per_m2: figures.medianPricePerM2,
    lower_quartile_price_per_m2: figures.lowerQuartilePricePerM2,
    upper_quartile_price_per_m2: figures.upperQuartilePricePerM2,
  };
}

function describeStatistic(statistic: SalesStatistic): Record<string, unknown> {
  return compact({
    property_type: statistic.propertyType,
    land_use: statistic.landUse,
    area_basis: statistic.areaBasis,
    sales: statistic.sales,
    ...pricesOf(statistic),
    years: (statistic.years ?? []).map((figures) => ({
      year: figures.year,
      sales: figures.sales,
      ...pricesOf(figures),
    })),
  });
}

function describeSoldHere(soldHere: Sales["soldHere"]): Record<string, unknown> | undefined {
  if (!soldHere) return undefined;
  const dates = (soldHere.sales ?? []).map((sale) => sale.soldOn).sort();
  return compact({ sales: soldHere.matches, latest: dates.at(-1) });
}

export function registerGetNearbySales(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_nearby_sales",
    {
      ...readOnlyTool("Get Prices of Nearby Sales"),
      description:
        "What properties really sold for around a parcel or a point, from the official registers of sales: median " +
        "price and median price per m² by kind of property, with quartiles and each year apart, and how many sales " +
        "the parcel itself had. Totals only: single sales are never listed, and a group with fewer than " +
        `${MIN_SALES_FOR_PRICES} sales comes without prices. France since July 2021 (without Bas-Rhin, Haut-Rhin, ` +
        "Moselle and Mayotte), Latvia since 2016 and Poland since July 2021 (prices in PLN). Without radius_m the " +
        `circle grows from 500 m to 5 km until it holds 10 sales. ${fromPlan("Developer")} Costs 1 unit, 0 when ` +
        "nothing was sold there.",
      inputSchema: z.object({
        ...placeShape(SALES_COUNTRIES, "only a French one can go without it."),
        radius_m: z
          .number()
          .int()
          .min(MIN_RADIUS_M)
          .max(MAX_RADIUS_M)
          .optional()
          .describe("Metres around the centre, from 50 to 5000. Omit it to let the circle grow"),
        property_types: z.array(z.enum(SALE_PROPERTY_TYPES)).min(1).optional().describe("Only these kinds of property"),
        land_uses: z
          .array(z.enum(SALE_LAND_USES))
          .min(1)
          .optional()
          .describe("Only land with these uses. farmland covers every farm use"),
        market: z.enum(["new", "resale"]).optional().describe("New homes or second hand (Poland; off-plan in France)"),
        from: z
          .string()
          .regex(DEED_DATE_PATTERN)
          .optional()
          .describe("First date of the deed: YYYY-MM-DD, or a year"),
        to: z.string().regex(DEED_DATE_PATTERN).optional().describe("Last date of the deed: YYYY-MM-DD, or a year"),
        min_built_area_m2: areaLimit("Smallest built area"),
        max_built_area_m2: areaLimit("Largest built area"),
        min_land_area_m2: areaLimit("Smallest land area"),
        max_land_area_m2: areaLimit("Largest land area"),
      }).strict(),
    },
    async (input) => {
      const { place, error } = placeFrom(input);
      if (error) return error;
      try {
        const { data: d, quota } = await client.getSales(place, {
          radius: input.radius_m,
          propertyType: input.property_types,
          landUse: input.land_uses,
          market: input.market,
          from: input.from,
          to: input.to,
          minBuiltArea: input.min_built_area_m2,
          maxBuiltArea: input.max_built_area_m2,
          minLandArea: input.min_land_area_m2,
          maxLandArea: input.max_land_area_m2,
          limit: FEWEST_SALES_ASKED,
        });
        const groups = firstOf(d.statistics, MAX_GROUPS);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          radius_m: d.radius,
          currency: d.currency,
          sales_around: d.matches,
          sold_here: describeSoldHere(d.soldHere),
          statistics: groups.shown.map(describeStatistic),
          statistics_left_out: groups.leftOut,
          coverage: d.coverage,
          ...credits(d),
        }), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
