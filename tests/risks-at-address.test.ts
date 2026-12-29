import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CLOSEST_ADDRESSES, RISKS_AT_ADDRESS } from "./fixtures.js";
import { connectClient, installFetchMock, jsonResponse, lastRequest, toolJson, toolText } from "./helpers.js";

const ADDRESS = "Calle Gloria 51, Santa Cruz de Mudela";
const MONTH_END = "2027-01-01T00:00:00Z";

describe("get_risks_at_address", () => {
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

  const call = (args: Record<string, unknown>) => client.callTool({ name: "get_risks_at_address", arguments: args });

  async function refusal(status: number, code: string, message: string, details?: unknown): Promise<string> {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: false, code, message, details }, status));
    const result = await call({ address: ADDRESS });
    expect(result.isError).toBe(true);
    return toolText(result);
  }

  it("gives the parcel, the level of each risk and the credit", async () => {
    const headers = { "X-Quota-Tier": "startup", "X-Quota-Remaining": "14999" };
    const body = JSON.stringify({ success: true, data: RISKS_AT_ADDRESS });
    fetchMock.mockResolvedValueOnce(new Response(body, { headers }));

    const result = await call({ address: ADDRESS, country: "ES" });

    const { url, method } = lastRequest(fetchMock);
    expect(method).toBe("GET");
    expect(url.pathname).toBe("/v1/search/risks");
    expect(Object.fromEntries(url.searchParams)).toEqual({ address: ADDRESS, country: "ES" });
    expect(toolJson(result)).toEqual({
      reference: "9872023VH5797S",
      country: "ES",
      address: "CALLE GLORIA 51",
      risks: [
        { risk: "flood", level: "none", summary: "The parcel is outside the mapped flood zones." },
        { risk: "heat", level: "high", summary: "Very hot days are frequent here." },
      ],
      attribution: "Source: Catastro GPS",
      quota: { remaining: 14999, plan: "startup" },
    });
  });

  it("leaves the country to the API when it is not given", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: RISKS_AT_ADDRESS }));

    await call({ address: ADDRESS });

    expect(Object.fromEntries(lastRequest(fetchMock).url.searchParams)).toEqual({ address: ADDRESS });
  });

  it("brings the closest addresses when no parcel has that number", async () => {
    const text = await refusal(404, "NOT_FOUND", "No parcel was found at this exact address. Not charged.", {
      similarAddresses: CLOSEST_ADDRESSES,
    });

    expect(text).toMatch(/^NOT_FOUND: Nothing found/);
    expect(text).toContain("Not charged.");
    expect(text).toContain("CALLE GLORIA 49");
    expect(text).toContain("9872024VH5797S");
  });

  it("explains a country without address search", async () => {
    const text = await refusal(422, "CNV_COVERAGE", "Addresses cannot be searched in this country. Not charged.");

    expect(text).toMatch(/^CNV_COVERAGE: That reference, address or point is in a country that is not covered yet/);
    expect(text).toContain("Not charged.");
  });

  it("explains a 401", async () => {
    expect(await refusal(401, "KEY_AUTH_002", "Invalid API key")).toMatch(/^KEY_AUTH_002: Unknown API key/);
  });

  it("passes on the plan a 403 asks for, and tells not to call again", async () => {
    const sentence = "This needs the Startup plan or a higher one: Report layers.";

    const text = await refusal(403, "KEY_PLAN_001", sentence);

    expect(text).toContain(`KEY_PLAN_001: ${sentence}`);
    expect(text).toContain("Do not call it again with this key");
  });

  it("does not take the parcels of the month for too many requests", async () => {
    const sentence = "Your plan covers report layers for 2000 different parcels a month and that limit is reached.";
    const headers = { "Content-Type": "application/json", "X-Quota-Reset": MONTH_END };
    const body = JSON.stringify({ success: false, code: "KEY_LAYER_001", message: sentence });
    fetchMock.mockResolvedValueOnce(new Response(body, { status: 429, headers }));

    const text = toolText(await call({ address: ADDRESS }));

    expect(text).toBe(`KEY_LAYER_001: ${sentence} Quota resets at ${MONTH_END}.`);
  });

  it.each([
    [400, "VALIDATION_ERROR", /^VALIDATION_ERROR: Invalid input/],
    [429, "KEY_AUTH_004", /^KEY_AUTH_004: Monthly quota used up/],
    [429, "KEY_RATE_002", /^KEY_RATE_002: Per-minute limit of your plan reached/],
    [503, "LYR_503", /^LYR_503: .*failed calls are not charged/],
  ])("explains a %i %s", async (status, code, explanation) => {
    expect(await refusal(status, code, "Raw sentence.")).toMatch(explanation);
  });

  it.each([
    ["no address", { country: "ES" }],
    ["an address that is too short", { address: "A" }],
    ["an address that is too long", { address: "a".repeat(201) }],
    ["a country without address search", { address: ADDRESS, country: "SE" }],
    ["a country whose licence does not cover the API", { address: ADDRESS, country: "CH" }],
    ["an argument that does not exist", { address: ADDRESS, year: 2050 }],
  ])("refuses %s before calling", async (_case, args) => {
    const result = await call(args);

    expect(result.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says its plan, its cost and that it is not about the future climate", async () => {
    const { tools } = await client.listTools();
    const description = tools.find(({ name }) => name === "get_risks_at_address")?.description ?? "";

    expect(description).toContain("From the Startup plan");
    expect(description).toContain("Costs 1 unit");
    expect(description).toContain("24 countries");
    expect(description).toContain("not climate scenarios for the future");
    expect(description).not.toMatch(/taxonomy/i);
  });
});
