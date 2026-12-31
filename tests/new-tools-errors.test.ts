import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { FOUND_PARCELS, PARCEL_COUNT } from "./fixtures.js";
import { connectClient, installFetchMock, jsonResponse, toolText } from "./helpers.js";

const PLANS_URL = "https://parcelgps.com/developers#plans";

type NewTool = {
  name: string;
  args: Record<string, unknown>;
  badInput: string;
  notCovered: string;
  sourceDown: string;
  plan: "Developer" | "Startup" | "Growth";
};

const PARCEL = { reference: "R", country: "FR" };

const TOOLS: NewTool[] = [
  { name: "get_buildings", args: PARCEL, badInput: "BLD_001", notCovered: "BLD_002", sourceDown: "BLD_500",
    plan: "Startup" },
  { name: "get_planning", args: PARCEL, badInput: "PLN_001", notCovered: "PLN_003", sourceDown: "PLN_500",
    plan: "Startup" },
  { name: "get_energy_certificates", args: PARCEL, badInput: "NRG_001", notCovered: "NRG_002", sourceDown: "NRG_500",
    plan: "Startup" },
  { name: "get_past_weather", args: { ...PARCEL, date: "2025-07-03" }, badInput: "WTH_004", notCovered: "WTH_003",
    sourceDown: "WTH_500", plan: "Startup" },
  { name: "get_building_permits", args: PARCEL, badInput: "PRM_001", notCovered: "PRM_003", sourceDown: "PRM_500",
    plan: "Growth" },
  { name: "get_crop_history", args: PARCEL, badInput: "CRH_002", notCovered: "CRH_003", sourceDown: "CRH_500",
    plan: "Growth" },
  { name: "get_declared_crops", args: PARCEL, badInput: "FLD_001", notCovered: "FLD_003", sourceDown: "FLD_500",
    plan: "Growth" },
  { name: "get_electricity_grid", args: PARCEL, badInput: "GRD_001", notCovered: "GRD_003", sourceDown: "GRD_500",
    plan: "Growth" },
  { name: "get_eudr_plot", args: PARCEL, badInput: "EUD_002", notCovered: "EUD_003", sourceDown: "EUD_500",
    plan: "Growth" },
  { name: "get_land_value", args: PARCEL, badInput: "LVL_001", notCovered: "LVL_003", sourceDown: "LVL_500",
    plan: "Developer" },
  { name: "get_nearby_sales", args: PARCEL, badInput: "SAL_002", notCovered: "SAL_005", sourceDown: "SAL_500",
    plan: "Developer" },
  { name: "get_parcel_companies", args: { reference: "R" }, badInput: "CMP_001", notCovered: "CMP_003",
    sourceDown: "CMP_500", plan: "Growth" },
  { name: "search_parcels", args: { region: "Jaén" }, badInput: "FND_004", notCovered: "FND_003",
    sourceDown: "FND_500", plan: "Growth" },
  { name: "search_fields", args: { country: "ES", latitude: 42.46, longitude: -2.45 }, badInput: "FLD_001",
    notCovered: "FLD_003", sourceDown: "FLD_500", plan: "Growth" },
  { name: "search_area", args: { country: "ES", latitude: 40.2, longitude: -5.1, radius_m: 60 }, badInput: "ARA_001",
    notCovered: "ARA_002", sourceDown: "ARA_500", plan: "Growth" },
];

describe("errors of the tools of the paid plans", () => {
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

  async function refusal(tool: NewTool, response: Response): Promise<string> {
    fetchMock.mockResolvedValue(response);
    const result = await client.callTool({ name: tool.name, arguments: tool.args });
    expect(result.isError).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return toolText(result);
  }

  function errorBody(code: string, message: string, details?: unknown) {
    return { success: false, code, message, details };
  }

  describe.each(TOOLS)("$name", (tool) => {
    it("passes on a 400 with the valid options", async () => {
      const body = errorBody(tool.badInput, "Unknown value.", { options: ["first", "second"] });

      const text = await refusal(tool, jsonResponse(body, 400));

      expect(text).toContain(`${tool.badInput}: Unknown value.`);
      expect(text).toContain("second");
    });

    it("explains a 401", async () => {
      const text = await refusal(tool, jsonResponse(errorBody("KEY_AUTH_002", "Invalid API key"), 401));

      expect(text).toMatch(/^KEY_AUTH_002: Unknown API key/);
    });

    it("passes on the plan a 403 asks for, and tells not to call again", async () => {
      const sentence = `This needs the ${tool.plan} plan or a higher one: This function. See ${PLANS_URL}`;

      const text = await refusal(tool, jsonResponse(errorBody("KEY_PLAN_001", sentence), 403));

      expect(text).toContain(`KEY_PLAN_001: ${sentence}`);
      expect(text).toContain("Nothing was charged");
      expect(text).toContain("Do not call it again with this key");
      expect(text).not.toContain("invalid API key");
    });

    it("explains a 404", async () => {
      const body = errorBody("NOT_FOUND", "No parcel was found for this reference.");

      const text = await refusal(tool, jsonResponse(body, 404));

      expect(text).toMatch(/^NOT_FOUND: Nothing found/);
    });

    it("passes on a 422", async () => {
      const text = await refusal(tool, jsonResponse(errorBody(tool.notCovered, "Not covered yet."), 422));

      expect(text).toBe(`${tool.notCovered}: Not covered yet.`);
    });

    it("explains a used-up quota", async () => {
      const body = errorBody("KEY_AUTH_004", "Monthly quota used up (25/25).");

      const text = await refusal(tool, jsonResponse(body, 429));

      expect(text).toMatch(/^KEY_AUTH_004: Monthly quota used up/);
      expect(text).toContain("parcelgps.com/developers");
    });

    it("explains too many calls per minute", async () => {
      const text = await refusal(tool, jsonResponse(errorBody("KEY_RATE_002", "Too many requests."), 429));

      expect(text).toMatch(/^KEY_RATE_002: Per-minute limit of your plan reached/);
    });

    it("explains a source that is down", async () => {
      const text = await refusal(tool, jsonResponse(errorBody(tool.sourceDown, "Temporarily unavailable."), 503));

      expect(text).toContain(`${tool.sourceDown}: `);
      expect(text).toContain("failed calls are not charged");
      expect(text).toContain("Temporarily unavailable.");
    });

    it("says in its description the plan it needs and what it costs", async () => {
      const { tools } = await client.listTools();
      const description = tools.find(({ name }) => name === tool.name)?.description ?? "";

      expect(description).toContain(`From the ${tool.plan} plan`);
      expect(description).toContain(tool.plan === "Developer" ? "KEY_PLAN_001" : "10 free tries");
      expect(description).toMatch(/Costs \d+ units?/);
    });
  });

  it("passes on the refusal of the list when the count went through", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ success: true, data: PARCEL_COUNT }))
      .mockResolvedValueOnce(jsonResponse(errorBody("KEY_AUTH_004", "Each parcel found costs 5 units."), 429));

    const result = await client.callTool({ name: "search_parcels", arguments: { region: "Zaragoza" } });

    expect(result.isError).toBe(true);
    expect(toolText(result)).toContain("Each parcel found costs 5 units.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives the quota left next to the data", async () => {
    const headers = { "X-Quota-Tier": "pro", "X-Quota-Limit": "15000", "X-Quota-Remaining": "14994" };
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ success: true, data: PARCEL_COUNT }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: FOUND_PARCELS }), { headers }));

    const result = await client.callTool({ name: "search_parcels", arguments: { region: "Zaragoza" } });

    expect(JSON.parse(toolText(result)).quota).toEqual({ remaining: 14994, limit: 15000, plan: "pro" });
  });
});
