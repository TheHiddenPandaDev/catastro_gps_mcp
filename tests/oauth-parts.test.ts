import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lookup } from "node:dns/promises";
import type { IncomingMessage } from "node:http";
import { checkApiKey } from "../src/oauth/api-key.js";
import { DEFAULT_PUBLIC_URL, loadOAuthConfig, MIN_SECRET_BYTES } from "../src/oauth/config.js";
import { GrantLedger, REPEAT_GRACE_MS } from "../src/oauth/grant-ledger.js";
import { errorPage, escapeHtml, signInPage } from "../src/oauth/pages.js";
import { isPublicAddress, resolvesToPublicHost } from "../src/oauth/public-host.js";
import { callerAddress, RateLimiter } from "../src/oauth/rate-limiter.js";
import { isAllowedRedirectUri, redirectUriMatches } from "../src/oauth/redirect-uri.js";
import { hasPrefix, Sealer, type SealedKind } from "../src/oauth/sealer.js";
import { REMOTE_USER_AGENT } from "../src/version.js";
import { installFetchMock, jsonResponse, lastRequest, TEST_CONFIG } from "./helpers.js";

vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));

const SECRET = "test-secret-test-secret-test-secret";
const ENDPOINT = { apiUrl: TEST_CONFIG.apiUrl, timeout: TEST_CONFIG.timeout };
const START = new Date("2026-12-29T10:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ now: START, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("loadOAuthConfig", () => {
  const load = () => {
    const logs: string[] = [];
    return { config: loadOAuthConfig((msg) => logs.push(msg)), logs };
  };

  it("takes the secret and defaults to the public address", () => {
    vi.stubEnv("OAUTH_SECRET", ` ${SECRET}\n`);
    vi.stubEnv("MCP_PUBLIC_URL", "");

    expect(load()).toEqual({ config: { secret: SECRET, issuer: DEFAULT_PUBLIC_URL }, logs: [] });
  });

  it("keeps only the origin of another public address", () => {
    vi.stubEnv("OAUTH_SECRET", SECRET);
    vi.stubEnv("MCP_PUBLIC_URL", "http://localhost:3001/mcp");

    expect(load().config?.issuer).toBe("http://localhost:3001");
  });

  it.each([
    ["missing", undefined, "OAUTH_SECRET is not set"],
    ["blank", "   ", "OAUTH_SECRET is not set"],
    ["one byte short", "s".repeat(MIN_SECRET_BYTES - 1), "at least 32 bytes"],
  ])("is off when the secret is %s, and never logs it", (_label, secret, reason) => {
    vi.stubEnv("OAUTH_SECRET", secret);
    const { config, logs } = load();

    expect(config).toBeNull();
    expect(logs).toEqual([expect.stringContaining(reason)]);
    expect(logs.join()).not.toContain("sss");
  });

  it("accepts a secret of exactly the minimum", () => {
    vi.stubEnv("OAUTH_SECRET", "s".repeat(MIN_SECRET_BYTES));
    expect(load().config).not.toBeNull();
  });

  it("is off when the public address is not a URL", () => {
    vi.stubEnv("OAUTH_SECRET", SECRET);
    vi.stubEnv("MCP_PUBLIC_URL", "mcp.parcelgps.com");
    const { config, logs } = load();

    expect(config).toBeNull();
    expect(logs).toEqual([expect.stringContaining("MCP_PUBLIC_URL")]);
  });
});

describe("Sealer", () => {
  const sealer = new Sealer(SECRET);
  const payload = { redirectUris: ["https://claude.ai/api/mcp/auth_callback"] };

  it("opens what it sealed", () => {
    const token = sealer.seal("client", payload);
    expect(hasPrefix("client", token)).toBe(true);
    expect(sealer.open("client", token)).toEqual(payload);
  });

  it("hides the content and never repeats a token", () => {
    const token = sealer.seal("client", payload);
    expect(Buffer.from(token.slice(5), "base64url").toString("latin1")).not.toContain("claude.ai");
    expect(sealer.seal("client", payload)).not.toBe(token);
  });

  it("closes at the end of the lifetime", () => {
    const token = sealer.seal("client", payload, 1000);
    vi.setSystemTime(START.getTime() + 999);
    expect(sealer.open("client", token)).toEqual(payload);
    vi.setSystemTime(START.getTime() + 1000);
    expect(sealer.open("client", token)).toBeNull();
  });

  it("refuses a token changed in any part", () => {
    const token = sealer.seal("client", payload);
    const bytes = Buffer.from(token.slice(5), "base64url");
    for (const position of [0, 12, bytes.length - 17, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed[position] ^= 1;
      expect(sealer.open("client", `pgcl_${changed.toString("base64url")}`)).toBeNull();
    }
  });

  it.each(["", "pgcl_", "pgcl_AAAA", "pgcl_%%%", "pk_live_key", `pgcl_${"A".repeat(37)}`])("refuses %j", (token) => {
    expect(sealer.open("client", token)).toBeNull();
  });

  it("refuses the same bytes written in another way", () => {
    const token = sealer.seal("client", payload);
    for (const variant of [`${token}=`, `${token} `, `${token.slice(0, 20)}!${token.slice(20)}`]) {
      expect(sealer.open("client", variant)).toBeNull();
    }
  });

  it("refuses a token of another server", () => {
    expect(new Sealer(`${SECRET}-other`).open("client", sealer.seal("client", payload))).toBeNull();
  });

  it("refuses one kind of token in the place of another, also with its prefix changed", () => {
    const token = sealer.seal("client", payload);
    for (const [kind, prefix] of [["signin", "pgsi_"], ["code", "pgco_"], ["access", "pgat_"], ["refresh", "pgrt_"]]) {
      expect(sealer.open(kind as SealedKind, token)).toBeNull();
      expect(sealer.open(kind as SealedKind, prefix + token.slice(5))).toBeNull();
    }
  });
});

describe("GrantLedger", () => {
  const MEMORY_MS = 60 * 60 * 1000;
  const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

  it("lets a code through once and closes its sign-in when it comes back", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    expect(ledger.use("a", 0)).toBe(true);
    expect(ledger.use("a", 0)).toBe(false);
    expect(ledger.isRevoked("a")).toBe(true);
    expect(ledger.use("a", 1)).toBe(false);
  });

  it("moves forward with every refresh", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    expect([0, 1, 2, 3].map((step) => ledger.use("a", step))).toEqual([true, true, true, true]);
    expect(ledger.isRevoked("a")).toBe(false);
    expect(ledger.size).toBe(1);
  });

  it("forgives the same refresh repeated within the grace and closes the sign-in after it", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    ledger.use("a", 1);
    later(REPEAT_GRACE_MS);
    expect(ledger.use("a", 1)).toBe(true);
    later(1);
    expect(ledger.use("a", 1)).toBe(false);
    expect(ledger.isRevoked("a")).toBe(true);
  });

  it("closes the sign-in when an older refresh comes back, even at once", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    ledger.use("a", 1);
    ledger.use("a", 2);
    expect(ledger.use("a", 1)).toBe(false);
    expect(ledger.isRevoked("a")).toBe(true);
  });

  it("keeps sign-ins apart", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    ledger.revoke("a");
    expect(ledger.use("b", 0)).toBe(true);
    expect(ledger.isRevoked("b")).toBe(false);
  });

  it("forgets sign-ins whose tokens have all expired, and only those", () => {
    const ledger = new GrantLedger(MEMORY_MS);
    ledger.use("old", 0);
    later(MEMORY_MS);
    ledger.use("recent", 0);
    expect(ledger.size).toBe(2);
    later(REPEAT_GRACE_MS);
    ledger.use("new", 0);
    expect(ledger.size).toBe(2);
    expect(ledger.use("recent", 0)).toBe(false);
  });
});

describe("RateLimiter", () => {
  it("counts each caller apart and says how long to wait", () => {
    const limiter = new RateLimiter(2, 60_000);
    expect([limiter.secondsToWait("a"), limiter.secondsToWait("a")]).toEqual([0, 0]);
    vi.setSystemTime(START.getTime() + 15_000);
    expect(limiter.secondsToWait("a")).toBe(45);
    expect(limiter.secondsToWait("b")).toBe(0);
  });

  it("starts again with every window", () => {
    const limiter = new RateLimiter(1, 60_000);
    limiter.secondsToWait("a");
    expect(limiter.secondsToWait("a")).toBe(60);
    vi.setSystemTime(START.getTime() + 60_000);
    expect(limiter.secondsToWait("a")).toBe(0);
  });
});

describe("callerAddress", () => {
  const from = (headers: Record<string, string | string[]>, remoteAddress?: string) =>
    callerAddress({ headers, socket: { remoteAddress } } as unknown as IncomingMessage);

  it("trusts the address that Fly gives, then the socket", () => {
    expect(from({ "fly-client-ip": "198.51.100.7" }, "10.0.0.1")).toBe("198.51.100.7");
    expect(from({ "fly-client-ip": ["198.51.100.7", "x"] }, "10.0.0.1")).toBe("198.51.100.7");
    expect(from({ "x-forwarded-for": "198.51.100.9" }, "10.0.0.1")).toBe("10.0.0.1");
    expect(from({})).toBe("unknown");
  });
});

describe("isAllowedRedirectUri", () => {
  it.each([
    "https://claude.ai/api/mcp/auth_callback",
    "http://localhost/callback",
    "http://127.0.0.1:8123/callback",
    "http://[::1]:8123/callback",
  ])("takes %s", (uri) => {
    expect(isAllowedRedirectUri(uri)).toBe(true);
  });

  it.each([
    "http://claude.ai/callback",
    "http://localhost.evil.test/callback",
    "https://claude.ai/callback#part",
    "https://claude.ai/callback#",
    "https://user:pass@claude.ai/callback",
    "javascript:alert(1)",
    "data:text/html,hello",
    "cursor://anysphere.cursor-mcp/oauth/callback",
    "/callback",
    "",
  ])("refuses %j", (uri) => {
    expect(isAllowedRedirectUri(uri)).toBe(false);
  });
});

describe("redirectUriMatches", () => {
  it.each([
    ["https://claude.ai/cb", "https://claude.ai/cb"],
    ["http://localhost:51234/callback", "http://localhost/callback"],
    ["http://127.0.0.1:51234/callback", "http://127.0.0.1:9999/callback"],
    ["http://[::1]:51234/callback", "http://[::1]/callback"],
  ])("takes %s for %s", (requested, registered) => {
    expect(redirectUriMatches(requested, registered)).toBe(true);
  });

  it.each([
    ["https://claude.ai/cb/", "https://claude.ai/cb"],
    ["https://claude.ai/cb?x=1", "https://claude.ai/cb"],
    ["https://claude.ai:8443/cb", "https://claude.ai/cb"],
    ["https://evil.test/cb", "https://claude.ai/cb"],
    ["http://localhost:51234/other", "http://localhost/callback"],
    ["http://127.0.0.1:51234/callback", "http://localhost/callback"],
    ["http://localhost:51234/callback#x", "http://localhost/callback#x2"],
    ["http://user@localhost:51234/callback", "http://user@localhost/callback"],
    ["https://localhost:51234/callback", "http://localhost/callback"],
    ["not a url", "http://localhost/callback"],
    ["http://localhost/callback", "not a url"],
  ])("refuses %s for %s", (requested, registered) => {
    expect(redirectUriMatches(requested, registered)).toBe(false);
  });
});

describe("public hosts", () => {
  it.each(["93.184.215.14", "8.8.8.8", "2606:4700::6810:84e5"])("%s is public", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.31.0.1", "192.168.1.1", "224.0.0.1",
    "255.255.255.255", "::1", "::", "fe80::1", "fdaa::3", "::ffff:127.0.0.1", "64:ff9b::a00:1", "2002:a00:1::",
    "2001:db8::1", "ff02::1", "not-an-address",
  ])("%s is not", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  const resolved = (...addresses: string[]) =>
    vi.mocked(lookup).mockResolvedValueOnce(addresses.map((address) => ({ address, family: 4 })) as never);

  it("takes a name only when all its addresses are public", async () => {
    resolved("93.184.215.14");
    expect(await resolvesToPublicHost("claude.ai")).toBe(true);
    resolved("93.184.215.14", "10.0.0.1");
    expect(await resolvesToPublicHost("mixed.test")).toBe(false);
    resolved();
    expect(await resolvesToPublicHost("empty.test")).toBe(false);
  });

  it("refuses a name that does not resolve", async () => {
    vi.mocked(lookup).mockRejectedValueOnce(new Error("ENOTFOUND"));
    expect(await resolvesToPublicHost("missing.test")).toBe(false);
  });

  it("refuses addresses and one-word names without asking the DNS", async () => {
    vi.mocked(lookup).mockClear();
    for (const host of ["127.0.0.1", "93.184.215.14", "localhost", "[::1]"]) {
      expect(await resolvesToPublicHost(host)).toBe(false);
    }
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("checkApiKey", () => {
  it.each([
    [400, "VALIDATION_ERROR", "valid"],
    [429, "KEY_AUTH_004", "valid"],
    [429, "KEY_RATE_002", "valid"],
    [401, "KEY_AUTH_001", "refused"],
    [401, "KEY_AUTH_002", "refused"],
    [401, "KEY_AUTH_003", "refused"],
    [403, "KEY_SUSP_001", "suspended"],
    [403, "KEY_MAP_001", "map-key"],
    [500, "KEY_AUTH_005", "unavailable"],
    [503, "KEY_AUTH_006", "unavailable"],
    [429, "RATE_LIMIT", "unavailable"],
    [400, "SOMETHING_NEW", "unavailable"],
  ])("reads %i %s as %s", async (status, code, verdict) => {
    installFetchMock().mockResolvedValueOnce(jsonResponse({ success: false, code, message: "x" }, status));
    expect(await checkApiKey(ENDPOINT, "pk_live_key")).toBe(verdict);
  });

  it("asks a free question, with the key in the header and never in the address", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));

    expect(await checkApiKey(ENDPOINT, "pk_live_key")).toBe("valid");
    const { url, method, headers } = lastRequest(fetchMock);
    expect(method).toBe("GET");
    expect(url.href).toBe(`${TEST_CONFIG.apiUrl}/v1/locations/municipalities`);
    expect(headers).toMatchObject({ "X-API-Key": "pk_live_key", "User-Agent": REMOTE_USER_AGENT });
  });

  it("does not take a silent API for a good key", async () => {
    installFetchMock().mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await checkApiKey(ENDPOINT, "pk_live_key")).toBe("unavailable");
  });

  it.each(["", "two words", "línea", "a\nb", "k".repeat(201)])("does not send %j to the API", async (key) => {
    const fetchMock = installFetchMock();
    expect(await checkApiKey(ENDPOINT, key)).toBe("malformed");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("pages", () => {
  const redirectUri = "https://claude.ai/api/mcp/auth_callback";
  const view = { appName: "claude.ai", redirectUri, sealedRequest: "pgsi_x" };

  it("escapes every character with a meaning in HTML", () => {
    expect(escapeHtml(`<a href="x" id='y'>&`)).toBe("&lt;a href=&quot;x&quot; id=&#39;y&#39;&gt;&amp;");
  });

  it("names the app and where the person goes back to", () => {
    const html = signInPage(view);
    expect(html).toContain("<strong>claude.ai</strong> wants to look up parcels");
    expect(html).toContain("You will go back to <strong>claude.ai</strong>.");
    expect(html).not.toContain("this computer");
    expect(html).not.toContain('role="alert"');
  });

  it("warns when the app runs on the same computer", () => {
    const html = signInPage({ ...view, redirectUri: "http://localhost:51234/callback" });
    expect(html).toContain("<strong>localhost:51234</strong>, an app on this computer.");
    expect(html).toContain("Continue only if you started this yourself.");
  });

  it("ties the error to the field and escapes it", () => {
    const html = signInPage({ ...view, appName: "<img>", error: "<b>no</b>" });
    expect(html).toContain('aria-invalid="true" aria-describedby="key-error"');
    expect(html).toContain("&lt;b&gt;no&lt;/b&gt;");
    expect(html).not.toContain("<img>");
  });

  it("offers the way back only when there is one", () => {
    expect(errorPage({ message: "No" })).not.toContain("Go back");
    expect(errorPage({ message: "No", back: { host: "claude.ai", href: "https://claude.ai/?a=1&b=2" } }))
      .toContain('<a href="https://claude.ai/?a=1&amp;b=2">Go back to claude.ai</a>');
  });

  it("has no emojis and no scripts", () => {
    const html = signInPage(view) + errorPage({ message: "No" });
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(html).not.toContain("<script");
  });
});
