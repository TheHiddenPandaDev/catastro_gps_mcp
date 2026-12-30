import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { EXACT_ADDRESS_COUNTRIES } from "../types/index.js";
import { compact, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MIN_ADDRESS_LENGTH = 3;
const MAX_ADDRESS_LENGTH = 200;

export function registerGetRisksAtAddress(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_risks_at_address",
    {
      ...readOnlyTool("Get Risks at an Address"),
      description:
        "Natural risks of the parcel at a postal address, in one call: flood, sea flooding, wildfire, ground motion, " +
        "earthquake, drought, water stress, frost and heat. Each one has a level (high, medium, low, none, or " +
        "no_data when nothing is known) and a sentence. The levels describe today's hazard, not climate scenarios " +
        "for the future. Works in 24 countries (Spain with the Basque Country and Navarre; not Bavaria, nor Lisbon, " +
        "Porto or Coimbra). Only the exact house number counts: when no parcel has it the answer is NOT_FOUND with " +
        "the closest addresses in similarAddresses; call again with the right one, and ask the user if you are not " +
        `sure which it is. ${triableFrom("Startup")} Costs 1 unit, 0 when nothing is found.`,
      inputSchema: z.object({
        address: z
          .string()
          .min(MIN_ADDRESS_LENGTH)
          .max(MAX_ADDRESS_LENGTH)
          .describe("Street and number, then municipality and/or postcode"),
        country: z
          .enum(EXACT_ADDRESS_COUNTRIES)
          .optional()
          .describe("Country of the address. Default ES (also for the Basque Country and Navarre)"),
      }).strict(),
    },
    async ({ address, country }) => {
      try {
        const { data: d, quota } = await client.getRisksAtAddress(address, country);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          address: d.address,
          risks: d.items.map(({ key, level, summary }) => ({ risk: key, level, summary })),
          attribution: d.attribution,
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
