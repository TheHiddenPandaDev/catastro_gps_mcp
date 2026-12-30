import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CatastroGPSApiError } from "../src/client/catastrogps-api.js";
import { boxInput, cornersOf, onlyOne, placeFrom } from "../src/tools/place.js";
import {
  compact,
  credits,
  firstOf,
  fromPlan,
  triableFrom,
  handleToolError,
  jsonResult,
  notListed,
  quotaSummary,
  sitePoint,
} from "../src/tools/shared.js";

describe("handleToolError", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["KEY_AUTH_004", "parcelgps.com/developers"],
    ["UNAUTHORIZED", "API key"],
    ["NOT_FOUND", "country code"],
    ["CNV_AMBIGUOUS", "candidate"],
    ["SERVICE_UNAVAILABLE", "not responding"],
    ["MCP_TIMEOUT", "CATASTROGPS_TIMEOUT"],
  ])("maps %s to a helpful message", (code, fragment) => {
    const result = handleToolError(new CatastroGPSApiError(code, "raw", 400));

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain(code);
    expect(result.content[0].text).toContain(fragment);
    expect(result.content[0].text).toContain("raw");
  });

  it.each([
    [502, "having trouble"],
    [503, "not charged"],
    [429, "Slow down"],
    [401, "API key"],
  ])("explains HTTP_%s bodies the API did not write", (status, fragment) => {
    const result = handleToolError(new CatastroGPSApiError(`HTTP_${status}`, `API returned ${status}`, status));
    expect(result.content[0].text).toContain(fragment);
  });

  it("explains network failures", () => {
    const result = handleToolError(new CatastroGPSApiError("MCP_NETWORK", "Network error: ECONNREFUSED", 0));
    expect(result.content[0].text).toContain("CATASTROGPS_API_URL");
  });

  it("tells when an exhausted quota comes back", () => {
    const result = handleToolError(
      new CatastroGPSApiError("KEY_AUTH_004", "Monthly quota used up (250/250)", 429, undefined, {
        quota: { resetsAt: "2026-10-01T00:00:00Z" },
      }),
    );
    expect(result.content[0].text).toContain("Quota resets at 2026-10-01T00:00:00Z.");
  });

  it("tells to top up when the prepaid balance is empty", () => {
    const fromHeader = handleToolError(
      new CatastroGPSApiError("KEY_AUTH_004", "x", 429, undefined, { quota: { overage: { enabled: true, balanceEur: 0 } } }),
    );
    const fromMessage = handleToolError(
      new CatastroGPSApiError("KEY_AUTH_004", "Monthly quota used up (5/5) and prepaid balance empty.", 429),
    );
    for (const result of [fromHeader, fromMessage]) {
      expect(result.content[0].text).toContain("prepaid balance empty");
      expect(result.content[0].text).toContain("parcelgps.com/app/developer");
    }
  });

  it("offers prepaid overage when the quota is used up without it", () => {
    const result = handleToolError(new CatastroGPSApiError("KEY_AUTH_004", "x", 429));
    expect(result.content[0].text).toContain("prepaid overage");
    expect(result.content[0].text).not.toContain("balance empty");
  });

  it("says how long to wait on the per-minute limit", () => {
    const result = handleToolError(new CatastroGPSApiError("KEY_RATE_002", "slow", 429, undefined, { retryAfterSeconds: 12 }));
    expect(result.content[0].text).toContain("Per-minute limit");
    expect(result.content[0].text).toContain("Wait 12 seconds");
  });

  it("passes on the sentence of a plan refusal as it comes, and nothing about the quota", () => {
    const sentence = "This needs the Startup plan or a higher one: Weather. See https://parcelgps.com/developers#plans";
    const quota = { resetsAt: "2027-01-01T00:00:00Z" };
    const result = handleToolError(new CatastroGPSApiError("KEY_PLAN_001", sentence, 403, undefined, { quota }));

    expect(result.content[0].text).toBe(
      `KEY_PLAN_001: ${sentence}\n` +
        "Nothing was charged. Do not call it again with this key: it would get the same answer.",
    );
  });

  it("keeps the API message for unmapped codes", () => {
    const result = handleToolError(new CatastroGPSApiError("CNV_999", "algo raro", 400));
    expect(result.content[0].text).toBe("CNV_999: algo raro");
  });

  it("appends error details as JSON", () => {
    const result = handleToolError(new CatastroGPSApiError("NOT_FOUND", "x", 404, { parsed: true }));
    expect(result.content[0].text).toContain("\"parsed\": true");
  });

  it("never leaks unexpected error messages", () => {
    const result = handleToolError(new Error("secret stack"));
    expect(result.content[0].text).toBe("MCP_999: An unexpected error occurred. Please try again.");
  });
});

describe("compact", () => {
  it("drops empty values but keeps zero and false", () => {
    expect(compact({ a: undefined, b: null, c: "", d: 0, e: false, f: "x" })).toEqual({ d: 0, e: false, f: "x" });
  });
});

describe("jsonResult", () => {
  it("wraps a value as pretty JSON text", () => {
    expect(jsonResult({ a: 1 })).toEqual({ content: [{ type: "text", text: "{\n  \"a\": 1\n}" }] });
  });
});

describe("fromPlan", () => {
  it("names the plan and the refusal", () => {
    expect(fromPlan("Developer")).toContain("From the Developer plan");
    expect(fromPlan("Startup")).toContain("KEY_PLAN_001");
  });
});

describe("triableFrom", () => {
  it("tells the assistant that a Free account can call the tool", () => {
    expect(triableFrom("Growth")).toBe(
      "From the Growth plan. A Free account can call it too: it has 10 free tries of the paid tools in total.",
    );
  });

  it("asks to stop once the tries are spent", () => {
    const sentence = "Your 10 free tries of the paid functions are used up. Weather: from the Startup plan.";
    const result = handleToolError(new CatastroGPSApiError("KEY_TRIAL_001", sentence, 403));
    expect(result.content[0].text).toBe(
      `KEY_TRIAL_001: ${sentence}\n` +
        "Nothing was charged. Do not call it again with this key: it would get the same answer.",
    );
  });
});

describe("firstOf", () => {
  it("cuts a long list and counts the rest", () => {
    expect(firstOf([1, 2, 3], 2)).toEqual({ shown: [1, 2], leftOut: 1 });
  });

  it("says nothing about a list that fits", () => {
    expect(firstOf([1, 2], 2)).toEqual({ shown: [1, 2], leftOut: undefined });
    expect(firstOf(null, 2)).toEqual({ shown: [], leftOut: undefined });
    expect(firstOf(undefined, 2)).toEqual({ shown: [], leftOut: undefined });
  });
});

describe("notListed", () => {
  it("counts what is missing, or says nothing", () => {
    expect(notListed(24, 20)).toBe(4);
    expect(notListed(20, 20)).toBeUndefined();
    expect(notListed(0, 0)).toBeUndefined();
  });
});

describe("credits", () => {
  it("keeps the notice, the attribution and what identifies each source", () => {
    expect(credits({
      notice: "Not a certificate.",
      attribution: "© Source",
      sources: [
        { id: "S1", name: "Register", licence: "CC BY 4.0", url: "https://source.example", dataDate: "2026-12" },
        { name: "Map", basis: "community", updatedOn: "2026-11-01" },
      ],
    })).toEqual({
      notice: "Not a certificate.",
      attribution: "© Source",
      sources: [
        { name: "Register", licence: "CC BY 4.0", url: "https://source.example", data_date: "2026-12" },
        { name: "Map", basis: "community", data_date: "2026-11-01" },
      ],
    });
  });

  it("does not invent what the answer does not bring", () => {
    expect(credits({ attribution: "© Source" })).toEqual({ attribution: "© Source" });
  });
});

describe("placeFrom", () => {
  it("prefers the reference, with or without its country", () => {
    expect(placeFrom({ reference: "R", latitude: 1, longitude: 2 })).toEqual({ place: { reference: "R" } });
    expect(placeFrom({ reference: "R", country: "FR" })).toEqual({ place: { reference: "R", country: "FR" } });
  });

  it("takes a point with its country, also on the equator and the meridian", () => {
    const { place } = placeFrom({ latitude: 0, longitude: 0, country: "FR" });

    expect(place).toEqual({ lat: 0, lng: 0, country: "FR" });
  });

  it.each([
    ["MCP_001", {}],
    ["MCP_002", { reference: "R", country: "UK" }],
    ["MCP_003", { latitude: 48.86, country: "FR" }],
    ["MCP_003", { longitude: 2.33, country: "FR" }],
    ["MCP_005", { latitude: 48.86, longitude: 2.33 }],
  ])("answers %s for %j", (code, input) => {
    const { place, error } = placeFrom(input);

    expect(place).toBeUndefined();
    expect(error?.isError).toBe(true);
    expect(error?.content[0].text).toMatch(new RegExp(`^${code}: `));
  });
});

describe("boxInput", () => {
  it("needs the four sides, inside the world", () => {
    const box = { west: -3, south: 42, east: -2, north: 43 };

    expect(boxInput("Up to 100 km.").parse(box)).toEqual(box);
    expect(boxInput("Up to 100 km.").safeParse({ ...box, north: undefined }).success).toBe(false);
    expect(boxInput("Up to 100 km.").safeParse({ ...box, north: 91 }).success).toBe(false);
    expect(cornersOf(box)).toEqual([-3, 42, -2, 43]);
  });
});

describe("onlyOne", () => {
  it("gives the only candidate, or none", () => {
    expect(onlyOne(undefined, "b")).toBe("b");
    expect(onlyOne("a", "b")).toBeUndefined();
    expect(onlyOne(undefined, undefined)).toBeUndefined();
  });
});

describe("quotaSummary", () => {
  it("flattens the quota for tool results", () => {
    expect(quotaSummary({
      plan: "pro",
      limit: 15000,
      remaining: 0,
      resetsAt: "2026-11-01T00:00:00Z",
      overage: { enabled: true, balanceEur: 3.5, unitPriceEur: 0.004, unitsLeft: 875 },
      perMinute: { limit: 120, remaining: 119 },
      fincaCap: { cap: 50, used: 50 },
    })).toEqual({
      remaining: 0,
      limit: 15000,
      resets_at: "2026-11-01T00:00:00Z",
      plan: "pro",
      prepaid_overage: true,
      prepaid_balance_eur: 3.5,
      overage_units_left: 875,
      per_minute_remaining: 119,
      finca_cap: 50,
      finca_cap_used: 50,
    });
  });

  it("is undefined without data", () => {
    expect(quotaSummary(undefined)).toBeUndefined();
    expect(quotaSummary({})).toBeUndefined();
  });

  it("is attached to object results only", () => {
    expect(JSON.parse(jsonResult({ a: 1 }, { remaining: 3 }).content[0].text)).toEqual({ a: 1, quota: { remaining: 3 } });
    expect(JSON.parse(jsonResult([1], { remaining: 3 }).content[0].text)).toEqual([1]);
  });
});

describe("sitePoint", () => {
  it("needs both coordinates or none", () => {
    expect(sitePoint(50, undefined).error?.content[0].text).toContain("MCP_003");
  });

  it("lets the reference alone through", () => {
    expect(sitePoint(undefined, undefined)).toEqual({});
  });

  it("returns the point when given", () => {
    expect(sitePoint(52.37, 4.89)).toEqual({ point: { lat: 52.37, lng: 4.89 } });
  });
});
