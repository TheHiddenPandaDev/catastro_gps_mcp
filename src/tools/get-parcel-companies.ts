import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import { compact, credits, firstOf, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_COMPANIES = 20;

export function registerGetParcelCompanies(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_parcel_companies",
    {
      ...readOnlyTool("Get Companies of a French Parcel"),
      description:
        "Companies, associations and public bodies with a right on a French parcel, with their SIREN, legal form " +
        "and what right it is (owner, tenant, manager). France only. The official register comes out once a year " +
        "(data_date says which one) and never names people or one-person companies: an empty list means that no " +
        "company holds the parcel, not that it has no owner. " +
        `${triableFrom("Growth")} Costs 1 unit, 0 when there is none.`,
      inputSchema: z.object({
        reference: z.string().min(1).describe("French cadastral reference, 14 characters (e.g. 33529000CO0025)"),
      }).strict(),
    },
    async ({ reference }) => {
      try {
        const { data: d, quota } = await client.getParcelCompanies(reference);
        const companies = firstOf(d.companies, MAX_COMPANIES);
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          companies: companies.shown.map((company) => compact({
            name: company.name,
            siren: company.siren,
            legal_form: company.legalForm,
            type: company.type,
            rights: company.rights ?? [],
          })),
          companies_left_out: companies.leftOut,
          data_date: d.dataDate,
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
