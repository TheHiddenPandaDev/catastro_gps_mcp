import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CatastroGPSClient, CatastroGPSApiError, readQuota } from "../src/client/catastrogps-api.js";
import { quotaSummary } from "../src/tools/shared.js";
import { USER_AGENT } from "../src/version.js";
import { TEST_CONFIG, installFetchMock, jsonResponse, lastRequest } from "./helpers.js";

type NewCall = [string, (client: CatastroGPSClient) => Promise<unknown>, string, Record<string, string>];

const POINT = { lat: 52.39, lng: 13.04, country: "DE" };
const POINT_PARAMS = { lat: "52.39", lng: "13.04", country: "DE" };

const NEW_CALLS: NewCall[] = [
  ["getBuildings", (c) => c.getBuildings("A/1", "NL", "polygon"), "/v1/parcels/A%2F1/buildings",
    { country: "NL", geometry: "polygon" }],
  ["getEnergy", (c) => c.getEnergy("R", "ES"), "/v1/parcels/R/energy", { country: "ES" }],
  ["getGrid", (c) => c.getGrid("R", { country: "ES", radius: 5000, minFreeCapacity: 2.5, limit: 3 }),
    "/v1/parcels/R/grid", { country: "ES", radius: "5000", minFreeCapacity: "2.5", limit: "3" }],
  ["getEudrPlot", (c) => c.getEudrPlot("R", { country: "FR", geometry: "point", producerName: "ONF" }),
    "/v1/parcels/R/eudr", { country: "FR", geometry: "point", producerName: "ONF" }],
  ["getParcelCompanies", (c) => c.getParcelCompanies("R"), "/v1/parcels/R/companies", { country: "FR" }],
  ["getPlanning by reference", (c) => c.getPlanning({ reference: "A/1", country: "FR" }),
    "/v1/parcels/A%2F1/planning", { country: "FR" }],
  ["getPlanning by point", (c) => c.getPlanning(POINT), "/v1/search/planning", POINT_PARAMS],
  ["getLandValue by reference", (c) => c.getLandValue({ reference: "R" }), "/v1/parcels/R/land-value", {}],
  ["getLandValue by point", (c) => c.getLandValue(POINT), "/v1/search/land-value", POINT_PARAMS],
  ["getCropHistory", (c) => c.getCropHistory("R", { country: "FR", from: 2020, to: 2025, lang: "fr" }),
    "/v1/parcels/R/crop-history", { country: "FR", from: "2020", to: "2025", lang: "fr" }],
  ["getDeclaredCrops", (c) => c.getDeclaredCrops("A/1", { country: "AT", lang: "es" }),
    "/v1/parcels/A%2F1/declared-crops", { country: "AT", lang: "es" }],
  ["getWeather by reference", (c) => c.getWeather({ reference: "R" }, { date: "2025-07-03" }),
    "/v1/parcels/R/weather", { date: "2025-07-03" }],
  ["getWeather by point", (c) => c.getWeather(POINT, { from: "2025-07-01", to: "2025-07-31" }),
    "/v1/search/weather", { ...POINT_PARAMS, from: "2025-07-01", to: "2025-07-31" }],
  ["getBuildingPermits by reference", (c) => c.getBuildingPermits({ reference: "R", country: "FR" },
    { type: ["building_permit", "demolition_permit"], companiesOnly: true }),
    "/v1/parcels/R/building-permits", { country: "FR", type: "building_permit,demolition_permit", companiesOnly: "true" }],
  ["getBuildingPermits by point", (c) => c.getBuildingPermits({ lat: 43.6, lng: 3.9, country: "FR" }, { radius: 500 }),
    "/v1/search/building-permits", { lat: "43.6", lng: "3.9", country: "FR", radius: "500" }],
  ["getSales by reference", (c) => c.getSales({ reference: "R", country: "FR" }, { propertyType: ["house", "land"] }),
    "/v1/parcels/R/sales", { country: "FR", propertyType: "house,land" }],
  ["getSales by point", (c) => c.getSales(POINT, { radius: 500 }), "/v1/search/sales",
    { ...POINT_PARAMS, radius: "500" }],
  ["countParcels", (c) => c.countParcels({ region: "Jaén", crop: ["olive"], minCropAreaHa: 5 }),
    "/v1/search/parcels/count", { region: "Jaén", crop: "olive", minCropAreaHa: "5" }],
  ["searchParcels", (c) => c.searchParcels({ region: "Jaén", built: false }, { limit: 2, cursor: "NEXT" }),
    "/v1/search/parcels", { region: "Jaén", built: "false", limit: "2", cursor: "NEXT" }],
  ["searchFields", (c) => c.searchFields({ country: "ES", bbox: [-3, 42, -2, 43], limit: 0 }), "/v1/search/fields",
    { country: "ES", bbox: "-3,42,-2,43", limit: "0" }],
  ["searchArea", (c) => c.searchArea({ country: "ES", polygon: [-5, 40, -5, 41, -4, 41], geometry: "none" }),
    "/v1/search/area", { country: "ES", polygon: "-5,40,-5,41,-4,41", geometry: "none" }],
];

describe("CatastroGPSClient", () => {
  let fetchMock: ReturnType<typeof installFetchMock>;
  let client: CatastroGPSClient;

  beforeEach(() => {
    fetchMock = installFetchMock();
    client = new CatastroGPSClient(TEST_CONFIG);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the API key and the versioned user agent on every call", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.getParcelByReference("9872023VH5797S0001WX");

    const req = lastRequest(fetchMock);
    expect(req.headers["X-API-Key"]).toBe(TEST_CONFIG.apiKey);
    expect(req.headers["User-Agent"]).toBe(USER_AGENT);
  });

  it("looks up a reference without forcing a country so the API can detect it", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.getParcelByReference("9872023VH5797S0001WX");

    const req = lastRequest(fetchMock);
    expect(req.method).toBe("GET");
    expect(req.url.pathname).toBe("/v1/parcels/9872023VH5797S0001WX");
    expect(req.url.searchParams.has("country")).toBe(false);
  });

  it("encodes references with slashes and spaces", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.getParcelByReference("146510_8.0502.1 / 3", "PL");

    const req = lastRequest(fetchMock);
    expect(req.url.pathname).toBe("/v1/parcels/146510_8.0502.1%20%2F%203");
    expect(req.url.searchParams.get("country")).toBe("PL");
  });

  it("uses the GET coordinates endpoint that covers every wired country", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.getParcelByCoordinates(52.23, 21.012, "PL");

    const req = lastRequest(fetchMock);
    expect(req.method).toBe("GET");
    expect(req.url.pathname).toBe("/v1/search/coordinates");
    expect(req.url.searchParams.get("lat")).toBe("52.23");
    expect(req.url.searchParams.get("lng")).toBe("21.012");
    expect(req.url.searchParams.get("country")).toBe("PL");
  });

  it("asks the address candidates endpoint with country and limit", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { candidatos: [] } }));
    await client.searchAddressCandidates("8 boulevard du Port, Amiens", "FR", 3);

    const req = lastRequest(fetchMock);
    expect(req.method).toBe("GET");
    expect(req.url.pathname).toBe("/v1/search/address/candidates");
    expect(req.url.searchParams.get("q")).toBe("8 boulevard du Port, Amiens");
    expect(req.url.searchParams.get("country")).toBe("FR");
    expect(req.url.searchParams.get("limit")).toBe("3");
    expect(req.body).toBeUndefined();
  });

  it("pages units with country and cursor", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { unidades: [] } }));
    await client.getUnits("020-3-657", "PV", "N0714723L");

    const req = lastRequest(fetchMock);
    expect(req.url.pathname).toBe("/v1/parcels/020-3-657/units");
    expect(req.url.searchParams.get("country")).toBe("PV");
    expect(req.url.searchParams.get("cursor")).toBe("N0714723L");
  });

  it("resolves free text with an optional hint", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { input: "x", candidates: [], ambiguous: false } }));
    await client.resolve("05102200100005", "DE");

    const req = lastRequest(fetchMock);
    expect(req.url.pathname).toBe("/v1/resolve");
    expect(req.url.searchParams.get("q")).toBe("05102200100005");
    expect(req.url.searchParams.get("hint")).toBe("DE");
  });

  it.each([
    ["getTerrain", "/terrain"],
    ["getGroundMotion", "/ground-motion"],
  ] as const)("%s sends the parcel point when given", async (method, suffix) => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client[method]("BE1", "BE", { lat: 50.848139, lng: 4.353613 });

    const req = lastRequest(fetchMock);
    expect(req.url.pathname).toBe(`/v1/parcels/BE1${suffix}`);
    expect(req.url.searchParams.get("lat")).toBe("50.848139");
    expect(req.url.searchParams.get("lng")).toBe("4.353613");
    expect(req.url.searchParams.get("country")).toBe("BE");
  });

  it.each([
    ["getPolygon", "/polygon"],
    ["getSolarPotential", "/solar"],
    ["getAgriculture", "/agriculture"],
    ["getMarketData", "/market"],
    ["getInvestmentScore", "/score"],
    ["getValueHistory", "/value-history"],
  ] as const)("%s calls the real backend path %s", async (method, suffix) => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client[method]("REF1", "ES");

    expect(lastRequest(fetchMock).url.pathname).toBe(`/v1/parcels/REF1${suffix}`);
  });

  it.each(NEW_CALLS)("%s asks its own path with its parameters", async (_name, request, path, params) => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { attribution: "© Source" } }));

    const answer = await request(client);

    const { method, url, body } = lastRequest(fetchMock);
    expect(method).toBe("GET");
    expect(url.pathname).toBe(path);
    expect(Object.fromEntries(url.searchParams)).toEqual(params);
    expect(body).toBeUndefined();
    expect(answer).toEqual({ success: true, data: { attribution: "© Source" } });
  });

  it("leaves out empty texts and lists", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.searchParcels({ region: "Jaén", municipality: "", mainUse: [] });

    expect(Object.fromEntries(lastRequest(fetchMock).url.searchParams)).toEqual({ region: "Jaén" });
  });

  it("sends compare requests in the v1 English shape", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await client.compareParcels([
      { reference: "A", country: "ES" },
      { reference: "B", country: "FR" },
    ]);

    const req = lastRequest(fetchMock);
    expect(req.url.pathname).toBe("/v1/parcels/compare");
    expect(req.body).toEqual({
      parcels: [
        { reference: "A", country: "ES" },
        { reference: "B", country: "FR" },
      ],
    });
  });

  it("turns API errors into typed errors that keep the code, status and details", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          code: "CNV_AMBIGUOUS",
          message: "This reference could belong to several countries.",
          details: { candidates: [{ country: "DE" }, { country: "PT" }] },
        },
        300,
      ),
    );

    const error = await client.getParcelByReference("05102200100005").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CatastroGPSApiError);
    expect(error).toMatchObject({ code: "CNV_AMBIGUOUS", status: 300, message: "This reference could belong to several countries." });
    expect((error as CatastroGPSApiError).details).toEqual({ candidates: [{ country: "DE" }, { country: "PT" }] });
  });

  it("keeps the details of a coverage error", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: false, code: "CNV_COVERAGE", message: "no", details: { supportedCountries: ["ES", "FR"] } }, 422),
    );

    const error = (await client.searchAddressCandidates("Storgatan 1", "SE").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.code).toBe("CNV_COVERAGE");
    expect(error.details).toEqual({ supportedCountries: ["ES", "FR"] });
  });

  it("still reads a legacy error body with error and data", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ success: false, code: "NOT_FOUND", error: "legacy text", data: { reference: "X" } }, 404),
    );

    const error = (await client.getParcelByReference("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404, message: "legacy text" });
    expect(error.details).toEqual({ reference: "X" });
  });

  it("calls only v1 paths", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ success: true, data: {} }));
    await client.getParcelByReference("R");
    await client.getUnits("R");
    await client.getPolygon("R");
    await client.getSolarPotential("R");
    await client.getAgriculture("R");
    await client.getMarketData("R");
    await client.getInvestmentScore("R");
    await client.getValueHistory("R");
    await client.getTerrain("R");
    await client.getGroundMotion("R");
    await client.getParcelByCoordinates(1, 2);
    await client.searchAddressCandidates("x");
    await client.resolve("x");
    await client.compareParcels([{ reference: "A", country: "ES" }, { reference: "B", country: "ES" }]);
    for (const [, request] of NEW_CALLS) await request(client);
    const paths = fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);
    expect(paths.every((path) => path.startsWith("/v1/"))).toBe(true);
  });

  it("falls back to an HTTP code when the error body is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("gateway down", { status: 502 }));

    const error = (await client.getPolygon("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.code).toBe("HTTP_502");
    expect(error.status).toBe(502);
  });

  it("keeps the monthly quota reset date of a 429 from X-Quota-Reset, not the per-minute limiter", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, code: "KEY_AUTH_004", error: "Monthly quota used up" }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "X-Quota-Limit": "250",
          "X-Quota-Remaining": "0",
          "X-Quota-Reset": "2026-10-01T00:00:00Z",
          "X-Quota-Tier": "free",
          "X-RateLimit-Limit": "300",
          "X-RateLimit-Remaining": "299",
          "X-RateLimit-Reset": "60",
        },
      }),
    );

    const error = (await client.getPolygon("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.resetsAt).toBe("2026-10-01T00:00:00Z");
    expect(error.quota?.remaining).toBe(0);
    expect(client.lastQuota).toEqual({
      plan: "free",
      limit: 250,
      remaining: 0,
      resetsAt: "2026-10-01T00:00:00Z",
      perMinute: { limit: 300, remaining: 299, resetSeconds: 60 },
    });
  });

  it("returns the quota of each successful response with the data", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { refCatastral: "R" } }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Quota-Limit": "5000",
          "X-Quota-Remaining": "4899",
          "X-Quota-Reset": "2026-11-01T00:00:00Z",
          "X-Quota-Tier": "developer",
          "X-RateLimit-Limit": "60",
          "X-RateLimit-Remaining": "58",
          "X-RateLimit-Reset": "41",
        },
      }),
    );

    const response = await client.getParcelByReference("R");
    expect(response.data).toEqual({ refCatastral: "R" });
    expect(response.quota).toEqual({
      plan: "developer",
      limit: 5000,
      remaining: 4899,
      resetsAt: "2026-11-01T00:00:00Z",
      perMinute: { limit: 60, remaining: 58, resetSeconds: 41 },
    });
    expect(client.lastQuota).toEqual(response.quota);
  });

  it("reads the prepaid overage balance and the per-finca cap", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: {
          "X-Quota-Limit": "15000",
          "X-Quota-Remaining": "0",
          "X-Quota-Tier": "pro",
          "X-Quota-Overage": "on",
          "X-Quota-Balance": "4.995000",
          "X-Quota-Overage-Unit-Price": "0.004000",
          "X-Quota-Overage-Remaining": "1248",
          "X-Quota-Finca-Cap": "50",
          "X-Quota-Finca-Cap-Used": "12",
        },
      }),
    );

    const response = await client.getUnits("0745901TG4304N");
    expect(response.quota?.overage).toEqual({ enabled: true, balanceEur: 4.995, unitPriceEur: 0.004, unitsLeft: 1248 });
    expect(response.quota?.fincaCap).toEqual({ cap: 50, used: 12 });
  });

  it("reads the free tries of the paid tools and shows them to the assistant", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { "X-Trials-Limit": "10", "X-Trials-Used": "4" },
      }),
    );

    const response = await client.getUnits("0745901TG4304N");
    expect(response.quota).toEqual({ freeTries: { limit: 10, used: 4 } });
    expect(quotaSummary(response.quota)).toEqual({ free_tries_used: 4, free_tries_limit: 10 });
  });

  it("does not attach a quota when the response carries no quota headers", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    const response = await client.getParcelByReference("R");
    expect(response.quota).toBeUndefined();
    expect(readQuota(new Headers({ "X-Quota-Limit": "abc" }))).toBeUndefined();
  });

  it("never reports the per-minute limiter as the monthly quota and keeps Retry-After", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, code: "KEY_RATE_002", error: "Too many requests" }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "17",
          "X-RateLimit-Limit": "10",
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": "17",
        },
      }),
    );

    const error = (await client.getPolygon("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.resetsAt).toBeUndefined();
    expect(error.retryAfterSeconds).toBe(17);
    expect(client.lastQuota).toEqual({ perMinute: { limit: 10, remaining: 0, resetSeconds: 17 } });
  });

  it("keeps the last known quota when a response carries no quota headers", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: {} }), {
          status: 200,
          headers: { "X-Quota-Limit": "250", "X-Quota-Remaining": "10", "X-Quota-Tier": "free" },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));

    await client.getParcelByReference("R");
    await client.getParcelByReference("R");
    expect(client.lastQuota).toEqual({ plan: "free", limit: 250, remaining: 10 });
  });

  it("reports timeouts as MCP_TIMEOUT", async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("aborted"), { name: "AbortError" }));

    const error = (await client.getSolarPotential("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.code).toBe("MCP_TIMEOUT");
  });

  it("reports network failures as MCP_NETWORK", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    const error = (await client.getAgriculture("X").catch((e: unknown) => e)) as CatastroGPSApiError;
    expect(error.code).toBe("MCP_NETWORK");
    expect(error.message).toContain("fetch failed");
  });

  it("strips a trailing slash from the base URL", async () => {
    const trailing = new CatastroGPSClient({ ...TEST_CONFIG, apiUrl: "https://api.example.test/" });
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));
    await trailing.getParcelByReference("R");

    expect(lastRequest(fetchMock).url.toString()).toBe("https://api.example.test/v1/parcels/R");
  });
});
