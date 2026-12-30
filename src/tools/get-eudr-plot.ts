import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { REFERENCE_COUNTRIES, type EudrPlot } from "../types/index.js";
import { compact, credits, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_NAME_LENGTH = 150;
const MAX_POINTS_SHOWN = 100;

function describeGeolocation({ shape, geolocation }: EudrPlot, full: boolean | undefined): Record<string, unknown> {
  if (full || shape.points <= MAX_POINTS_SHOWN) return { geolocation };
  return {
    geolocation_left_out:
      `The GeoJSON file has ${shape.points} points. Call again with full_geolocation=true to get it (5 more units).`,
  };
}

export function registerGetEudrPlot(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_eudr_plot",
    {
      ...readOnlyTool("Get EUDR Plot"),
      description:
        "What the EU Deforestation Regulation (EUDR) asks about a plot where wood, cattle, soy, cocoa, coffee, palm " +
        "oil or rubber was produced: its geolocation, as the GeoJSON file that the EU information system accepts, " +
        "and whether trees were lost there after 31 December 2020. forest.signal is tree_loss_detected, " +
        "no_tree_loss_detected or no_tree_cover (less than 10 % of the plot under trees in 2020). " +
        "area_check=differs means that the outline and the registered area do not agree: check that plot before " +
        "it is declared. It is a satellite screening, not a legal assessment: the operator signs the statement. " +
        `Works in 25 European countries and on the farm blocks of Sweden. ${triableFrom("Growth")} Costs 5 units.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference of the plot"),
        country: z.enum(REFERENCE_COUNTRIES).describe("Country code of the plot. It is written in the file"),
        geometry: z
          .enum(["polygon", "point"])
          .optional()
          .describe("polygon (default) for any plot; point only for plots of up to 4 hectares"),
        producer_name: z
          .string()
          .min(1)
          .max(MAX_NAME_LENGTH)
          .optional()
          .describe("Name of the producer, to write it in the file"),
        production_place: z
          .string()
          .min(1)
          .max(MAX_NAME_LENGTH)
          .optional()
          .describe("Name of the place, to write it in the file. The cadastral reference when omitted"),
        full_geolocation: z
          .boolean()
          .optional()
          .describe(`Return the file also when it has more than ${MAX_POINTS_SHOWN} points. Default false`),
      }).strict(),
    },
    async ({ reference, country, geometry, producer_name, production_place, full_geolocation }) => {
      try {
        const { data: d, quota } = await client.getEudrPlot(reference, {
          country,
          geometry,
          producerName: producer_name,
          productionPlace: production_place,
        });
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          area_ha: d.areaHa,
          official_area_ha: d.officialAreaHa,
          area_check: d.areaCheck,
          forest: {
            signal: d.forest.signal,
            tree_cover_2020: { area_ha: d.forest.treeCover2020.areaHa, percent: d.forest.treeCover2020.percent },
            tree_loss_since_2021: {
              area_ha: d.forest.treeLossSince2021.areaHa,
              by_year: (d.forest.treeLossSince2021.byYear ?? []).map(({ year, areaHa }) => ({ year, area_ha: areaHa })),
            },
            last_year: d.forest.lastYear,
          },
          polygons: d.shape.polygons,
          points: d.shape.points,
          crossings_fixed: d.shape.crossingsFixed,
          ...describeGeolocation(d, full_geolocation),
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
