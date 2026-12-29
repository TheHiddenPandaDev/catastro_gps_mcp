import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { OAuthServer } from "../src/oauth/index.js";
import { createRemoteHandler } from "../src/remote.js";
import { type HttpTestServer, startHttpServer } from "./helpers.js";

const SECRET = "test-secret-test-secret-test-secret";
const API_KEY = "pk_test_the-key-of-the-customer";
const CALLBACK = "http://localhost:51234/callback";
const TOOL = { name: "get_crop_catalog", arguments: {} };

let api: HttpTestServer;
let mcp: HttpTestServer;
let keysSeen: Set<string>;

class LocalApp implements OAuthClientProvider {
  readonly redirectUrl = CALLBACK;
  readonly clientMetadata = { client_name: "Test app", redirect_uris: [CALLBACK] };
  signInUrl?: URL;
  private client?: OAuthClientInformationMixed;
  private saved?: OAuthTokens;
  private verifier = "";

  clientInformation = () => this.client;
  saveClientInformation = (client: OAuthClientInformationMixed) => void (this.client = client);
  tokens = () => this.saved;
  saveTokens = (tokens: OAuthTokens) => void (this.saved = tokens);
  redirectToAuthorization = (url: URL) => void (this.signInUrl = url);
  saveCodeVerifier = (verifier: string) => void (this.verifier = verifier);
  codeVerifier = () => this.verifier;
}

beforeEach(async () => {
  keysSeen = new Set();
  api = await startHttpServer(() => (req, res) => {
    keysSeen.add(String(req.headers["x-api-key"]));
    const isKeyCheck = req.url === "/v1/locations/municipalities";
    res.writeHead(isKeyCheck ? 400 : 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(isKeyCheck
      ? { success: false, code: "VALIDATION_ERROR", message: "The 'region' parameter is required." }
      : { success: true, data: { locale: "es", locales: [], sources: [], count: 0, useClasses: [], crops: [] } }));
  });
  const endpoint = { apiUrl: api.origin, timeout: 5000 };
  mcp = await startHttpServer((origin) =>
    createRemoteHandler(endpoint, undefined, new OAuthServer({ secret: SECRET, issuer: origin }, endpoint)));
});

afterEach(async () => {
  await Promise.all([api.close(), mcp.close()]);
});

async function pasteKey(signInUrl: URL): Promise<string> {
  const page = await fetch(signInUrl);
  const request = /name="request" value="([^"]+)"/.exec(await page.text())?.[1] ?? "";
  const answer = await fetch(`${mcp.origin}/authorize`, {
    method: "POST",
    headers: { Cookie: page.headers.get("set-cookie")?.split(";")[0] ?? "" },
    body: new URLSearchParams({ request, api_key: API_KEY, action: "connect" }),
    redirect: "manual",
  });
  return new URL(answer.headers.get("location") ?? "").searchParams.get("code") ?? "";
}

describe("the official MCP client", () => {
  it("lists the tools without signing in, signs in on the first call and refreshes on its own", async () => {
    const app = new LocalApp();
    const transport = new StreamableHTTPClientTransport(new URL(`${mcp.origin}/mcp`), { authProvider: app });
    const client = new Client({ name: "test-app", version: "1.0.0" });
    await client.connect(transport);
    expect((await client.listTools()).tools.length).toBeGreaterThan(0);

    await expect(client.callTool(TOOL)).rejects.toBeInstanceOf(UnauthorizedError);
    expect(app.signInUrl?.searchParams.get("resource")).toBe(`${mcp.origin}/mcp`);

    await transport.finishAuth(await pasteKey(app.signInUrl!));
    expect((await client.callTool(TOOL)).isError).toBeFalsy();
    expect(keysSeen).toEqual(new Set([API_KEY]));

    const { access_token: firstToken } = app.tokens()!;
    app.saveTokens({ ...app.tokens()!, access_token: "pgat_no-longer-valid" });
    expect((await client.callTool(TOOL)).isError).toBeFalsy();
    expect(app.tokens()?.access_token).not.toBe(firstToken);
    await client.close();
  });
});
