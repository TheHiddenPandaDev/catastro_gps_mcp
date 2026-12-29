import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { REPEAT_GRACE_MS } from "../src/oauth/grant-ledger.js";
import { MAX_FORM_BYTES } from "../src/oauth/form.js";
import { OAuthServer } from "../src/oauth/index.js";
import { Sealer } from "../src/oauth/sealer.js";
import {
  BROWSER_COOKIE,
  CODE_LIFETIME_MS,
  LIMIT_WINDOW_MS,
  MAX_KEY_ATTEMPTS,
  MAX_PAGE_VIEWS,
  PAGE_LIFETIME_MS,
} from "../src/oauth/sign-in.js";
import { ACCESS_LIFETIME_MS, REFRESH_LIFETIME_MS } from "../src/oauth/tokens.js";
import { createRemoteHandler, DEVELOPERS_URL } from "../src/remote.js";
import {
  type HttpAnswer,
  type HttpTestServer,
  installFetchMock,
  jsonResponse,
  lastRequest,
  startHttpServer,
  TEST_CONFIG,
} from "./helpers.js";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "93.184.215.14", family: 4 }]),
}));

const SECRET = "test-secret-test-secret-test-secret";
const ISSUER = "https://mcp.example.test";
const RESOURCE = `${ISSUER}/mcp`;
const ENDPOINT = { apiUrl: TEST_CONFIG.apiUrl, timeout: TEST_CONFIG.timeout };
const API_KEY = "pk_test_the-key-of-the-customer";
const CLIENT_ID = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "verifier-verifier-verifier-verifier-verifier";
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");
const FORM = { "Content-Type": "application/x-www-form-urlencoded" };
const METADATA_POINTER = `resource_metadata="${ISSUER}/.well-known/oauth-protected-resource/mcp"`;
const ANOTHER_BROWSER = `${BROWSER_COOKIE}=${"A".repeat(22)}`;
const CROP_CATALOG = { locale: "es", locales: [], sources: [], count: 0, useClasses: [], crops: [] };

const AUTHORIZE = {
  client_id: CLIENT_ID,
  redirect_uri: CALLBACK,
  response_type: "code",
  code_challenge: CHALLENGE,
  code_challenge_method: "S256",
  state: "st&te=1",
  resource: RESOURCE,
};

type Fields = Record<string, string | undefined>;

interface Page {
  answer: HttpAnswer;
  cookie: string;
  request: string;
}

let server: HttpTestServer;
let fetchMock: ReturnType<typeof installFetchMock>;
let keyAnswer: () => Response;
let logs: string[];
let caller = 0;

function encode(fields: Fields): string {
  const present = Object.entries(fields).filter((field): field is [string, string] => field[1] !== undefined);
  return new URLSearchParams(present).toString();
}

function refusal(status: number, code: string): Response {
  return jsonResponse({ success: false, code, message: "x" }, status);
}

async function answerFetch(url: string): Promise<Response> {
  if (url === CLIENT_ID) {
    return jsonResponse({ client_id: CLIENT_ID, client_name: "Claude", redirect_uris: [CALLBACK] });
  }
  if (url.endsWith("/v1/locations/municipalities")) return keyAnswer();
  if (url.includes("/v1/reference/crops")) return jsonResponse({ success: true, data: CROP_CATALOG });
  throw new Error(`unexpected call to ${url}`);
}

function fromCaller(headers: Record<string, string> = {}): Record<string, string> {
  return { "Fly-Client-IP": `198.51.100.${caller}`, ...headers };
}

async function openPage(changes: Fields = {}, headers: Record<string, string> = {}): Promise<Page> {
  const answer = await server.send("GET", `/authorize?${encode({ ...AUTHORIZE, ...changes })}`, fromCaller(headers));
  return {
    answer,
    cookie: answer.headers["set-cookie"]?.[0].split(";")[0] ?? "",
    request: /name="request" value="([^"]+)"/.exec(answer.body)?.[1] ?? "",
  };
}

function submit({ cookie, request }: Page, fields: Fields = {}, headers: Record<string, string> = {}) {
  const body = encode({ request, api_key: API_KEY, action: "connect", ...fields });
  return server.send("POST", "/authorize", fromCaller({ ...FORM, Cookie: cookie, ...headers }), body);
}

function returned(answer: HttpAnswer): URLSearchParams {
  return new URL(answer.headers.location ?? "").searchParams;
}

async function getCode(changes: Fields = {}): Promise<string> {
  return returned(await submit(await openPage(changes))).get("code") ?? "";
}

async function askToken(fields: Fields): Promise<{ status: number; headers: HttpAnswer["headers"]; json: any }> {
  const answer = await server.send("POST", "/token", FORM, encode(fields));
  return { status: answer.status, headers: answer.headers, json: JSON.parse(answer.body) };
}

function exchange(code: string, changes: Fields = {}) {
  return askToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: CALLBACK,
    client_id: CLIENT_ID,
    code_verifier: VERIFIER,
    resource: RESOURCE,
    ...changes,
  });
}

function refresh(refreshToken: string, changes: Fields = {}) {
  return askToken({
    grant_type: "refresh_token", refresh_token: refreshToken, client_id: CLIENT_ID, resource: RESOURCE, ...changes,
  });
}

async function signIn(): Promise<{ access_token: string; refresh_token: string }> {
  return (await exchange(await getCode())).json;
}

function callMcp(method: string, headers: Record<string, string>, path = "/mcp") {
  const params = method === "tools/call" ? { name: "get_crop_catalog", arguments: {} } : {};
  const accept = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  return server.send("POST", path, { ...accept, ...headers }, body);
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const passTime = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-29T10:00:00Z"), toFake: ["Date"] });
  fetchMock = installFetchMock();
  fetchMock.mockImplementation(answerFetch);
  keyAnswer = () => refusal(400, "VALIDATION_ERROR");
  logs = [];
  caller += 1;
  const log = (msg: string) => logs.push(msg);
  const oauth = new OAuthServer({ secret: SECRET, issuer: ISSUER }, ENDPOINT, log);
  server = await startHttpServer(() => createRemoteHandler(ENDPOINT, log, oauth));
});

afterEach(async () => {
  await server.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("discovery", () => {
  it.each(["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"])(
    "describes the resource at %s",
    async (path) => {
      const answer = await server.send("GET", path);

      expect(answer.status).toBe(200);
      expect(answer.headers["access-control-allow-origin"]).toBe("*");
      expect(JSON.parse(answer.body)).toEqual({
        resource: RESOURCE,
        resource_name: "Parcel GPS",
        resource_documentation: DEVELOPERS_URL,
        authorization_servers: [ISSUER],
        bearer_methods_supported: ["header"],
      });
    },
  );

  it("describes the authorization server with what Claude asks for", async () => {
    const answer = await server.send("GET", "/.well-known/oauth-authorization-server");

    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.body)).toMatchObject({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      registration_endpoint: `${ISSUER}/register`,
      revocation_endpoint: `${ISSUER}/revoke`,
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    });
  });

  it("answers other methods with the ones it takes", async () => {
    const metadata = await server.send("POST", "/.well-known/oauth-authorization-server");
    const token = await server.send("GET", "/token");
    const authorize = await server.send("PUT", "/authorize");

    expect([metadata.status, metadata.headers.allow]).toEqual([405, "GET, OPTIONS"]);
    expect([token.status, token.headers.allow]).toEqual([405, "POST, OPTIONS"]);
    expect([authorize.status, authorize.headers.allow]).toEqual([405, "GET, POST, OPTIONS"]);
  });

  it("lets browsers ask before calling, except on the sign-in page", async () => {
    const token = await server.send("OPTIONS", "/token");
    const authorize = await server.send("OPTIONS", "/authorize");

    expect(token.headers["access-control-allow-origin"]).toBe("*");
    expect(authorize.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("the sign-in page", () => {
  it("opens with its protections", async () => {
    const { answer, cookie } = await openPage();

    expect(answer.status).toBe(200);
    expect(answer.body).toContain("<strong>claude.ai</strong> wants to look up parcels");
    expect(answer.body).toContain(`href="${DEVELOPERS_URL}"`);
    expect(answer.headers).toMatchObject({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
    });
    expect(answer.headers["access-control-allow-origin"]).toBeUndefined();
    expect(cookie).toMatch(new RegExp(`^${BROWSER_COOKIE}=[A-Za-z0-9_-]{22}$`));
    expect(answer.headers["set-cookie"]?.[0]).toContain("Path=/; HttpOnly; Secure; SameSite=Lax");
  });

  it("allows only its own style, by hash, and no frames", async () => {
    const { answer } = await openPage();
    const style = /<style>([\s\S]*)<\/style>/.exec(answer.body)?.[1] ?? "";
    const hash = createHash("sha256").update(style).digest("base64");
    const policy = String(answer.headers["content-security-policy"]);

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain(`style-src 'sha256-${hash}'`);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe");
  });

  it("keeps the browser's id so two tabs can sign in at once", async () => {
    const first = await openPage();
    const second = await openPage({ state: "other" }, { Cookie: `theme=dark; ${first.cookie}; lang=en` });

    expect(second.cookie).toBe(first.cookie);
    expect((await submit(first)).status).toBe(303);
    expect((await submit(second)).status).toBe(303);
  });

  it("does not take over a cookie with an odd value", async () => {
    const { cookie } = await openPage({}, { Cookie: `${BROWSER_COOKIE}=short` });
    expect(cookie).toMatch(/=[A-Za-z0-9_-]{22}$/);
  });

  it.each([
    ["no client", { client_id: undefined }, "client_id is required"],
    ["no redirect address", { redirect_uri: undefined }, "redirect_uri is required"],
    ["another redirect address", { redirect_uri: "https://evil.test/cb" }, "redirect_uri is not registered"],
    ["a longer redirect address", { redirect_uri: `${CALLBACK}/more` }, "redirect_uri is not registered"],
    ["an unknown client", { client_id: "made-up" }, "client_id must be an https URL"],
  ])("shows an error, with no way back, for %s", async (_label, changes, message) => {
    const { answer } = await openPage(changes);

    expect(answer.status).toBe(400);
    expect(answer.body).toContain(message);
    expect(answer.body).not.toContain("Go back");
    expect(answer.headers.location).toBeUndefined();
    expect(answer.headers["referrer-policy"]).toBe("no-referrer");
  });

  it.each([
    ["another response type", { response_type: "token" }, "unsupported_response_type"],
    ["no PKCE", { code_challenge: undefined }, "invalid_request"],
    ["plain PKCE", { code_challenge_method: "plain" }, "invalid_request"],
    ["PKCE without its method", { code_challenge_method: undefined }, "invalid_request"],
    ["a challenge of another length", { code_challenge: "short" }, "invalid_request"],
    ["another resource", { resource: "https://other.test/mcp" }, "invalid_target"],
    ["a resource that is not a URL", { resource: "mcp" }, "invalid_target"],
  ])("offers the way back, without redirecting by itself, for %s", async (_label, changes, code) => {
    const { answer } = await openPage(changes);
    const href = /<a href="([^"]+)">Go back to claude\.ai</.exec(answer.body)?.[1].replaceAll("&amp;", "&") ?? "";
    const params = new URL(href).searchParams;

    expect(answer.status).toBe(400);
    expect(answer.headers.location).toBeUndefined();
    expect(href.startsWith(`${CALLBACK}?`)).toBe(true);
    expect(params.get("error")).toBe(code);
    expect(params.get("state")).toBe(AUTHORIZE.state);
    expect(params.get("iss")).toBe(ISSUER);
  });

  it("refuses a repeated parameter", async () => {
    const answer = await server.send("GET", `/authorize?${encode(AUTHORIZE)}&state=again`, fromCaller());
    expect(answer.status).toBe(400);
    expect(answer.body).toContain("state is repeated");
  });

  it("takes the resource with its host in capitals, or without it", async () => {
    expect((await openPage({ resource: "HTTPS://MCP.EXAMPLE.TEST/mcp" })).answer.status).toBe(200);
    expect((await openPage({ resource: undefined })).answer.status).toBe(200);
  });

  it("hides an unexpected failure and logs only its message", async () => {
    vi.spyOn(Sealer.prototype, "seal").mockImplementationOnce(() => {
      throw new Error("cipher broke");
    });
    const { answer } = await openPage();

    expect(answer.status).toBe(500);
    expect(JSON.parse(answer.body)).toEqual({ error: "server_error", error_description: "Internal server error" });
    expect(logs).toContain("/authorize failed: cipher broke");
  });

  it("survives a failure that is not an error", async () => {
    vi.spyOn(Sealer.prototype, "seal").mockImplementationOnce(() => {
      throw "odd";
    });
    expect((await openPage()).answer.status).toBe(500);
    expect(logs).toContain("/authorize failed: odd");
  });

  it("stops a caller that opens it without end, and only that caller", async () => {
    for (let view = 0; view < MAX_PAGE_VIEWS; view++) await openPage();
    const { answer } = await openPage();

    expect(answer.status).toBe(429);
    expect(Number(answer.headers["retry-after"])).toBe(LIMIT_WINDOW_MS / 1000);
    expect((await openPage({}, { "Fly-Client-IP": "203.0.113.200" })).answer.status).toBe(200);
  });
});

describe("sending the key", () => {
  it("goes back to the app with a code, the state and the issuer", async () => {
    const answer = await submit(await openPage());
    const params = returned(answer);

    expect(answer.status).toBe(303);
    expect(answer.headers.location?.startsWith(`${CALLBACK}?`)).toBe(true);
    expect(params.get("code")).toMatch(/^pgco_/);
    expect(params.get("state")).toBe(AUTHORIZE.state);
    expect(params.get("iss")).toBe(ISSUER);
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(answer.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("does not add a state that the app did not send", async () => {
    expect(returned(await submit(await openPage({ state: undefined }))).has("state")).toBe(false);
  });

  it("checks the key with the API, without the spaces around it", async () => {
    await submit(await openPage(), { api_key: `  ${API_KEY}\n` });
    expect(lastRequest(fetchMock).headers["X-API-Key"]).toBe(API_KEY);
  });

  it.each([
    ["refused", () => refusal(401, "KEY_AUTH_003"), 400, "This API key is not valid"],
    ["suspended", () => refusal(403, "KEY_SUSP_001"), 400, "This API key is suspended"],
    ["a map key", () => refusal(403, "KEY_MAP_001"), 400, "This is a map key"],
    ["impossible to check", () => refusal(503, "KEY_AUTH_006"), 503, "We could not check the key right now"],
  ])("asks again when the key is %s", async (_label, answerKey, status, message) => {
    const page = await openPage();
    keyAnswer = answerKey;
    const answer = await submit(page);

    expect(answer.status).toBe(status);
    expect(answer.headers.location).toBeUndefined();
    expect(answer.body).toContain(message);
    expect(answer.body).not.toContain(API_KEY);

    keyAnswer = () => refusal(400, "VALIDATION_ERROR");
    const request = /name="request" value="([^"]+)"/.exec(answer.body)?.[1] ?? "";
    expect((await submit({ ...page, request })).status).toBe(303);
  });

  it("asks again, without calling the API, when the field is empty or holds no key", async () => {
    const page = await openPage();
    fetchMock.mockClear();
    for (const api_key of [undefined, "   ", "two words"]) {
      const answer = await submit(page, { api_key });
      expect(answer.status).toBe(400);
      expect(answer.body).toContain("does not look like an API key");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes a key that has used up its month", async () => {
    keyAnswer = () => refusal(429, "KEY_AUTH_004");
    expect((await submit(await openPage())).status).toBe(303);
  });

  it("goes back with access_denied when the person cancels", async () => {
    const page = await openPage();
    fetchMock.mockClear();
    const answer = await submit(page, { action: "cancel", api_key: "" });
    const params = returned(answer);

    expect(answer.status).toBe(303);
    expect(params.get("error")).toBe("access_denied");
    expect(params.get("state")).toBe(AUTHORIZE.state);
    expect(params.get("iss")).toBe(ISSUER);
    expect(params.has("code")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no cookie", (page: Page) => submit({ ...page, cookie: "" })],
    ["the cookie of another browser", (page: Page) => submit({ ...page, cookie: ANOTHER_BROWSER })],
    ["no request", (page: Page) => submit(page, { request: undefined })],
    ["a changed request", (page: Page) => submit({ ...page, request: `${page.request}A` })],
    ["a made-up request", (page: Page) => submit({ ...page, request: "pgsi_AAAA" })],
  ])("refuses a form with %s before looking at the key", async (_label, send) => {
    const page = await openPage();
    fetchMock.mockClear();
    const answer = await send(page);

    expect(answer.status).toBe(400);
    expect(answer.body).toContain("This page has expired");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a page left open too long", async () => {
    const page = await openPage();
    passTime(PAGE_LIFETIME_MS);
    expect((await submit(page)).status).toBe(400);
  });

  it("refuses a body that is too large", async () => {
    const answer = await submit(await openPage(), { api_key: "k".repeat(MAX_FORM_BYTES) });
    expect(answer.status).toBe(400);
    expect(JSON.parse(answer.body).error).toBe("invalid_request");
  });

  it("stops a caller that tries many keys, and lets it back later", async () => {
    const page = await openPage();
    keyAnswer = () => refusal(401, "KEY_AUTH_003");
    for (let attempt = 0; attempt < MAX_KEY_ATTEMPTS; attempt++) expect((await submit(page)).status).toBe(400);
    fetchMock.mockClear();
    const answer = await submit(page);

    expect(answer.status).toBe(429);
    expect(answer.headers["retry-after"]).toBe(String(LIMIT_WINDOW_MS / 1000));
    expect(fetchMock).not.toHaveBeenCalled();

    passTime(LIMIT_WINDOW_MS);
    keyAnswer = () => refusal(400, "VALIDATION_ERROR");
    expect((await submit(page)).status).toBe(303);
  });
});

describe("the token of a code", () => {
  it("opens the tools with the customer's own key", async () => {
    const { status, headers, json } = await exchange(await getCode());

    expect(status).toBe(200);
    expect(headers["cache-control"]).toBe("no-store");
    expect(json).toEqual({
      access_token: expect.stringMatching(/^pgat_/),
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: expect.stringMatching(/^pgrt_/),
    });

    const answer = await callMcp("tools/call", bearer(json.access_token));
    expect(answer.status).toBe(200);
    expect(JSON.parse(answer.body).result.isError).toBeFalsy();
    expect(lastRequest(fetchMock).headers["X-API-Key"]).toBe(API_KEY);
  });

  it("does not show the key in any answer or log", async () => {
    const page = await openPage();
    const answer = await submit(page);
    const code = returned(answer).get("code") ?? "";
    const { json } = await exchange(code);
    await callMcp("tools/call", bearer(json.access_token));
    await refresh(json.refresh_token);
    const written = [page.answer.body, answer.headers.location, answer.body, JSON.stringify(json), ...logs].join("\n");

    expect(written).not.toContain(API_KEY);
    expect(written).not.toContain(Buffer.from(API_KEY).toString("base64url").slice(0, -2));
    expect(logs.join("\n")).not.toMatch(/pg(co|at|rt|si)_|\?/);
    expect(logs).toContainEqual(expect.stringMatching(/^POST \/authorize 303 \d+ms$/));
    expect(logs).toContainEqual(expect.stringMatching(/^POST \/token 200 \d+ms$/));
  });

  it.each([
    ["another verifier", { code_verifier: `${VERIFIER}x` }],
    ["a verifier that is too short", { code_verifier: "short" }],
    ["another redirect address", { redirect_uri: "https://claude.ai/other" }],
    ["another client", { client_id: "https://evil.test/client" }],
    ["a changed code", { code: "pgco_AAAA" }],
  ])("is refused with %s", async (_label, changes) => {
    const { status, json } = await exchange(await getCode(), changes);
    expect([status, json.error]).toEqual([400, "invalid_grant"]);
  });

  it("is refused for another resource", async () => {
    const { status, json } = await exchange(await getCode(), { resource: "https://other.test/mcp" });
    expect([status, json.error]).toEqual([400, "invalid_target"]);
  });

  it("does not need the redirect address nor the resource again", async () => {
    expect((await exchange(await getCode(), { redirect_uri: undefined, resource: undefined })).status).toBe(200);
  });

  it("is refused when the code has expired", async () => {
    const code = await getCode();
    passTime(CODE_LIFETIME_MS);
    expect((await exchange(code)).json.error).toBe("invalid_grant");
  });

  it("is refused the second time, and the first token stops working", async () => {
    const code = await getCode();
    const first = await exchange(code);
    const second = await exchange(code);

    expect([first.status, second.status, second.json.error]).toEqual([200, 400, "invalid_grant"]);
    expect((await callMcp("tools/call", bearer(first.json.access_token))).status).toBe(401);
    expect((await refresh(first.json.refresh_token)).json.error).toBe("invalid_grant");
  });

  it("is still there after a wrong verifier", async () => {
    const code = await getCode();
    await exchange(code, { code_verifier: `${VERIFIER}x` });
    expect((await exchange(code)).status).toBe(200);
  });

  it.each(["code", "code_verifier", "client_id", "grant_type"])("needs %s", async (field) => {
    const { status, json } = await exchange("pgco_x", { [field]: undefined });
    expect([status, json.error, json.error_description]).toEqual([400, "invalid_request", `${field} is required`]);
  });

  it("does not know other grants", async () => {
    expect((await askToken({ grant_type: "client_credentials" })).json.error).toBe("unsupported_grant_type");
  });

  it("does not take an access token or a refresh token as a code", async () => {
    const tokens = await signIn();
    expect((await exchange(tokens.access_token)).json.error).toBe("invalid_grant");
    expect((await exchange(tokens.refresh_token)).json.error).toBe("invalid_grant");
  });
});

describe("refreshing", () => {
  it("gives a new pair and checks the key again", async () => {
    const first = await signIn();
    fetchMock.mockClear();
    const { status, json } = await refresh(first.refresh_token);

    expect(status).toBe(200);
    expect(json.refresh_token).not.toBe(first.refresh_token);
    expect(lastRequest(fetchMock).headers["X-API-Key"]).toBe(API_KEY);
    expect((await callMcp("tools/call", bearer(json.access_token))).status).toBe(200);
    expect((await refresh(json.refresh_token, { resource: undefined })).status).toBe(200);
  });

  it("forgives a repeat within seconds and closes the sign-in when an old token comes back later", async () => {
    const first = await signIn();
    const second = await refresh(first.refresh_token);
    expect((await refresh(first.refresh_token)).status).toBe(200);
    passTime(REPEAT_GRACE_MS + 1);

    expect((await refresh(first.refresh_token)).json.error).toBe("invalid_grant");
    expect((await refresh(second.json.refresh_token)).json.error).toBe("invalid_grant");
    expect((await callMcp("tools/call", bearer(second.json.access_token))).status).toBe(401);
  });

  it("works until the refresh token expires", async () => {
    const { refresh_token } = await signIn();
    passTime(REFRESH_LIFETIME_MS - 1);
    expect((await refresh(refresh_token)).status).toBe(200);
    passTime(1);
    expect((await refresh(refresh_token)).json.error).toBe("invalid_grant");
  });

  it.each([
    ["another client", { client_id: "https://evil.test/client" }, "invalid_grant"],
    ["a changed token", { refresh_token: "pgrt_AAAA" }, "invalid_grant"],
    ["another resource", { resource: "https://other.test/mcp" }, "invalid_target"],
    ["no token", { refresh_token: undefined }, "invalid_request"],
    ["no client", { client_id: undefined }, "invalid_request"],
  ])("is refused with %s", async (_label, changes, code) => {
    const { refresh_token } = await signIn();
    const { status, json } = await refresh(refresh_token, changes);
    expect([status, json.error]).toEqual([400, code]);
  });

  it("does not take an access token as a refresh token", async () => {
    expect((await refresh((await signIn()).access_token)).json.error).toBe("invalid_grant");
  });

  it.each([
    ["KEY_AUTH_003", 401],
    ["KEY_SUSP_001", 403],
  ])("ends the sign-in when the key is %s", async (code, status) => {
    const tokens = await signIn();
    keyAnswer = () => refusal(status, code);
    expect((await refresh(tokens.refresh_token)).json.error).toBe("invalid_grant");

    keyAnswer = () => refusal(400, "VALIDATION_ERROR");
    expect((await refresh(tokens.refresh_token)).json.error).toBe("invalid_grant");
    expect((await callMcp("tools/call", bearer(tokens.access_token))).status).toBe(401);
  });

  it("keeps the refresh token when the API is down", async () => {
    const { refresh_token } = await signIn();
    keyAnswer = () => refusal(503, "KEY_AUTH_006");
    const { status, json } = await refresh(refresh_token);
    expect([status, json.error]).toEqual([503, "temporarily_unavailable"]);

    keyAnswer = () => refusal(400, "VALIDATION_ERROR");
    expect((await refresh(refresh_token)).status).toBe(200);
  });

  it("does not take tokens of a server at another address with the same secret", async () => {
    const { access_token, refresh_token } = await signIn();
    const oauth = new OAuthServer({ secret: SECRET, issuer: "https://staging.example.test" }, ENDPOINT);
    const other = await startHttpServer(() => createRemoteHandler(ENDPOINT, undefined, oauth));
    const fields = { grant_type: "refresh_token", refresh_token, client_id: CLIENT_ID };
    const answer = await other.send("POST", "/token", FORM, encode(fields));
    await other.close();

    expect(JSON.parse(answer.body).error).toBe("invalid_grant");
    expect(oauth.apiKeyOf(access_token)).toBeNull();
  });
});

describe("revoking", () => {
  const revoke = (fields: Fields) => server.send("POST", "/revoke", FORM, encode({ client_id: CLIENT_ID, ...fields }));

  it.each(["access_token", "refresh_token"] as const)("closes the whole sign-in from its %s", async (name) => {
    const tokens = await signIn();
    const answer = await revoke({ token: tokens[name], token_type_hint: name });

    expect(answer.status).toBe(200);
    expect((await callMcp("tools/call", bearer(tokens.access_token))).status).toBe(401);
    expect((await refresh(tokens.refresh_token)).json.error).toBe("invalid_grant");
  });

  it("answers the same for a token that is not valid", async () => {
    expect((await revoke({ token: "made-up" })).status).toBe(200);
  });

  it("does not let another client close a sign-in", async () => {
    const tokens = await signIn();
    const answer = await revoke({ token: tokens.access_token, client_id: "https://evil.test/client" });

    expect([answer.status, JSON.parse(answer.body).error]).toEqual([400, "invalid_client"]);
    expect((await callMcp("tools/call", bearer(tokens.access_token))).status).toBe(200);
  });

  it("needs the token", async () => {
    expect(JSON.parse((await revoke({})).body).error).toBe("invalid_request");
  });
});

describe("registering a client", () => {
  const register = (body: string) => server.send("POST", "/register", { "Content-Type": "application/json" }, body);

  it("lets a local app sign in from start to end, on any port", async () => {
    const metadata = { redirect_uris: ["http://127.0.0.1/callback"], client_name: "Bank" };
    const answer = await register(JSON.stringify(metadata));
    const { client_id } = JSON.parse(answer.body);
    const redirect_uri = "http://127.0.0.1:51234/callback";
    expect([answer.status, answer.headers["cache-control"]]).toEqual([201, "no-store"]);

    const page = await openPage({ client_id, redirect_uri });
    expect(page.answer.body).toContain("<strong>An app on this computer</strong> wants");
    expect(page.answer.body).toContain("Continue only if you started this yourself.");
    expect(page.answer.body).not.toContain("Bank");

    const code = returned(await submit(page)).get("code") ?? "";
    expect((await exchange(code, { client_id, redirect_uri })).status).toBe(200);
  });

  it("names a web app by the address it goes back to, not by the name it gives", async () => {
    const redirect_uris = ["https://app.example.test/callback"];
    const { client_id } = JSON.parse((await register(JSON.stringify({ redirect_uris, client_name: "Claude" }))).body);
    const { answer } = await openPage({ client_id, redirect_uri: redirect_uris[0] });

    expect(answer.body).toContain("<strong>app.example.test</strong> wants");
    expect(answer.body).not.toContain("Claude");
  });

  it.each([
    ["no JSON", "{oops", "invalid_client_metadata"],
    ["no addresses", "{}", "invalid_client_metadata"],
    ["a bad address", '{"redirect_uris":["http://evil.test/"]}', "invalid_redirect_uri"],
    ["too much text", `"${"x".repeat(MAX_FORM_BYTES)}"`, "invalid_request"],
  ])("refuses %s", async (_label, body, code) => {
    const answer = await register(body);
    expect([answer.status, JSON.parse(answer.body).error]).toEqual([400, code]);
  });
});

describe("/mcp with the sign-in on", () => {
  it("points a tool call without credentials at the sign-in", async () => {
    const answer = await callMcp("tools/call", {});

    expect(answer.status).toBe(401);
    expect(answer.headers["www-authenticate"]).toBe(`Bearer ${METADATA_POINTER}`);
    expect(answer.headers["access-control-expose-headers"]).toContain("WWW-Authenticate");
    expect(JSON.parse(answer.body).error.message).toContain(DEVELOPERS_URL);
  });

  it("still lists the tools without credentials", async () => {
    expect((await callMcp("tools/list", {})).status).toBe(200);
  });

  it.each(["tools/call", "tools/list"])("answers 401 to %s with a token that no longer works", async (method) => {
    const { access_token } = await signIn();
    const changed = access_token.slice(0, 40) + (access_token[40] === "A" ? "B" : "A") + access_token.slice(41);
    const expected = `Bearer error="invalid_token", ` +
      `error_description="The access token is not valid or has expired", ${METADATA_POINTER}`;

    expect((await callMcp(method, bearer(changed))).headers["www-authenticate"]).toBe(expected);
    passTime(ACCESS_LIFETIME_MS - 1);
    expect((await callMcp(method, bearer(access_token))).status).toBe(200);
    passTime(1);
    const answer = await callMcp(method, bearer(access_token));
    expect([answer.status, answer.headers["www-authenticate"]]).toEqual([401, expected]);
    await vi.waitFor(() => expect(logs.at(-1)).toMatch(/^POST \/mcp tools\/\S+ 401 \d+ms$/));
  });

  it("does not take a refresh token as an access token", async () => {
    const { refresh_token } = await signIn();
    await callMcp("tools/call", bearer(refresh_token));
    expect(lastRequest(fetchMock).headers["X-API-Key"]).not.toBe(API_KEY);
  });

  it("takes an access token only from the Authorization header", async () => {
    const { access_token } = await signIn();
    await callMcp("tools/call", { "X-API-Key": access_token });
    expect(lastRequest(fetchMock).headers["X-API-Key"]).not.toBe(API_KEY);
    await callMcp("tools/call", {}, `/mcp?api_key=${access_token}`);
    expect(lastRequest(fetchMock).headers["X-API-Key"]).not.toBe(API_KEY);
  });

  it.each([
    ["a bearer token", { Authorization: "Bearer pk_live_caller" }, "/mcp"],
    ["the X-API-Key header", { "X-API-Key": "pk_live_caller" }, "/mcp"],
    ["the api_key query", {}, "/mcp?api_key=pk_live_caller"],
  ])("still takes a plain key from %s", async (_label, headers, path) => {
    expect((await callMcp("tools/call", headers as Record<string, string>, path)).status).toBe(200);
    expect(lastRequest(fetchMock).headers["X-API-Key"]).toBe("pk_live_caller");
  });

  it("keeps the health check, the root and the unknown paths", async () => {
    expect((await server.send("GET", "/health")).status).toBe(200);
    expect((await server.send("GET", "/")).headers.location).toBe(DEVELOPERS_URL);
    expect((await server.send("GET", "/sse")).status).toBe(404);
  });
});

describe("/mcp without the secret", () => {
  let plain: HttpTestServer;

  beforeAll(async () => {
    plain = await startHttpServer(() => createRemoteHandler(ENDPOINT));
  });

  afterAll(() => plain.close());

  it.each([
    ["GET", "/.well-known/oauth-protected-resource"],
    ["GET", "/.well-known/oauth-protected-resource/mcp"],
    ["GET", "/.well-known/oauth-authorization-server"],
    ["GET", "/authorize"],
    ["POST", "/authorize"],
    ["POST", "/token"],
    ["POST", "/register"],
    ["POST", "/revoke"],
  ])("%s %s does not exist", async (method, path) => {
    expect((await plain.send(method, path)).status).toBe(404);
  });

  it("asks for a key without pointing at a sign-in", async () => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_crop_catalog" } });
    const answer = await plain.send("POST", "/mcp", { "Content-Type": "application/json" }, body);
    expect(answer.status).toBe(401);
    expect(answer.headers["www-authenticate"]).toBeUndefined();
  });
});
