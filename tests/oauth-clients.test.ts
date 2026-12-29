import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lookup } from "node:dns/promises";
import {
  acceptsRedirect,
  clientHash,
  ClientDirectory,
  DEFAULT_CACHE_MS,
  MAX_CACHE_MS,
  MAX_CACHED_CLIENTS,
  MAX_DOCUMENT_BYTES,
  MAX_REDIRECT_URIS_LENGTH,
} from "../src/oauth/clients.js";
import { Sealer } from "../src/oauth/sealer.js";
import { REMOTE_USER_AGENT } from "../src/version.js";
import { installFetchMock } from "./helpers.js";

vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));

const SECRET = "test-secret-test-secret-test-secret";
const CLIENT_ID = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const DOCUMENT = { client_id: CLIENT_ID, client_name: "Claude", redirect_uris: [CALLBACK] };

let fetchMock: ReturnType<typeof installFetchMock>;
let directory: ClientDirectory;

function documentResponse(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-29T10:00:00Z"), toFake: ["Date"] });
  vi.mocked(lookup).mockReset().mockResolvedValue([{ address: "93.184.215.14", family: 4 }] as never);
  fetchMock = installFetchMock();
  directory = new ClientDirectory(new Sealer(SECRET));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("client metadata documents", () => {
  it("reads the document of the client and knows it by its host", async () => {
    fetchMock.mockResolvedValueOnce(documentResponse(DOCUMENT));

    expect(await directory.find(CLIENT_ID)).toEqual({ host: "claude.ai", redirectUris: [CALLBACK] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(CLIENT_ID);
    expect(init).toMatchObject({
      redirect: "error",
      headers: { Accept: "application/json", "User-Agent": REMOTE_USER_AGENT },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("drops the redirect addresses that are not allowed", async () => {
    fetchMock.mockResolvedValueOnce(
      documentResponse({ ...DOCUMENT, redirect_uris: ["cursor://callback", "http://claude.ai/cb", CALLBACK] }),
    );
    expect((await directory.find(CLIENT_ID)).redirectUris).toEqual([CALLBACK]);
  });

  it.each([
    ["the server's own five minutes", {}, DEFAULT_CACHE_MS],
    ["the max-age of the document", { "Cache-Control": "public, max-age=60" }, 60_000],
    ["one day at most", { "Cache-Control": "max-age=31536000" }, MAX_CACHE_MS],
  ])("keeps the document for %s", async (_label, headers, lifetimeMs) => {
    fetchMock.mockImplementation(async () => documentResponse(DOCUMENT, headers));
    await directory.find(CLIENT_ID);
    vi.setSystemTime(Date.now() + lifetimeMs - 1);
    await directory.find(CLIENT_ID);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 1);
    await directory.find(CLIENT_ID);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["no-store", "private, no-cache", "max-age=0"])("reads it again when it says %s", async (cacheControl) => {
    fetchMock.mockImplementation(async () => documentResponse(DOCUMENT, { "Cache-Control": cacheControl }));
    await directory.find(CLIENT_ID);
    await directory.find(CLIENT_ID);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not keep more documents than its limit", async () => {
    fetchMock.mockImplementation(async (url: string) => documentResponse({ ...DOCUMENT, client_id: url }));
    const idOf = (index: number) => `https://claude.ai/client/${index}`;
    for (let index = 0; index <= MAX_CACHED_CLIENTS; index++) await directory.find(idOf(index));
    fetchMock.mockClear();

    await directory.find(idOf(1));
    expect(fetchMock).not.toHaveBeenCalled();
    await directory.find(idOf(0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another client_id", documentResponse({ ...DOCUMENT, client_id: "https://evil.test/client" })],
    ["no name", documentResponse({ client_id: CLIENT_ID, redirect_uris: [CALLBACK] })],
    ["no redirect addresses", documentResponse({ client_id: CLIENT_ID, client_name: "Claude" })],
    ["no JSON", documentResponse("<html></html>")],
    ["no body", new Response(null, { status: 200 })],
    ["an error status", documentResponse(DOCUMENT, {}, 404)],
    ["too many bytes", documentResponse({ ...DOCUMENT, pad: "x".repeat(MAX_DOCUMENT_BYTES) })],
  ])("refuses a document with %s", async (_label, response) => {
    fetchMock.mockResolvedValueOnce(response);
    await expect(directory.find(CLIENT_ID)).rejects.toMatchObject({ errorCode: "invalid_client" });
  });

  it("refuses a document that does not arrive or redirects", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(directory.find(CLIENT_ID)).rejects.toMatchObject({ errorCode: "invalid_client" });
  });

  it("does not call a host inside a private network", async () => {
    vi.mocked(lookup).mockResolvedValueOnce([{ address: "10.0.0.5", family: 4 }] as never);
    await expect(directory.find("https://intranet.test/client")).rejects.toMatchObject({ errorCode: "invalid_client" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    "http://claude.ai/client",
    "https://claude.ai",
    "https://claude.ai/",
    "https://claude.ai/client#part",
    "https://user@claude.ai/client",
    "https://user:pass@claude.ai/client",
    "https://claude.ai:8443/client",
    "https://claude.ai/a/../client",
    "https://CLAUDE.ai/client",
    "claude",
    "",
  ])("refuses %j as a client address without calling it", async (clientId) => {
    await expect(directory.find(clientId)).rejects.toMatchObject({ errorCode: "invalid_client" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("dynamic registration", () => {
  const codeOf = (metadata: unknown): string | null => {
    try {
      directory.register(metadata);
      return null;
    } catch (error) {
      return (error as { errorCode: string }).errorCode;
    }
  };

  it("answers with a public client and recognises it later without storing it", async () => {
    const registration = directory.register({
      client_name: "Inspector", redirect_uris: ["http://localhost:6274/oauth/callback"], logo_uri: "https://x.test",
    });

    expect(registration).toEqual({
      client_id: expect.stringMatching(/^pgcl_/),
      client_id_issued_at: Date.now() / 1000,
      client_name: "Inspector",
      redirect_uris: ["http://localhost:6274/oauth/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
    const afterRestart = new ClientDirectory(new Sealer(SECRET));
    expect(await afterRestart.find(registration.client_id as string)).toEqual({
      host: null, redirectUris: ["http://localhost:6274/oauth/callback"],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not need a name", () => {
    expect(directory.register({ redirect_uris: [CALLBACK] })).not.toHaveProperty("client_name");
  });

  it.each([
    ["nothing", null],
    ["no redirect address", {}],
    ["an empty list", { redirect_uris: [] }],
    ["more than ten", { redirect_uris: Array(11).fill(CALLBACK) }],
    ["something that is not text", { redirect_uris: [1] }],
    ["a name that is not text", { redirect_uris: [CALLBACK], client_name: 1 }],
  ])("refuses a registration with %s", (_label, metadata) => {
    expect(codeOf(metadata)).toBe("invalid_client_metadata");
  });

  it.each([
    ["one bad address among good ones", [CALLBACK, "http://evil.test/cb"]],
    ["an app scheme", ["cursor://callback"]],
    ["too much text", [`${CALLBACK}?${"x".repeat(MAX_REDIRECT_URIS_LENGTH)}`]],
  ])("refuses a registration with %s", (_label, redirectUris) => {
    expect(codeOf({ redirect_uris: redirectUris })).toBe("invalid_redirect_uri");
  });

  it("refuses a registered client that was changed or made with another secret", async () => {
    const otherServer = new ClientDirectory(new Sealer(`${SECRET}-2`));
    const { client_id: foreign } = otherServer.register({ redirect_uris: [CALLBACK] });
    for (const clientId of [foreign as string, "pgcl_made-up"]) {
      await expect(directory.find(clientId)).rejects.toMatchObject({ errorCode: "invalid_client" });
    }
  });
});

describe("clients", () => {
  it("accept a redirect that matches any of theirs", () => {
    const client = { host: null, redirectUris: [CALLBACK, "http://localhost/callback"] };
    expect(acceptsRedirect(client, CALLBACK)).toBe(true);
    expect(acceptsRedirect(client, "http://localhost:4000/callback")).toBe(true);
    expect(acceptsRedirect(client, "https://claude.ai/other")).toBe(false);
  });

  it("are told apart by a short hash", () => {
    expect(clientHash(CLIENT_ID)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(clientHash(CLIENT_ID)).not.toBe(clientHash(`${CLIENT_ID}/`));
  });
});
