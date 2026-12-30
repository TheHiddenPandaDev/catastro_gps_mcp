import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  REFERENCE_COUNTRIES,
  type GridCapacity,
  type GridDirection,
  type GridLine,
  type GridSubstation,
} from "../types/index.js";
import { compact, credits, handleToolError, jsonResult, readOnlyTool, triableFrom } from "./shared.js";

const MAX_RADIUS_M = 50000;
const MAX_RESULTS = 10;

function describeCapacity(capacity: GridCapacity): Record<string, unknown> {
  return compact({
    direction: capacity.direction,
    voltage_kv: capacity.voltage,
    free: capacity.free,
    unit: capacity.unit,
    reserved: capacity.reserved || undefined,
    fault_limited: capacity.faultLimited || undefined,
  });
}

function describeSubstation(substation: GridSubstation, direction?: GridDirection): Record<string, unknown> {
  const capacity = (substation.capacity ?? []).filter((row) => direction === undefined || row.direction === direction);
  return compact({
    name: substation.name,
    operator: substation.operator,
    kind: substation.kind,
    municipality: substation.municipality,
    region: substation.region,
    latitude: substation.latitude,
    longitude: substation.longitude,
    distance_m: substation.distance,
    voltages_kv: substation.voltages ?? [],
    capacity: capacity.length > 0 ? capacity.map(describeCapacity) : undefined,
  });
}

function nearestFree(substation: GridSubstation | null, direction: GridDirection): Record<string, unknown> | null {
  return substation && describeSubstation(substation, direction);
}

function describeLine(line: GridLine): Record<string, unknown> {
  return compact({
    kind: line.kind,
    operator: line.operator,
    voltages_kv: line.voltages ?? [],
    distance_m: line.distance,
    crosses_parcel: line.crossesParcel,
    length_inside_m: line.lengthInside,
  });
}

export function registerGetElectricityGrid(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_electricity_grid",
    {
      ...readOnlyTool("Get Electricity Grid near a Parcel"),
      description:
        "Electricity grid around a parcel, for a solar, battery, charging or industrial project: the nearest " +
        "substations and power lines of 30 kV or more, whether a line crosses the parcel, and the nearest " +
        "substation with free capacity to feed power in (generation) and to draw it (demand). Substations and " +
        "lines in 25 European countries and on the farm blocks of Sweden, by reference; free capacity only in Spain " +
        "(distribution grid, updated every month) and Denmark. Distances are straight lines. The capacity is " +
        `indicative: only the access permit of the network operator confirms it. ${triableFrom("Growth")} ` +
        "Costs 1 unit.",
      inputSchema: z.object({
        reference: z.string().min(1).describe("Official cadastral reference"),
        country: z.enum(REFERENCE_COUNTRIES).optional().describe("Optional country code. Omit to auto-detect."),
        radius_m: z
          .number()
          .int()
          .min(1)
          .max(MAX_RADIUS_M)
          .optional()
          .describe("How far to look, in metres (default 15000, up to 50000)"),
        min_free_capacity_mw: z
          .number()
          .min(0)
          .optional()
          .describe("Least free capacity, in MW, for the nearest substation with free capacity (default 1)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_RESULTS)
          .optional()
          .describe("How many substations and how many lines at most (default 5, up to 10)"),
      }).strict(),
    },
    async ({ reference, country, radius_m, min_free_capacity_mw, limit }) => {
      try {
        const { data: d, quota } = await client.getGrid(reference, {
          country,
          radius: radius_m,
          minFreeCapacity: min_free_capacity_mw,
          limit,
        });
        const { generation, demand } = d.nearestWithFreeCapacity;
        return jsonResult(compact({
          reference: d.reference,
          country: d.country,
          radius_m: d.radius,
          nearest_substations: (d.nearest ?? []).map((substation) => describeSubstation(substation)),
          capacity_published: d.capacityPublished,
          nearest_with_free_capacity: d.capacityPublished
            ? { generation: nearestFree(generation, "generation"), demand: nearestFree(demand, "demand") }
            : undefined,
          lines: (d.lines ?? []).map(describeLine),
          ...credits(d),
        }), quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
