import { z } from "zod";
import { COORDINATES_ONLY_MESSAGES, type Place } from "../types/index.js";
import { errorResult, type ToolError } from "./shared.js";

type PlaceInput = { reference?: string; latitude?: number; longitude?: number; country?: string };

type Box = { west: number; south: number; east: number; north: number };

export const latitudeInput = () => z.number().min(-90).max(90);

export const longitudeInput = () => z.number().min(-180).max(180);

export function placeShape<T extends readonly [string, ...string[]]>(countries: T, withReference: string) {
  return {
    reference: z.string().min(1).optional().describe("Official cadastral reference. Pass it, or a point"),
    latitude: latitudeInput()
      .optional()
      .describe("Latitude in WGS84 (use with longitude and country instead of reference)"),
    longitude: longitudeInput()
      .optional()
      .describe("Longitude in WGS84 (use with latitude and country instead of reference)"),
    country: z
      .enum(countries)
      .optional()
      .describe(`Country code. Required with a point. With a reference, ${withReference}`),
  };
}

type FoundPlace = { place: Place; error?: undefined } | { place?: undefined; error: ToolError };

export function placeFrom(input: PlaceInput): FoundPlace {
  const { reference, latitude, longitude, country } = input;
  if (reference) {
    if (country === "UK") return { error: errorResult("MCP_002", COORDINATES_ONLY_MESSAGES.UK) };
    return { place: { reference, country } };
  }
  if (latitude === undefined && longitude === undefined) {
    return { error: errorResult("MCP_001", "Provide either 'reference' or both 'latitude' and 'longitude'.") };
  }
  if (latitude === undefined || longitude === undefined) {
    return { error: errorResult("MCP_003", "Pass both 'latitude' and 'longitude'.") };
  }
  if (!country) {
    return { error: errorResult("MCP_005", "Pass 'country' with the point: it says which official source to ask.") };
  }
  return { place: { lat: latitude, lng: longitude, country } };
}

export function boxInput(limits: string) {
  return z
    .object({ west: longitudeInput(), south: latitudeInput(), east: longitudeInput(), north: latitudeInput() })
    .strict()
    .optional()
    .describe(`Rectangle in degrees (WGS84), instead of a point. ${limits}`);
}

export function cornersOf({ west, south, east, north }: Box): number[] {
  return [west, south, east, north];
}

export function onlyOne<T>(...candidates: Array<T | undefined>): T | undefined {
  const given = candidates.filter((candidate) => candidate !== undefined);
  return given.length === 1 ? given[0] : undefined;
}
