import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  PERMIT_COUNTRIES,
  PERMIT_STATUSES,
  PERMIT_TYPES,
  type BuildingPermit,
  type PermitTally,
} from "../types/index.js";
import { placeFrom, placeShape } from "./place.js";
import { compact, credits, firstOf, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MIN_RADIUS_M = 50;
const MAX_RADIUS_M = 5000;
const PERMITS_A_PAGE = 20;
const MAX_REFERENCES = 5;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

const day = (describe: string) => z.string().regex(DAY_PATTERN).optional().describe(describe);

function describePermit(permit: BuildingPermit): Record<string, unknown> {
  const references = firstOf(permit.references, MAX_REFERENCES);
  return compact({
    id: permit.id,
    type: permit.type,
    status: permit.status,
    work: permit.work,
    use: permit.use,
    granted_on: permit.authorisedOn,
    started_on: permit.startedOn,
    completed_on: permit.completedOn,
    dwellings: permit.dwellings,
    new_floor_area_m2: permit.newArea,
    demolished_area_m2: permit.demolishedArea,
    storeys: permit.storeys,
    land_area_m2: permit.landArea,
    company: permit.company && { name: permit.company.name, siren: permit.company.siren },
    address: permit.address,
    municipality: permit.municipality,
    parcels: references.shown.length > 0 ? references.shown : undefined,
    parcels_left_out: references.leftOut,
    position: permit.position,
    distance_m: permit.distance,
  });
}

function describeTally(tally: PermitTally): Record<string, unknown> {
  return { name: tally.name, permits: tally.permits, dwellings: tally.dwellings };
}

export function registerGetBuildingPermits(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_building_permits",
    {
      ...readOnlyTool("Get Building Permits"),
      description:
        "Building permits granted in France since 2013 on a parcel and around it, or around a point: kind of works, " +
        "homes, floor area, dates, state of the works, address, every parcel and the company or public body that " +
        "applied, with its SIREN. Never a private person. For finding building sites, valuing a property or seeing " +
        "what will be built next to a plot. Refused and pending applications and small works are not published. Town " +
        "halls report late, so authorised does not mean that nothing was built. A permit whose position is " +
        `approximate sits in the centre of its cadastral section. Only France. ${triableFrom("Growth")} Costs 1 unit ` +
        `for up to ${PERMITS_A_PAGE} permits, 0 when there are none.`,
      inputSchema: z.object({
        ...placeShape(PERMIT_COUNTRIES, "omit it to auto-detect."),
        radius_m: z.number().int().min(MIN_RADIUS_M).max(MAX_RADIUS_M).optional()
          .describe("Metres around the centre, from 50 to 5000. Omit it to let the circle grow"),
        types: z.array(z.enum(PERMIT_TYPES)).min(1).optional().describe("Only these kinds of permit"),
        statuses: z.array(z.enum(PERMIT_STATUSES)).min(1).optional().describe("Only works in these states"),
        from: day("Granted on this day or later: YYYY-MM-DD"),
        to: day("Granted on this day or earlier: YYYY-MM-DD"),
        registered_since: z.string().regex(MONTH_PATTERN).optional()
          .describe("Only those that entered the register from this month on: YYYY-MM. For the new ones of each month"),
        min_dwellings: z.number().int().min(1).optional().describe("Smallest number of homes"),
        companies_only: z.boolean().optional().describe("Only those asked for by a company or a public body"),
        sort: z.enum(["distance", "date", "dwellings"]).optional().describe("Order. By default, distance"),
        cursor: z.string().min(1).optional().describe("next_cursor of the earlier answer, for the next page"),
      }).strict(),
    },
    async (input) => {
      const { place, error } = placeFrom(input);
      if (error) return error;
      try {
        const { data: d, quota } = await client.getBuildingPermits(place, {
          radius: input.radius_m,
          type: input.types,
          status: input.statuses,
          from: input.from,
          to: input.to,
          registeredSince: input.registered_since,
          minDwellings: input.min_dwellings,
          companiesOnly: input.companies_only,
          sort: input.sort,
          limit: PERMITS_A_PAGE,
          cursor: input.cursor,
        });
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          radius_m: d.radius,
          on_parcel: d.onParcel && {
            permits: d.onParcel.matches, latest: (d.onParcel.permits ?? []).map(describePermit),
          },
          permits_around: d.matches,
          around: (d.nearby ?? []).map(describePermit),
          next_cursor: d.nextCursor,
          new_dwellings: d.summary.dwellings,
          by_type: (d.summary.types ?? []).map(describeTally),
          by_status: (d.summary.statuses ?? []).map(describeTally),
          coverage: d.coverage,
          ...credits(d),
        }), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
