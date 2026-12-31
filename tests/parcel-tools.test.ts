import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  BUILDING_PERMITS,
  BUILDINGS,
  CREDITS,
  ENERGY,
  EUDR_PLOT,
  FARMLAND_VALUE,
  GRID,
  INVENTED_SALES,
  LAND_VALUE,
  PARCEL_COMPANIES,
  PLANNING,
  CROP_HISTORY,
  PARCEL_CROPS,
  WEATHER_DAY,
} from "./fixtures.js";
import { connectClient, installFetchMock, jsonResponse, lastRequest, toolJson, toolText } from "./helpers.js";

const repeat = <T>(item: T, times: number): T[] => Array.from({ length: times }, () => item);

describe("tools about one parcel", () => {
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

  async function answer(name: string, args: Record<string, unknown>, data: unknown) {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data }));
    const result = await call(name, args);
    expect(result.isError).toBeUndefined();
    const { url, method } = lastRequest(fetchMock);
    expect(method).toBe("GET");
    return { body: toolJson(result) as Record<string, any>, text: toolText(result), url };
  }

  async function expectRefused(name: string, args: Record<string, unknown>, code?: string) {
    const result = await call(name, args);
    expect(result.isError).toBe(true);
    if (code) expect(toolText(result)).toMatch(new RegExp(`^${code}: `));
    expect(fetchMock).not.toHaveBeenCalled();
  }

  describe("get_buildings", () => {
    const parcel = { reference: "ZDK00-A-2605", country: "NL" };

    it("maps the parcel, its summary and each building", async () => {
      const { body, url } = await answer("get_buildings", parcel, BUILDINGS);

      expect(url.pathname).toBe("/v1/parcels/ZDK00-A-2605/buildings");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "NL" });
      expect(body).toMatchObject({
        reference: "ZDK00-A-2605",
        country: "NL",
        parcel_area_m2: 179,
        summary: {
          buildings: 2, footprint_m2: 70, covered_share_pct: 38.9, dwellings: 1, height_m: 6.5, oldest_year: 1906,
          newest_year: 1989,
        },
      });
      expect(body.buildings[0]).toEqual({
        use: "residential",
        official_use: "woonfunctie",
        in_register: true,
        height_m: 6.5,
        construction_year: 1906,
        dwellings: 1,
        footprint_m2: 56.9,
        share_inside_parcel_pct: 100,
        estimated: { floors_above_ground: 2 },
      });
      expect(body.buildings_left_out).toBeUndefined();
    });

    it("names the values that come from maps made by their users", async () => {
      const { body } = await answer("get_buildings", parcel, BUILDINGS);

      expect(body.buildings[1]).toMatchObject({ in_register: false, from_open_maps: ["height", "use"] });
    });

    it("keeps the notice, the attribution and every source", async () => {
      const { body } = await answer("get_buildings", parcel, BUILDINGS);

      expect(body.notice).toBe(BUILDINGS.notice);
      expect(body.attribution).toBe(BUILDINGS.attribution);
      expect(body.sources).toContainEqual({
        name: "Overture Maps", basis: "community", licence: "CC BY 4.0", url: "https://official.example",
        data_date: "2026-11",
      });
    });

    it("asks for the outlines only when told to", async () => {
      const outline = { type: "Polygon", coordinates: [[[4.8, 52.4], [4.9, 52.4], [4.9, 52.5], [4.8, 52.4]]] };
      const drawn = { ...BUILDINGS, buildings: [{ ...BUILDINGS.buildings[0], geometry: outline }] };

      const { body, url } = await answer("get_buildings", { ...parcel, include_geometry: true }, drawn);

      expect(url.searchParams.get("geometry")).toBe("polygon");
      expect(body.buildings[0].geometry).toEqual(outline);
    });

    it("lists twenty buildings and counts the rest", async () => {
      const crowded = { ...BUILDINGS, buildings: repeat(BUILDINGS.buildings[0], 23) };

      const { body } = await answer("get_buildings", parcel, crowded);

      expect(body.buildings).toHaveLength(20);
      expect(body.buildings_left_out).toBe(3);
    });

    it("answers a bare plot with an empty list", async () => {
      const bare = { ...BUILDINGS, summary: { buildings: 0, footprint: 0, coveredShare: 0 }, buildings: [] };

      const { body } = await answer("get_buildings", parcel, bare);

      expect(body.summary).toEqual({ buildings: 0, footprint_m2: 0, covered_share_pct: 0 });
      expect(body.buildings).toEqual([]);
    });

    it("refuses Scotland, which has no references", async () => {
      await expectRefused("get_buildings", { reference: "R", country: "UK" });
    });
  });

  describe("get_planning", () => {
    it("maps the zones of a parcel with their limits, plan and document", async () => {
      const { body, url } = await answer("get_planning", { reference: "75101000AJ0002", country: "FR" }, PLANNING);

      expect(url.pathname).toBe("/v1/parcels/75101000AJ0002/planning");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "FR" });
      expect(body).toMatchObject({
        reference: "75101000AJ0002",
        area_m2: 27227,
        land_classes: [{ land_class: "urban", share_pct: 100 }],
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
      expect(body.zones[0]).toEqual({
        level: "general_plan",
        code: "UG",
        name: "Zone urbaine générale",
        land_class: "urban",
        official_class: "Zone urbaine",
        share_pct: 65,
        area_m2: 17622,
        limits: { max_floors: 4, max_height_m: 12.5, max_site_coverage: 0.6 },
        plan: { name: "PLU PARIS", type: "PLU", approved_on: "2026-06-16" },
        document_url: "https://documents.example/75056_reglement.pdf",
      });
    });

    it("asks by point with the country", async () => {
      const point = { latitude: 48.86038, longitude: 2.33854, country: "FR" };

      const { url } = await answer("get_planning", point, PLANNING);

      expect(url.pathname).toBe("/v1/search/planning");
      expect(Object.fromEntries(url.searchParams)).toEqual({ lat: "48.86038", lng: "2.33854", country: "FR" });
    });

    it("lists ten zones and counts the rest", async () => {
      const layered = { ...PLANNING, zones: repeat(PLANNING.zones[1], 12) };

      const { body } = await answer("get_planning", { reference: "R" }, layered);

      expect(body.zones).toHaveLength(10);
      expect(body.zones_left_out).toBe(2);
    });

    it("keeps the notice when the parcel has no zone", async () => {
      const { body } = await answer("get_planning", { reference: "R" }, { ...PLANNING, landClasses: [], zones: [] });

      expect(body).toMatchObject({ land_classes: [], zones: [], notice: CREDITS.notice });
    });
  });

  describe("get_building_permits", () => {
    it("tells the permits of the parcel, the ones around it and the totals", async () => {
      const { body, url } = await answer("get_building_permits", { reference: "34172000SE0104" }, BUILDING_PERMITS);

      expect(url.pathname).toBe("/v1/parcels/34172000SE0104/building-permits");
      expect(Object.fromEntries(url.searchParams)).toEqual({ limit: "20" });
      expect(body.on_parcel.permits).toBe(1);
      expect(body.on_parcel.latest[0]).toEqual({
        id: "PC03417224X0001", type: "building_permit", status: "started", work: "new_build", use: "housing",
        granted_on: "2025-06-18", started_on: "2026-01-19", dwellings: 253, new_floor_area_m2: 8018, storeys: 12,
        land_area_m2: 1751, company: { name: "EXAMPLE PROMOTION", siren: "123456782" },
        address: "20 RUE MAIA PLISSETSKAIA", municipality: "Montpellier", parcels: ["34172000SE0104"], position: "parcel",
      });
      expect(body).toMatchObject({
        permits_around: 18, next_cursor: "k", new_dwellings: 895,
        by_type: [{ name: "building_permit", permits: 13, dwellings: 895 }],
        by_status: [{ name: "started", permits: 5, dwellings: 391 }],
        coverage: { to: "2026-10-31" }, attribution: CREDITS.attribution,
      });
    });

    it("lists five parcels of a permit and counts the rest", async () => {
      const { body } = await answer("get_building_permits", { reference: "R" }, BUILDING_PERMITS);

      expect(body.around[0]).toMatchObject({ parcels: ["A1", "A2", "A3", "A4", "A5"], parcels_left_out: 2, distance_m: 24 });
      expect(body.around[0]).not.toHaveProperty("company");
    });

    it("asks by point with every filter", async () => {
      const { url } = await answer("get_building_permits", {
        latitude: 43.6, longitude: 3.9, country: "FR", radius_m: 800, types: ["building_permit"],
        statuses: ["authorised", "started"], from: "2025-01-01", to: "2026-01-31", registered_since: "2026-10",
        min_dwellings: 10, companies_only: true, sort: "date", cursor: "k",
      }, { ...BUILDING_PERMITS, reference: undefined, onParcel: undefined });

      expect(url.pathname).toBe("/v1/search/building-permits");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        lat: "43.6", lng: "3.9", country: "FR", radius: "800", type: "building_permit", status: "authorised,started",
        from: "2025-01-01", to: "2026-01-31", registeredSince: "2026-10", minDwellings: "10", companiesOnly: "true",
        sort: "date", limit: "20", cursor: "k",
      });
    });

    it("says that there are none, without inventing any", async () => {
      const none = {
        ...BUILDING_PERMITS, onParcel: { matches: 0, permits: null }, matches: 0, nearby: null, nextCursor: undefined,
        summary: { dwellings: 0, newArea: 0, types: null, statuses: null },
      };

      const { body } = await answer("get_building_permits", { reference: "R" }, none);

      expect(body).toMatchObject({ on_parcel: { permits: 0, latest: [] }, permits_around: 0, around: [], by_type: [] });
      expect(body).not.toHaveProperty("next_cursor");
    });
  });

  describe("get_energy_certificates", () => {
    const dwelling = { reference: "6995803PB5169N0056OH" };

    it("maps the summary and each certificate", async () => {
      const { body, url } = await answer("get_energy_certificates", dwelling, ENERGY);

      expect(url.pathname).toBe("/v1/parcels/6995803PB5169N0056OH/energy");
      expect(url.search).toBe("");
      expect(body.summary).toEqual({
        certificates: 1,
        units: 1,
        latest_issued_on: "2019-06-03",
        energy_rating: { most_frequent: "E", best: "E", worst: "E" },
        emissions_rating: { most_frequent: "E", best: "E", worst: "E" },
      });
      expect(body.certificates).toEqual([{
        issued_on: "2019-06-03",
        energy_rating: "E",
        emissions_rating: "E",
        primary_energy_kwh_m2_year: 100.78,
        emissions_kg_co2_m2_year: 20.55,
        stage: "existing",
        use: "flat",
        area_m2: 80,
        construction_year: 1994,
        unit: { reference: "6995803PB5169N0056OH", stair: "7", floor: "01", door: "B" },
        linked_by: "reference",
      }]);
      expect(body).toMatchObject({ notice: CREDITS.notice, attribution: CREDITS.attribution });
      expect(body.sources[0].data_date).toBe("2026-12-16");
    });

    it("lists ten certificates and counts the rest", async () => {
      const block = { ...ENERGY, certificates: repeat(ENERGY.certificates[0], 41) };

      const { body } = await answer("get_energy_certificates", dwelling, block);

      expect(body.certificates).toHaveLength(10);
      expect(body.certificates_left_out).toBe(31);
    });

    it("refuses a country without an open register", async () => {
      await expectRefused("get_energy_certificates", { reference: "R", country: "DE" });
    });
  });

  describe("get_declared_crops", () => {
    const parcel = { reference: "41024A10800018", country: "ES" };

    it("gives every crop with its hectares inside the parcel", async () => {
      const { body, url } = await answer("get_declared_crops", parcel, PARCEL_CROPS);

      expect(url.pathname).toBe("/v1/parcels/41024A10800018/declared-crops");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "ES", lang: "en" });
      expect(body).toMatchObject({
        area_m2: 264010, status: "declared", declared_share_pct: 100, main_crop: "Sunflower", notice: CREDITS.notice,
      });
      expect(body.crops).toEqual([{
        crop: "Sunflower", group: "sunflower", code: "33", official_name: "GIRASOL", year: 2025, area_ha: 26.3981,
        share_pct: 100, irrigated: false, sigpac: ["41:24:0:0:108:18:1"],
      }]);
    });

    it("lists fifteen crops and counts the rest", async () => {
      const crops = repeat(PARCEL_CROPS.crops[0], 18);

      const { body } = await answer("get_declared_crops", parcel, { ...PARCEL_CROPS, crops });

      expect(body.crops).toHaveLength(15);
      expect(body.crops_left_out).toBe(3);
    });

    it("says that nothing was declared", async () => {
      const empty = { ...PARCEL_CROPS, status: "notDeclared", declaredShare: 0, mainCrop: undefined, crops: [] };

      const { body } = await answer("get_declared_crops", parcel, empty);

      expect(body).toMatchObject({ status: "notDeclared", declared_share_pct: 0, crops: [] });
      expect(body.main_crop).toBeUndefined();
    });

    it("refuses a country that does not publish its crops", async () => {
      await expectRefused("get_declared_crops", { reference: "R", country: "IT" });
    });
  });

  describe("get_crop_history", () => {
    const parcel = { reference: "25101C0194/00C000", country: "BE" };

    it("gives the summary and every year with its crops", async () => {
      const { body, url } = await answer("get_crop_history", { ...parcel, from_year: 2024, to_year: 2025 }, CROP_HISTORY);

      expect(url.pathname).toBe("/v1/parcels/25101C0194%2F00C000/crop-history");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "BE", from: "2024", to: "2025", lang: "en" });
      expect(body).toMatchObject({
        territory: "Wallonia",
        area_m2: 22619,
        declared_years: 1,
        main_crops: [{ crop: "Sugar beet", group: "sugarBeet", years: 1, last_year: 2025 }],
        latest_main_crop: { crop: "Sugar beet", group: "sugarBeet", since: 2025 },
        notice: CREDITS.notice,
      });
      expect(body.permanent_grassland_since).toBeUndefined();
      expect(body.years).toEqual([
        {
          year: 2025,
          status: "declared",
          declared_share_pct: 98.7,
          main_crop: "Sugar beet",
          crops: [{
            crop: "Sugar beet", group: "sugarBeet", code: "91", official_name: "Betterave sucrière", area_ha: 2.233,
            share_pct: 98.7,
          }],
        },
        { year: 2024, status: "notDeclared" },
      ]);
    });

    it("lists five crops of a year and counts the rest", async () => {
      const [year] = CROP_HISTORY.campaigns;
      const history = { ...CROP_HISTORY, campaigns: [{ ...year, crops: repeat(year.crops![0], 8) }] };

      const { body } = await answer("get_crop_history", parcel, history);

      expect(body.years[0].crops).toHaveLength(5);
      expect(body.years[0].crops_left_out).toBe(3);
    });

    it("says since when the land is grassland, and stands a history without crops", async () => {
      const summary = { ...CROP_HISTORY.summary, mainCrops: null, latestMainCrop: undefined, permanentGrasslandSince: 2018 };

      const { body } = await answer("get_crop_history", parcel, { ...CROP_HISTORY, summary });

      expect(body).toMatchObject({ permanent_grassland_since: 2018, main_crops: [] });
      expect(body.latest_main_crop).toBeUndefined();
    });

    it("refuses years the wrong way round, and a country without a history", async () => {
      await expectRefused("get_crop_history", { ...parcel, from_year: 2025, to_year: 2020 }, "MCP_006");
      await expectRefused("get_crop_history", { reference: "R", country: "ES" });
    });
  });

  describe("get_past_weather", () => {
    const parcel = { reference: "12050102300744", country: "DE" };

    it("gives what a station measured, with its name, apart from the estimate", async () => {
      const { body, url } = await answer("get_past_weather", { ...parcel, date: "2025-07-03" }, WEATHER_DAY);

      expect(url.pathname).toBe("/v1/parcels/12050102300744/weather");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "DE", date: "2025-07-03" });
      expect(body.measured).toEqual({
        rain_mm: { value: 0.5, days_with_data: 1 },
        max_gust_kmh: { value: 49.3, date: "2025-07-03", station: "Potsdam", days_with_data: 1 },
        max_temperature_c: { value: 26.1, date: "2025-07-03", station: "Potsdam", days_with_data: 1 },
        snow_depth_cm: { value: 0, date: "2025-07-03", station: "Potsdam", days_with_data: 1 },
      });
      expect(body.estimated).toEqual({
        rain_mm: { value: 0.4, days_with_data: 1 },
        max_hourly_wind_kmh: { value: 30, date: "2025-07-03", days_with_data: 1 },
      });
      expect(body.stations).toEqual([{
        name: "Potsdam",
        distance_m: 2157,
        altitude_m: 81,
        measured: ["rain_mm", "max_gust_kmh", "max_temperature_c", "snow_depth_cm"],
        rain_day: "from 06:00 UTC of the day to 06:00 UTC of the next day",
      }]);
      expect(body.days).toBeUndefined();
      expect(body).toMatchObject({ notice: CREDITS.notice, attribution: CREDITS.attribution });
    });

    it("gives each day of a period, and estimates only what no station measured", async () => {
      const [day] = WEATHER_DAY.days;
      const dry = { date: "2025-07-04", measured: {}, estimated: { rainMm: 0, maxWindKmh: 22 } };
      const period = { ...WEATHER_DAY, to: "2025-07-04", days: [day, dry] };

      const { body, url } = await answer(
        "get_past_weather",
        { ...parcel, from: "2025-07-03", to: "2025-07-04" },
        period,
      );

      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "DE", from: "2025-07-03", to: "2025-07-04" });
      expect(body.days).toEqual([
        {
          date: "2025-07-03",
          rain_mm: 0.5,
          max_gust_kmh: 49.3,
          max_temperature_c: 26.1,
          snow_depth_cm: 0,
          estimated: { min_temperature_c: 15.4 },
        },
        { date: "2025-07-04", estimated: { rain_mm: 0, max_hourly_wind_kmh: 22 } },
      ]);
    });

    it("asks by point in Scotland", async () => {
      const glasgow = { latitude: 55.8617, longitude: -4.2583, country: "UK", date: "2025-01-24" };

      const { url } = await answer("get_past_weather", glasgow, { ...WEATHER_DAY, country: "UK", stations: [] });

      expect(url.pathname).toBe("/v1/search/weather");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        lat: "55.8617", lng: "-4.2583", country: "UK", date: "2025-01-24",
      });
    });

    it.each([
      ["no day", {}],
      ["a day and a period", { date: "2025-07-03", from: "2025-07-01", to: "2025-07-03" }],
      ["half a period", { from: "2025-07-01" }],
    ])("asks for the day before calling when it gets %s", async (_case, days) => {
      await expectRefused("get_past_weather", { ...parcel, ...days }, "MCP_006");
    });

    it("refuses a day that is not written as YYYY-MM-DD", async () => {
      await expectRefused("get_past_weather", { ...parcel, date: "03/07/2025" });
    });
  });

  describe("get_electricity_grid", () => {
    const parcel = { reference: "50154A50100100" };

    it("maps substations, lines and the nearest free capacity", async () => {
      const { body, url } = await answer("get_electricity_grid", parcel, GRID);

      expect(url.pathname).toBe("/v1/parcels/50154A50100100/grid");
      expect(url.search).toBe("");
      expect(body.nearest_substations[0]).toEqual({
        name: "SET Valcardera", latitude: 41.84357, longitude: -1.376435, distance_m: 213, voltages_kv: [220, 30],
      });
      expect(body.nearest_substations[1]).toMatchObject({
        name: "MAGALLON",
        operator: "EDISTRIBUCIÓN",
        voltages_kv: [220, 66],
        capacity: [
          { direction: "generation", voltage_kv: 66, free: 0, unit: "MW", fault_limited: true },
          { direction: "demand", voltage_kv: 66, free: 4.3, unit: "MW" },
        ],
      });
      expect(body.lines).toEqual([
        {
          kind: "line", operator: "Red Eléctrica de España", voltages_kv: [220], distance_m: 0, crosses_parcel: true,
          length_inside_m: 188,
        },
        { kind: "cable", voltages_kv: [66], distance_m: 27, crosses_parcel: false },
      ]);
      expect(body).toMatchObject({ radius_m: 15000, notice: CREDITS.notice, attribution: CREDITS.attribution });
    });

    it("says so when no substation has capacity in one direction", async () => {
      const { body } = await answer("get_electricity_grid", parcel, GRID);

      expect(body.nearest_with_free_capacity.generation).toBeNull();
      expect(body.nearest_with_free_capacity.demand).toMatchObject({
        name: "MAGALLON", capacity: [{ direction: "demand", voltage_kv: 66, free: 4.3, unit: "MW" }],
      });
    });

    it("says nothing about free capacity where it is not published", async () => {
      const silent = {
        ...GRID, capacityPublished: false, nearestWithFreeCapacity: { generation: null, demand: null },
      };

      const { body } = await answer("get_electricity_grid", parcel, silent);

      expect(body.capacity_published).toBe(false);
      expect(body).not.toHaveProperty("nearest_with_free_capacity");
    });

    it("sends the radius, the capacity and the limit", async () => {
      const wanted = { ...parcel, country: "ES", radius_m: 30000, min_free_capacity_mw: 0, limit: 3 };

      const { url } = await answer("get_electricity_grid", wanted, GRID);

      expect(Object.fromEntries(url.searchParams)).toEqual({
        country: "ES", radius: "30000", minFreeCapacity: "0", limit: "3",
      });
    });

    it.each([
      ["a radius over 50 km", { radius_m: 50001 }],
      ["more than ten results", { limit: 11 }],
      ["a negative capacity", { min_free_capacity_mw: -1 }],
      ["Scotland", { country: "UK" }],
    ])("refuses %s before calling", async (_case, args) => {
      await expectRefused("get_electricity_grid", { ...parcel, ...args });
    });
  });

  describe("get_eudr_plot", () => {
    const plot = { reference: "33529000CO0004", country: "FR" };

    it("maps the forest screening and gives the file", async () => {
      const { body, url } = await answer("get_eudr_plot", plot, EUDR_PLOT);

      expect(url.pathname).toBe("/v1/parcels/33529000CO0004/eudr");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "FR" });
      expect(body).toMatchObject({
        area_ha: 22.4695,
        official_area_ha: 22.464,
        area_check: "matches",
        forest: {
          signal: "tree_loss_detected",
          tree_cover_2020: { area_ha: 22.4695, percent: 100 },
          tree_loss_since_2021: {
            area_ha: 22.4695, by_year: [{ year: 2022, area_ha: 6.6698 }, { year: 2023, area_ha: 11.1528 }],
          },
          last_year: 2025,
        },
        polygons: 1,
        points: 32,
        crossings_fixed: false,
        geolocation: EUDR_PLOT.geolocation,
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
    });

    it("writes the producer and the place in the file", async () => {
      const named = {
        ...plot, geometry: "point", producer_name: "Office national des forêts", production_place: "La Teste-de-Buch",
      };

      const { url } = await answer("get_eudr_plot", named, EUDR_PLOT);

      expect(Object.fromEntries(url.searchParams)).toEqual({
        country: "FR",
        geometry: "point",
        producerName: "Office national des forêts",
        productionPlace: "La Teste-de-Buch",
      });
    });

    it("leaves out a file of more than a hundred points, and says how to get it", async () => {
      const detailed = { ...EUDR_PLOT, shape: { ...EUDR_PLOT.shape, points: 101 } };

      const { body } = await answer("get_eudr_plot", plot, detailed);

      expect(body.geolocation).toBeUndefined();
      expect(body.geolocation_left_out).toContain("101 points");
      expect(body.geolocation_left_out).toContain("full_geolocation=true");
      expect(body.forest.signal).toBe("tree_loss_detected");
    });

    it("gives the whole file when asked", async () => {
      const detailed = { ...EUDR_PLOT, shape: { ...EUDR_PLOT.shape, points: 101 } };

      const { body, url } = await answer("get_eudr_plot", { ...plot, full_geolocation: true }, detailed);

      expect(url.searchParams.has("full_geolocation")).toBe(false);
      expect(body.geolocation).toEqual(EUDR_PLOT.geolocation);
      expect(body.geolocation_left_out).toBeUndefined();
    });

    it.each([
      ["no country, which goes in the file", { country: undefined }],
      ["a producer name of more than 150 characters", { producer_name: "x".repeat(151) }],
      ["an empty place name", { production_place: "" }],
    ])("refuses %s before calling", async (_case, args) => {
      await expectRefused("get_eudr_plot", { ...plot, ...args });
    });
  });

  describe("get_land_value", () => {
    it("maps the official values of a German parcel", async () => {
      const { body, url } = await answer("get_land_value", { reference: "12050102300744", country: "DE" }, LAND_VALUE);

      expect(url.pathname).toBe("/v1/parcels/12050102300744/land-value");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "DE" });
      expect(body).toMatchObject({ area_m2: 465, currency: "EUR", notice: CREDITS.notice });
      expect(body.official_values).toEqual([{
        price_per_m2: 850,
        date: "2026-01-01",
        share_pct: 92,
        area_m2: 426,
        development: "building_land",
        uses: ["residential"],
        official_use: "W",
        development_charges: "none_due",
        standard_plot: { floor_area_ratio: "1.4" },
        zone: "00401005",
        zone_name: "Potsdam, Breite Straße",
        municipality: "Potsdam",
      }]);
      expect(body.farmland).toBeUndefined();
    });

    it("maps the average price and rent of farmland by point", async () => {
      const point = { latitude: 52.476123, longitude: 4.809194, country: "NL" };

      const { body, url } = await answer("get_land_value", point, FARMLAND_VALUE);

      expect(url.pathname).toBe("/v1/search/land-value");
      expect(Object.fromEntries(url.searchParams)).toEqual({ lat: "52.476123", lng: "4.809194", country: "NL" });
      expect(body.farmland).toEqual({
        region: "Noord-Holland",
        prices: [{ land_type: "arable_land", price_per_ha: 100000, price_per_m2: 10, year: 2024, level: "region" }],
        rents: [{ land_type: "arable_land", rent_per_ha_per_year: 900, year: 2024, level: "large_region" }],
      });
      expect(body.official_values).toEqual([]);
    });

    it("lists ten values and counts the rest", async () => {
      const zoned = { ...LAND_VALUE, officialValues: repeat(LAND_VALUE.officialValues[0], 11) };

      const { body } = await answer("get_land_value", { reference: "R", country: "DE" }, zoned);

      expect(body.official_values).toHaveLength(10);
      expect(body.official_values_left_out).toBe(1);
    });

    it("refuses a country without official prices", async () => {
      await expectRefused("get_land_value", { reference: "R", country: "CH" });
    });
  });

  describe("get_nearby_sales", () => {
    const parcel = { reference: "33529000CO0004", country: "FR" };

    it("gives the prices by kind of property and year, and how often the parcel was sold", async () => {
      const { body, url } = await answer("get_nearby_sales", parcel, INVENTED_SALES);

      expect(url.pathname).toBe("/v1/parcels/33529000CO0004/sales");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "FR", limit: "1" });
      expect(body).toMatchObject({
        radius_m: 1000,
        currency: "EUR",
        sales_around: 12,
        sold_here: { sales: 2, latest: "2025-06-12" },
        coverage: { from: "2021-07-01", to: "2026-06-30", published: "2026-10-20" },
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
      expect(body.statistics[0]).toMatchObject({
        property_type: "house",
        area_basis: "built",
        sales: 10,
        median_price: 305000,
        median_price_per_m2: 2950,
        lower_quartile_price_per_m2: 2600,
        upper_quartile_price_per_m2: 3300,
      });
      expect(body.statistics[0].years[1]).toMatchObject({ year: "2025", sales: 6, median_price: 310000 });
    });

    it("never passes on a single sale, its address or its price", async () => {
      const { body, text } = await answer("get_nearby_sales", parcel, INVENTED_SALES);

      for (const leaked of ["312345", "277111", "288222", "12 RUE DE L EXEMPLE", "33529000CO0001", "fr-invented"]) {
        expect(text).not.toContain(leaked);
      }
      expect(body).not.toHaveProperty("nearby");
      expect(body).not.toHaveProperty("next_cursor");
    });

    it("gives no price of a group or a year with fewer than five sales", async () => {
      const { body, text } = await answer("get_nearby_sales", parcel, INVENTED_SALES);

      expect(body.statistics[0].years[0]).toEqual({ year: "2024", sales: 4 });
      expect(body.statistics[1]).toEqual({
        property_type: "land", land_use: "forest", area_basis: "land", sales: 1, years: [{ year: "2024", sales: 1 }],
      });
      expect(text).not.toContain("298444");
      expect(text).not.toContain("9111");
    });

    it("sends every filter by point", async () => {
      const { reference: _reference, soldHere: _soldHere, ...around } = INVENTED_SALES;

      const { body, url } = await answer("get_nearby_sales", {
        latitude: 52.2297,
        longitude: 21.0122,
        country: "PL",
        radius_m: 500,
        property_types: ["apartment", "house"],
        land_uses: ["building_land", "farmland"],
        market: "new",
        from: "2024",
        to: "2025-12-31",
        min_built_area_m2: 40,
        max_built_area_m2: 90,
        min_land_area_m2: 0,
        max_land_area_m2: 1000,
      }, around);

      expect(url.pathname).toBe("/v1/search/sales");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        lat: "52.2297",
        lng: "21.0122",
        country: "PL",
        radius: "500",
        propertyType: "apartment,house",
        landUse: "building_land,farmland",
        market: "new",
        from: "2024",
        to: "2025-12-31",
        minBuiltArea: "40",
        maxBuiltArea: "90",
        minLandArea: "0",
        maxLandArea: "1000",
        limit: "1",
      });
      expect(body).not.toHaveProperty("sold_here");
    });

    it("lists ten groups and counts the rest", async () => {
      const mixed = { ...INVENTED_SALES, statistics: repeat(INVENTED_SALES.statistics[0], 14) };

      const { body } = await answer("get_nearby_sales", parcel, mixed);

      expect(body.statistics).toHaveLength(10);
      expect(body.statistics_left_out).toBe(4);
    });

    it.each([
      ["a country without open sales", { country: "ES" }],
      ["a circle of more than 5 km", { radius_m: 5001 }],
      ["an unknown kind of property", { property_types: ["castle"] }],
      ["a date that is not a year or a day", { from: "2024-06" }],
      ["a filter that does not exist", { max_price: 200000 }],
    ])("refuses %s before calling", async (_case, args) => {
      await expectRefused("get_nearby_sales", { ...parcel, ...args });
    });
  });

  describe("get_parcel_companies", () => {
    const parcel = { reference: "33529000CO0025" };

    it("maps who holds a French parcel", async () => {
      const { body, url } = await answer("get_parcel_companies", parcel, PARCEL_COMPANIES);

      expect(url.pathname).toBe("/v1/parcels/33529000CO0025/companies");
      expect(Object.fromEntries(url.searchParams)).toEqual({ country: "FR" });
      expect(body).toMatchObject({
        reference: "33529000CO0025",
        companies: [{
          name: "COMMUNE DE LA TESTE DE BUCH", siren: "213305295", legal_form: "COM", type: "municipality",
          rights: ["owner"],
        }],
        data_date: "2026-01-01",
        notice: CREDITS.notice,
        attribution: CREDITS.attribution,
      });
      expect(body.companies_left_out).toBeUndefined();
    });

    it("lists twenty companies and counts the rest", async () => {
      const shared = { ...PARCEL_COMPANIES, companies: repeat(PARCEL_COMPANIES.companies[0], 25) };

      const { body } = await answer("get_parcel_companies", parcel, shared);

      expect(body.companies).toHaveLength(20);
      expect(body.companies_left_out).toBe(5);
    });

    it("keeps the notice when no company holds the parcel", async () => {
      const { body } = await answer("get_parcel_companies", parcel, { ...PARCEL_COMPANIES, companies: [] });

      expect(body).toMatchObject({ companies: [], notice: CREDITS.notice });
    });
  });

  describe("a parcel or a point", () => {
    const TOOLS = [
      ["get_planning", {}],
      ["get_past_weather", { date: "2025-07-03" }],
      ["get_land_value", {}],
      ["get_nearby_sales", {}],
    ] as const;

    it.each(TOOLS)("%s needs one of them", async (name, args) => {
      await expectRefused(name, args, "MCP_001");
    });

    it.each(TOOLS)("%s refuses half a point", async (name, args) => {
      await expectRefused(name, { ...args, latitude: 48.86, country: "FR" }, "MCP_003");
    });

    it.each(TOOLS)("%s asks for the country of a point", async (name, args) => {
      await expectRefused(name, { ...args, latitude: 48.86, longitude: 2.33 }, "MCP_005");
    });

    it("sends the weather of a Scottish reference back to the coordinates", async () => {
      await expectRefused("get_past_weather", { reference: "R", country: "UK", date: "2025-07-03" }, "MCP_002");
    });
  });
});
