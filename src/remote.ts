import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { readBody, sendJson, type Headers } from "./http-io.js";
import type { OAuthServer } from "./oauth/index.js";
import { createServer, sessionConfig, type EndpointConfig } from "./server.js";
import { parseUrl } from "./url.js";
import { REMOTE_USER_AGENT, SERVER_NAME, SERVER_VERSION } from "./version.js";

export const MCP_PATH = "/mcp";
export const DEVELOPERS_URL = "https://www.parcelgps.com/developers";
export const MAX_BODY_BYTES = 1024 * 1024;

const BEARER_PREFIX = /^bearer\s+/i;
const JSONRPC_PARSE_ERROR = -32700;
const JSONRPC_SERVER_ERROR = -32000;
const EXPIRED_TOKEN = "The access token is not valid or has expired";

type Log = (msg: string) => void;

interface RemoteOptions {
  endpoint: EndpointConfig;
  log: Log;
  oauth: OAuthServer | null;
}

interface RpcMessage {
  method?: string;
  params?: { name?: string; clientInfo?: { name?: string; version?: string } };
}

interface Credential {
  apiKey?: string;
  isExpired: boolean;
}

function bearerToken(headers: IncomingHttpHeaders): string | null {
  const authorization = headers.authorization?.trim();
  if (!authorization || !BEARER_PREFIX.test(authorization)) return null;
  return authorization.replace(BEARER_PREFIX, "").trim();
}

export function apiKeyFromRequest(headers: IncomingHttpHeaders, url: URL): string | undefined {
  const bearer = bearerToken(headers);
  if (bearer !== null) return bearer || undefined;
  const header = headers["x-api-key"];
  const fromHeader = (Array.isArray(header) ? header[0] : header)?.trim();
  if (fromHeader) return fromHeader;
  return url.searchParams.get("api_key")?.trim() || undefined;
}

export function callsATool(body: unknown): boolean {
  const messages = (Array.isArray(body) ? body : [body]) as RpcMessage[];
  return messages.some((m) => m?.method === "tools/call");
}

export function describeRpc(body: unknown): string {
  const messages = (Array.isArray(body) ? body : [body]) as RpcMessage[];
  return messages
    .map((m) => {
      if (m?.method === "tools/call") return `tools/call:${m.params?.name ?? "?"}`;
      if (m?.method === "initialize") {
        const client = m.params?.clientInfo;
        return `initialize:${client?.name ?? "?"}/${client?.version ?? "?"}`;
      }
      return m?.method ?? "response";
    })
    .join(",");
}

function rpcError(res: ServerResponse, status: number, code: number, message: string, headers: Headers = {}): void {
  sendJson(res, status, { jsonrpc: "2.0", error: { code, message }, id: null }, headers);
}

function setCors(res: ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-API-Key, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  );
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, WWW-Authenticate");
}

function discoveryConfig(endpoint: EndpointConfig, body: unknown) {
  return callsATool(body) ? null : { ...endpoint, apiKey: "" };
}

function challenge(oauth: OAuthServer | null, failure?: string): Headers {
  return oauth ? { "WWW-Authenticate": oauth.challenge(failure) } : {};
}

function credentialOf(req: IncomingMessage, url: URL, oauth: OAuthServer | null): Credential {
  const bearer = bearerToken(req.headers);
  if (!oauth || !bearer || !oauth.isAccessToken(bearer)) {
    return { apiKey: apiKeyFromRequest(req.headers, url), isExpired: false };
  }
  const apiKey = oauth.apiKeyOf(bearer);
  return apiKey === null ? { isExpired: true } : { apiKey, isExpired: false };
}

async function handleMcpPost(req: IncomingMessage, res: ServerResponse, url: URL, options: RemoteOptions) {
  const { endpoint, log, oauth } = options;
  const startedAt = Date.now();
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req, MAX_BODY_BYTES));
  } catch (error) {
    const tooLarge = error instanceof RangeError;
    rpcError(res, tooLarge ? 413 : 400, JSONRPC_PARSE_ERROR, tooLarge ? "Request body too large" : "Invalid JSON");
    return;
  }
  const rpc = describeRpc(body);

  const { apiKey, isExpired } = credentialOf(req, url, oauth);
  if (isExpired) {
    rpcError(res, 401, JSONRPC_SERVER_ERROR, EXPIRED_TOKEN, challenge(oauth, EXPIRED_TOKEN));
    log(`POST ${MCP_PATH} ${rpc} 401 ${Date.now() - startedAt}ms`);
    return;
  }
  const config = sessionConfig(endpoint, apiKey) ?? discoveryConfig(endpoint, body);
  if (!config) {
    rpcError(
      res,
      401,
      JSONRPC_SERVER_ERROR,
      `Your own Parcel GPS API key is required, in a header: "Authorization: Bearer <key>" or "X-API-Key: <key>". ` +
        `Free key (25 calls/month): ${DEVELOPERS_URL}`,
      challenge(oauth),
    );
    log(`POST ${MCP_PATH} ${rpc} 401 ${Date.now() - startedAt}ms`);
    return;
  }

  const server = createServer({ ...config, userAgent: REMOTE_USER_AGENT });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
    log(`POST ${MCP_PATH} ${rpc} ${res.statusCode} ${Date.now() - startedAt}ms`);
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}

export function createRemoteHandler(endpoint: EndpointConfig, log: Log = () => {}, oauth: OAuthServer | null = null) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = parseUrl(req.url || "/", "http://localhost");
    if (!url) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    if (!oauth?.isBrowserPage(url.pathname)) setCors(res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (await oauth?.handle(req, res, url)) return;
    if (url.pathname === "/health") {
      sendJson(res, 200, { status: "ok", server: SERVER_NAME, version: SERVER_VERSION });
      return;
    }
    if (url.pathname === "/" && req.method === "GET") {
      res.writeHead(302, { Location: DEVELOPERS_URL });
      res.end();
      return;
    }
    if (url.pathname !== MCP_PATH) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      rpcError(res, 405, JSONRPC_SERVER_ERROR, "Method not allowed: this server is stateless, use POST");
      return;
    }

    try {
      await handleMcpPost(req, res, url, { endpoint, log, oauth });
    } catch (error) {
      log(`POST ${MCP_PATH} failed: ${error instanceof Error ? error.message : String(error)}`);
      if (!res.headersSent) rpcError(res, 500, JSONRPC_SERVER_ERROR, "Internal server error");
    }
  };
}
