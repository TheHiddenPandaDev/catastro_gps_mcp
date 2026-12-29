import { describe, it, expect } from "vitest";
import {
  ADDRESS_COUNTRIES,
  AGRICULTURE_COUNTRIES,
  AREA_COUNTRIES,
  BATCH_COUNTRIES,
  CROP_HISTORY_COUNTRIES,
  COORDINATES_ONLY_COUNTRIES,
  COUNTRY_CODES_TEXT,
  ENERGY_COUNTRIES,
  EXACT_ADDRESS_COUNTRIES,
  FIELD_COUNTRIES,
  LAND_VALUE_COUNTRIES,
  MARKET_COUNTRIES,
  PERMIT_COUNTRIES,
  PLANNING_COUNTRIES,
  REFERENCE_COUNTRIES,
  SALES_COUNTRIES,
  SUPPORTED_COUNTRIES,
} from "../src/types/index.js";

const BACKEND_WIRED_COUNTRIES = [
  "ES", "DE", "FR", "IT", "PT", "AT", "NA", "PV", "PL", "NL", "CZ", "SE", "BE", "NO", "FI",
  "EE", "SI", "IE", "GR", "DK", "LV", "HR", "LT", "LU", "SK", "BG", "CY", "IS", "LI", "CH", "UK",
];

describe("country lists", () => {
  it("mirror the backend's wiredCountries", () => {
    expect([...SUPPORTED_COUNTRIES].sort()).toEqual([...BACKEND_WIRED_COUNTRIES].sort());
  });

  it("have no duplicates", () => {
    expect(new Set(SUPPORTED_COUNTRIES).size).toBe(SUPPORTED_COUNTRIES.length);
  });

  it("split reference and coordinates-only countries without overlap", () => {
    const union = [...REFERENCE_COUNTRIES, ...COORDINATES_ONLY_COUNTRIES].sort();
    expect(union).toEqual([...SUPPORTED_COUNTRIES].sort());
  });

  it.each([
    ["market", MARKET_COUNTRIES, 7],
    ["agriculture", AGRICULTURE_COUNTRIES, 11],
    ["sales", SALES_COUNTRIES, 3],
    ["land value", LAND_VALUE_COUNTRIES, 26],
    ["planning", PLANNING_COUNTRIES, 18],
    ["energy certificates", ENERGY_COUNTRIES, 6],
    ["parcels in an area", AREA_COUNTRIES, 12],
    ["crop history", CROP_HISTORY_COUNTRIES, 6],
    ["building permits", PERMIT_COUNTRIES, 1],
    ["crop fields", FIELD_COUNTRIES, 19],
    ["batches", BATCH_COUNTRIES, 28],
    ["exact addresses", EXACT_ADDRESS_COUNTRIES, 24],
  ] as const)("limit %s to countries with references, once each", (_topic, countries, total) => {
    expect(REFERENCE_COUNTRIES).toEqual(expect.arrayContaining([...countries]));
    expect(new Set(countries).size).toBe(total);
    expect(countries).toHaveLength(total);
  });

  it("search addresses only where the API finds them", () => {
    expect([...ADDRESS_COUNTRIES].sort()).toEqual([
      "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "IE", "IS", "IT", "LT", "LU", "LV", "NL",
      "NO", "PL", "PT", "SI", "SK", "UK",
    ]);
    expect([...EXACT_ADDRESS_COUNTRIES, "UK"].sort()).toEqual([...ADDRESS_COUNTRIES].sort());
  });

  it("name every code in the tool description text", () => {
    for (const code of SUPPORTED_COUNTRIES) {
      expect(COUNTRY_CODES_TEXT).toContain(`${code} `);
    }
  });
});
