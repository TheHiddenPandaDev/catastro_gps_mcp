import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  SUPPORTED_COUNTRIES,
  type EstimatedWeather,
  type MeasuredWeather,
  type Weather,
  type WeatherDay,
  type WeatherHighlight,
  type WeatherPeriod,
} from "../types/index.js";
import { placeFrom, placeShape } from "./place.js";
import { compact, credits, errorResult, fromPlan, handleToolError, jsonResult, readOnlyTool } from "./shared.js";

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MEASURED_NAMES: Record<MeasuredWeather, string> = {
  rainMm: "rain_mm",
  maxGustKmh: "max_gust_kmh",
  maxTemperatureC: "max_temperature_c",
  minTemperatureC: "min_temperature_c",
  snowDepthCm: "snow_depth_cm",
};

const ESTIMATED_NAMES: Record<EstimatedWeather, string> = {
  rainMm: "rain_mm",
  maxWindKmh: "max_hourly_wind_kmh",
  maxTemperatureC: "max_temperature_c",
  minTemperatureC: "min_temperature_c",
};

const MEASURED_INSTEAD: Record<EstimatedWeather, MeasuredWeather> = {
  rainMm: "rainMm",
  maxWindKmh: "maxGustKmh",
  maxTemperatureC: "maxTemperatureC",
  minTemperatureC: "minTemperatureC",
};

type Highlights<K extends string> = Partial<Record<K, WeatherHighlight>>;

function entriesOf<K extends string, V>(values: Partial<Record<K, V>>): Array<[K, V]> {
  return Object.entries(values) as Array<[K, V]>;
}

function periodFrom(date?: string, from?: string, to?: string): WeatherPeriod | undefined {
  if (date && !from && !to) return { date };
  if (!date && from && to) return { from, to };
  return undefined;
}

function describeHighlights<K extends string>(
  highlights: Highlights<K>,
  names: Record<K, string>,
  stations: Map<string, string>,
): Record<string, unknown> {
  return Object.fromEntries(entriesOf(highlights).map(([key, { value, date, stationId, days }]) => [
    names[key],
    compact({ value, date, station: stationId && stations.get(stationId), days_with_data: days }),
  ]));
}

function describeDay(day: WeatherDay): Record<string, unknown> {
  const measured = entriesOf(day.measured).map(([key, { value }]) => [MEASURED_NAMES[key], value]);
  const estimated = entriesOf(day.estimated)
    .filter(([key]) => day.measured[MEASURED_INSTEAD[key]] === undefined)
    .map(([key, value]) => [ESTIMATED_NAMES[key], value]);
  return compact({
    date: day.date,
    ...Object.fromEntries(measured),
    estimated: estimated.length > 0 ? Object.fromEntries(estimated) : undefined,
  });
}

function valuesOf(stationId: string, days: readonly WeatherDay[]): string[] {
  const measured = days.flatMap((day) => entriesOf(day.measured).filter(([, value]) => value.stationId === stationId));
  return [...new Set(measured.map(([key]) => MEASURED_NAMES[key]))];
}

function describeWeather(d: Weather): Record<string, unknown> {
  const days = d.days ?? [];
  const stations = d.stations ?? [];
  const stationNames = new Map(stations.map((station) => [station.id, station.name]));
  return compact({
    reference: d.reference,
    country: d.country,
    latitude: d.latitude,
    longitude: d.longitude,
    from: d.from,
    to: d.to,
    measurements: d.measurements,
    measured: describeHighlights(d.summary.measured, MEASURED_NAMES, stationNames),
    estimated: describeHighlights(d.summary.estimated, ESTIMATED_NAMES, stationNames),
    days: days.length > 1 ? days.map(describeDay) : undefined,
    stations: stations.map((station) => compact({
      name: station.name,
      distance_m: station.distance,
      altitude_m: station.altitude,
      measured: valuesOf(station.id, days),
      rain_day: station.rainDay,
    })),
    ...credits(d),
  });
}

export function registerGetPastWeather(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "get_past_weather",
    {
      ...readOnlyTool("Get Past Weather"),
      description:
        "Weather of a finished day, or of a period of up to 31 days, on a parcel or at a point, since 1981: rain, " +
        "strongest gust, highest and lowest temperature, snow. For a storm claim, a frost or the rain that stopped " +
        "a building site. measured is what official stations within 60 km recorded, with their name and distance " +
        "(AT, BE, CH, CZ, DE, DK, EE, FI, FR, IS, LI, LU, LV, NL, NO, SE and Catalonia; how far back depends on " +
        "the country). estimated is a model of a grid of about 50 km, in every country: never a measurement, and " +
        "its wind is an hourly mean, not a gust. For a period, both blocks give the highest value (the lowest for " +
        "min_temperature_c, the total for rain_mm) and days gives each day. It is not an official certificate and " +
        `not a forecast. ${fromPlan("Startup")} Costs 1 unit whatever the days, 0 when there is nothing.`,
      inputSchema: z.object({
        ...placeShape(SUPPORTED_COUNTRIES, "omit it to auto-detect. UK (Scotland) works only with a point."),
        date: z.string().regex(DAY_PATTERN).optional().describe("One day, YYYY-MM-DD. Pass it, or 'from' and 'to'"),
        from: z.string().regex(DAY_PATTERN).optional().describe("First day of a period of up to 31 days, YYYY-MM-DD"),
        to: z.string().regex(DAY_PATTERN).optional().describe("Last day of the period, YYYY-MM-DD"),
      }).strict(),
    },
    async ({ date, from, to, ...input }) => {
      const { place, error } = placeFrom(input);
      if (error) return error;
      const period = periodFrom(date, from, to);
      if (!period) return errorResult("MCP_006", "Pass 'date' for one day, or both 'from' and 'to' for a period.");
      try {
        const { data, quota } = await client.getWeather(place, period);
        return jsonResult(describeWeather(data), quota);
      } catch (failure) {
        return handleToolError(failure);
      }
    },
  );
}
