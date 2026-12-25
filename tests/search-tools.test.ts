import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CREDITS, FIELDS, FOUND_PARCELS, PARCEL_COUNT, PARCELS_IN_AREA } from "./fixtures.js";
import { connectClient, installFetchMock, jsonResponse, lastRequest, toolJson, toolText } from "./helpers.js";

const repeat = <T>(item: T, times: number): T[] => Array.from({ length: times }, () => item);

describe("search tools", () => {
  let fetchMock: ReturnType<typeof installFetchMock>;
  let client: Client;

  beforeEach(async () => {
    fetchMock = installFetchMock();
    vi.spyOn(console, "error").mockImplementation(() => {});
    client = await connectClient();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });

  async function answer(name: string, args: Record<string, unknown>, ...pages: unknown[]) {
    for (const data of pages) fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data }));
    const result = await call(name, args);
    expect(result.isError).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(pages.length);
    const urls = pages.map((_page, index) => lastRequest(fetchMock, index).url);
    return { body: toolJson(result) as Record<string, any>, urls };
  }

  async function expectRefused(name: string, args: Record<string, unknown>, code?: string) {
    const result = await call(name, args);
    expect(result.isError).toBe(true);
    if (code) expect(toolText(result)).toMatch(new RegExp(`^${code}: `));
    expect(fetchMock).not.toHaveBeenCalled();
  }

  describe("search_parcels", () => {
    const blocks = {
      region: "Zaragoza",
      main_uses: ["residential"],
      minimum: { dwellings: 20 },
      maximum: { year_built: 1979 },
      sort: "dwellings",
    };

    it("counts first and then lists, with the same filters", async () => {
      const { body, urls } = await answer("search_parcels", blocks, PARCEL_COUNT, FOUND_PARCELS);
      const filters = { region: "Zaragoza", mainUse: "residential", minDwellings: "20", maxYearBuilt: "1979" };

      expect(urls.map((url) => url.pathname)).toEqual(["/v1/search/parcels/count", "/v1/search/parcels"]);
      expect(Object.fromEntries(urls[0].searchParams)).toEqual(filters);
      expect(Object.fromEntries(urls[1].searchParams)).toEqual({ ...filters, sort: "dwellings", limit: "5" });
      expect(body).toMatchObject({
        country: "ES",
        total: {
          municipalities: 1, parcels: 2427, dwellings: 109989, built_area_m2: 13174157, parcel_area_m2: 2426148,
          units_to_list_all: 12135,
        },
        parcels_left_out: 2426,
        next_cursor: "PAGE_2",
        units_spent: 6,
        data_date: "2026-08-14",
        attribution: "Source: Dirección General del Catastro, 2026-08-14",
      });
      expect(body.parcels).toEqual([{
        reference: "3629401XM7133B",
        address: "CL ROGER DE FLOR 19",
        postal_code: "50017",
        municipality: "ZARAGOZA",
        region: "Zaragoza",
        latitude: 41.6481627,
        longitude: -0.9161733,
        land_type: "urban",
        main_use: "residential",
        construction_year: 1965,
        floors: 13,
        dwellings: 604,
        units: 650,
        parcel_area_m2: 4897,
        built_area_m2: 53215,
        area_by_use_m2: { residential: 38957, retail: 3240 },
      }]);
    });

    it("only counts with limit 0", async () => {
      const { body, urls } = await answer("search_parcels", { ...blocks, limit: 0 }, PARCEL_COUNT);

      expect(urls[0].pathname).toBe("/v1/search/parcels/count");
      expect(body).toMatchObject({
        parcels: [], parcels_left_out: 2427, units_spent: 1, attribution: PARCEL_COUNT.attribution,
      });
    });

    it("does not list when nothing matches", async () => {
      const nothing = { ...PARCEL_COUNT, municipalities: 0, parcels: 0, dwellings: 0, unitsForAll: 0 };

      const { body } = await answer("search_parcels", blocks, nothing);

      expect(body).toMatchObject({ total: { parcels: 0 }, parcels: [], units_spent: 1 });
      expect(body).not.toHaveProperty("parcels_left_out");
    });

    it("goes on from the cursor without counting again", async () => {
      const { nextCursor: _nextCursor, ...lastPage } = FOUND_PARCELS;

      const { body, urls } = await answer("search_parcels", { ...blocks, cursor: "PAGE_2", limit: 20 }, lastPage);

      expect(urls[0].pathname).toBe("/v1/search/parcels");
      expect(urls[0].searchParams.get("cursor")).toBe("PAGE_2");
      expect(urls[0].searchParams.get("limit")).toBe("20");
      expect(body.units_spent).toBe(5);
      expect(body).not.toHaveProperty("total");
      expect(body).not.toHaveProperty("parcels_left_out");
      expect(body).not.toHaveProperty("next_cursor");
    });

    it("says when the quota cut the list", async () => {
      const { body } = await answer("search_parcels", blocks, PARCEL_COUNT, { ...FOUND_PARCELS, quotaCut: true });

      expect(body.quota_cut).toBe(true);
    });

    it("sends every other filter by its name in the API", async () => {
      const { urls } = await answer("search_parcels", {
        latitude: 37.77,
        longitude: -3.79,
        radius_m: 25000,
        land_type: "rural",
        built: false,
        pool: false,
        crops: ["olive", "almond"],
        irrigated: true,
        minimum: { crop_area_ha: 5.5, parcel_area_m2: 10000 },
        maximum: { pool_area_m2: 0 },
        lang: "es",
        limit: 1,
      }, PARCEL_COUNT, FOUND_PARCELS);

      expect(Object.fromEntries(urls[1].searchParams)).toEqual({
        lat: "37.77",
        lng: "-3.79",
        radius: "25000",
        landType: "rural",
        built: "false",
        pool: "false",
        crop: "olive,almond",
        irrigated: "true",
        minCropAreaHa: "5.5",
        minParcelArea: "10000",
        maxPoolArea: "0",
        lang: "es",
        limit: "1",
      });
    });

    it("describes rural land, with five crops at most", async () => {
      const crops = ["Olive", "Almond", "Vineyard", "Pine", "Pasture", "Scrub"].map((crop, index) => (
        { cropCode: `C${index}`, crop, area: 1000 * (index + 1) }
      ));
      const grove = {
        reference: "23050A00100001",
        country: "ES",
        municipality: "JAEN",
        ruralPolygon: "1",
        ruralParcel: "1",
        placeName: "LA LAGUNA",
        landType: "rural",
        dwellings: 0,
        units: 0,
        builtArea: 0,
        crops: [{ cropCode: "O-", area: 500 }, ...crops],
        matchedCropArea: 1000,
      };

      const { body } = await answer(
        "search_parcels",
        { municipality_code: "23050", crops: ["olive"] },
        PARCEL_COUNT,
        { ...FOUND_PARCELS, items: [grove] },
      );

      expect(body.parcels[0]).toMatchObject({
        rural_polygon: "1", rural_parcel: "1", place_name: "LA LAGUNA", searched_crop_area_m2: 1000, crops_left_out: 2,
      });
      expect(body.parcels[0].crops).toHaveLength(5);
      expect(body.parcels[0].crops.slice(0, 2)).toEqual([
        { crop: "O-", area_m2: 500 }, { crop: "Olive", area_m2: 1000 },
      ]);
    });

    it.each([
      ["no place", { main_uses: ["residential"] }],
      ["a point without a radius", { latitude: 41.65, longitude: -0.88 }],
      ["a radius without a point, even with a province", { region: "Zaragoza", radius_m: 1000 }],
    ])("asks where to search when it gets %s", async (_case, args) => {
      await expectRefused("search_parcels", args, "MCP_007");
    });

    it.each([
      ["a filter that does not exist", { min_dwellings: 20 }],
      ["a measure that does not exist", { minimum: { rooms: 3 } }],
      ["an unknown use", { main_uses: ["castle"] }],
      ["more than twenty parcels", { limit: 21 }],
      ["a wrong municipality code", { municipality_code: "5029" }],
    ])("refuses %s before spending anything", async (_case, args) => {
      await expectRefused("search_parcels", { ...blocks, ...args });
    });
  });

  describe("search_fields", () => {
    const vineyards = { country: "ES", latitude: 42.46, longitude: -2.45, radius_m: 20000, crops: ["vineyard"] };

    it("adds up every field and lists the first ones", async () => {
      const { body, urls } = await answer("search_fields", { ...vineyards, min_area_ha: 2 }, FIELDS);

      expect(urls[0].pathname).toBe("/v1/search/fields");
      expect(Object.fromEntries(urls[0].searchParams)).toEqual({
        country: "ES", lat: "42.46", lng: "-2.45", radius: "20000", crop: "vineyard", minAreaHa: "2", limit: "10",
      });
      expect(body).toMatchObject({
        country: "ES",
        radius_m: 20000,
        total: { fields: 1167, area_ha: 4227.03 },
        crops: [{ crop: "Vineyard", fields: 1167, area_ha: 4227.03 }],
        fields_left_out: 1166,
        next_cursor: "1",
        units_spent: 1,
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
      expect(body.fields).toEqual([{
        crop: "Vineyard",
        official_crop: "VIÑA",
        year: 2025,
        area_ha: 5,
        latitude: 42.477448,
        longitude: -2.435105,
        distance_m: 2293,
        irrigated: false,
        sigpac: "26:900:0:0:6:66:10",
      }]);
      expect(body.sources[0]).toMatchObject({ territory: "Spain", year: 2025 });
    });

    it("searches inside a rectangle, with the other filters", async () => {
      const { radius: _radius, ...inBox } = FIELDS;

      const { urls } = await answer("search_fields", {
        country: "FR",
        box: { west: -0.7, south: 44.8, east: -0.5, north: 44.95 },
        max_area_ha: 10,
        organic: true,
        irrigated: false,
        sort: "area",
        limit: 0,
        include_geometry: true,
        lang: "fr",
      }, inBox);

      expect(Object.fromEntries(urls[0].searchParams)).toEqual({
        country: "FR",
        bbox: "-0.7,44.8,-0.5,44.95",
        maxAreaHa: "10",
        organic: "true",
        irrigated: "false",
        sort: "area",
        limit: "0",
        geometry: "polygon",
        lang: "fr",
      });
    });

    it("goes on from the cursor without saying again how many are missing", async () => {
      const { body, urls } = await answer("search_fields", { ...vineyards, cursor: "1" }, FIELDS);

      expect(urls[0].searchParams.get("cursor")).toBe("1");
      expect(body).not.toHaveProperty("fields_left_out");
    });

    it("says when a country publishes land use and not crops", async () => {
      const { body } = await answer(
        "search_fields",
        { country: "CZ", latitude: 49.2, longitude: 16.6 },
        { ...FIELDS, country: "CZ", landUseOnly: true },
      );

      expect(body.land_use_only).toBe(true);
    });

    it("adds up fifteen crops and counts the rest", async () => {
      const varied = { ...FIELDS, crops: repeat(FIELDS.crops[0], 40) };

      const { body } = await answer("search_fields", vineyards, varied);

      expect(body.crops).toHaveLength(15);
      expect(body.crops_left_out).toBe(25);
    });

    it.each([
      ["no place", { latitude: undefined, longitude: undefined, radius_m: undefined }],
      ["half a point", { longitude: undefined }],
      ["a point and a rectangle", { box: { west: -3, south: 42, east: -2, north: 43 } }],
    ])("asks where to search when it gets %s", async (_case, args) => {
      await expectRefused("search_fields", { ...vineyards, ...args }, "MCP_007");
    });

    it.each([
      ["a country without open data of crops", { country: "IT" }],
      ["no country", { country: undefined }],
      ["more than fifty fields", { limit: 51 }],
      ["a filter that does not exist", { crop: "vineyard" }],
    ])("refuses %s before calling", async (_case, args) => {
      await expectRefused("search_fields", { ...vineyards, ...args });
    });
  });

  describe("search_area", () => {
    const circle = { country: "ES", latitude: 40.209, longitude: -5.087, radius_m: 60 };

    it("lists the parcels of a circle, without outlines", async () => {
      const { body, urls } = await answer("search_area", circle, PARCELS_IN_AREA);

      expect(urls[0].pathname).toBe("/v1/search/area");
      expect(Object.fromEntries(urls[0].searchParams)).toEqual({
        country: "ES", lat: "40.209", lng: "-5.087", radius: "60", geometry: "none", limit: "20",
      });
      expect(body).toMatchObject({
        country: "ES",
        area: { shape: "circle", surface_m2: 11292 },
        total: 24,
        parcels_left_out: 23,
        next_cursor: "PAGE_2",
        units_spent: 1,
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
      expect(body.parcels).toEqual([{
        reference: "2432103UK2523S",
        country: "ES",
        label: "03",
        latitude: 40.2088249,
        longitude: -5.0873583,
        measured_area_m2: 85.8,
        area_inside_m2: 85.8,
        share_inside_pct: 100,
      }]);
    });

    it("sends the corners of a polygon with the longitude first", async () => {
      const corners = [
        { latitude: 40.208, longitude: -5.088 },
        { latitude: 40.21, longitude: -5.088 },
        { latitude: 40.21, longitude: -5.086 },
      ];

      const { urls } = await answer("search_area", { country: "ES", polygon: corners }, PARCELS_IN_AREA);

      expect(urls[0].searchParams.get("polygon")).toBe("-5.088,40.208,-5.088,40.21,-5.086,40.21");
    });

    it("searches a rectangle and gives the outlines when asked", async () => {
      const outline = { type: "Polygon", coordinates: [[[-5.08, 40.2], [-5.07, 40.2], [-5.07, 40.3], [-5.08, 40.2]]] };
      const drawn = { ...PARCELS_IN_AREA, items: [{ ...PARCELS_IN_AREA.items[0], geometry: outline }] };
      const box = { west: -5.088, south: 40.208, east: -5.086, north: 40.21 };

      const { body, urls } = await answer(
        "search_area",
        { country: "ES", box, include_geometry: true, limit: 100 },
        drawn,
      );

      expect(Object.fromEntries(urls[0].searchParams)).toEqual({
        country: "ES", bbox: "-5.088,40.208,-5.086,40.21", geometry: "polygon", limit: "100",
      });
      expect(body.parcels[0].geometry).toEqual(outline);
    });

    it("goes on from the cursor and says when the quota cut the list", async () => {
      const { nextCursor: _nextCursor, ...lastPage } = PARCELS_IN_AREA;

      const { body, urls } = await answer(
        "search_area",
        { ...circle, cursor: "PAGE_2" },
        { ...lastPage, quotaCut: true },
      );

      expect(urls[0].searchParams.get("cursor")).toBe("PAGE_2");
      expect(body.quota_cut).toBe(true);
      expect(body).not.toHaveProperty("parcels_left_out");
      expect(body).not.toHaveProperty("next_cursor");
    });

    it("answers an empty area with an empty list", async () => {
      const { nextCursor: _nextCursor, ...lastPage } = PARCELS_IN_AREA;

      const { body } = await answer(
        "search_area",
        circle,
        { ...lastPage, total: 0, count: 0, items: [], unitsSpent: 0 },
      );

      expect(body).toMatchObject({ total: 0, parcels: [], units_spent: 0, attribution: CREDITS.attribution });
      expect(body).not.toHaveProperty("parcels_left_out");
    });

    it.each([
      ["no area", { latitude: undefined, longitude: undefined, radius_m: undefined }],
      ["a circle without a radius", { radius_m: undefined }],
      ["two areas", { box: { west: -5.1, south: 40.2, east: -5.0, north: 40.3 } }],
    ])("asks for one area when it gets %s", async (_case, args) => {
      await expectRefused("search_area", { ...circle, ...args }, "MCP_007");
    });

    it.each([
      ["a country whose outlines are not kept", { country: "NL" }],
      ["a circle of more than 10 km²", { radius_m: 1785 }],
      ["a polygon of two corners", { polygon: repeat({ latitude: 40.2, longitude: -5.1 }, 2) }],
      ["a corner out of the world", { polygon: repeat({ latitude: 140.2, longitude: -5.1 }, 3) }],
      ["limit 0", { limit: 0 }],
    ])("refuses %s before calling", async (_case, args) => {
      await expectRefused("search_area", { ...circle, ...args });
    });
  });
});
