import type { IncomingMessage, ServerResponse } from "node:http";
import {
  InvalidClientMetadataError,
  OAuthError,
  ServerError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { sendJson, type Headers } from "../http-io.js";
import type { EndpointConfig } from "../server.js";
import { ClientDirectory } from "./clients.js";
import type { OAuthConfig } from "./config.js";
import { readForm, readText } from "./form.js";
import {
  AUTHORIZATION_SERVER_PATH,
  AUTHORIZE_PATH,
  authorizationServerMetadata,
  REGISTER_PATH,
  RESOURCE_METADATA_PATH,
  RESOURCE_METADATA_ROOT_PATH,
  resourceMetadata,
  REVOKE_PATH,
  TOKEN_PATH,
} from "./metadata.js";
import { Sealer } from "./sealer.js";
import { SignIn } from "./sign-in.js";
import { TokenDesk } from "./tokens.js";

type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<void> | void;
type Route = Partial<Record<string, Handler>>;

const NO_STORE: Headers = { "Cache-Control": "no-store" };
const METADATA_HEADERS: Headers = { "Cache-Control": "public, max-age=300" };
const STATUS_BY_ERROR = new Map([
  ["server_error", 500],
  ["temporarily_unavailable", 503],
]);

function sendOAuthError(res: ServerResponse, error: OAuthError): void {
  sendJson(res, STATUS_BY_ERROR.get(error.errorCode) ?? 400, error.toResponseObject(), NO_STORE);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidClientMetadataError("The client metadata must be JSON");
  }
}

function serveMetadata(document: unknown): Route {
  return { GET: (_req, res) => sendJson(res, 200, document, METADATA_HEADERS) };
}

export class OAuthServer {
  private readonly routes: Map<string, Route>;
  private readonly tokens: TokenDesk;

  constructor(
    private readonly config: OAuthConfig,
    endpoint: EndpointConfig,
    private readonly log: (msg: string) => void = () => {},
  ) {
    const { issuer } = config;
    const sealer = new Sealer(config.secret);
    const clients = new ClientDirectory(sealer);
    const signIn = new SignIn({ issuer, endpoint, sealer, clients });
    this.tokens = new TokenDesk({ issuer, endpoint, sealer });
    const resource = serveMetadata(resourceMetadata(issuer));
    this.routes = new Map<string, Route>([
      [RESOURCE_METADATA_PATH, resource],
      [RESOURCE_METADATA_ROOT_PATH, resource],
      [AUTHORIZATION_SERVER_PATH, serveMetadata(authorizationServerMetadata(issuer))],
      [AUTHORIZE_PATH, {
        GET: (req, res, url) => signIn.show(req, res, url),
        POST: (req, res) => signIn.submit(req, res),
      }],
      [REGISTER_PATH, {
        POST: async (req, res) => sendJson(res, 201, clients.register(parseJson(await readText(req))), NO_STORE),
      }],
      [TOKEN_PATH, {
        POST: async (req, res) => sendJson(res, 200, await this.tokens.exchange(await readForm(req)), NO_STORE),
      }],
      [REVOKE_PATH, {
        POST: async (req, res) => {
          this.tokens.revoke(await readForm(req));
          sendJson(res, 200, {}, NO_STORE);
        },
      }],
    ]);
  }

  isBrowserPage(pathname: string): boolean {
    return pathname === AUTHORIZE_PATH;
  }

  async handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    const route = this.routes.get(url.pathname);
    if (!route) return false;
    const startedAt = Date.now();
    res.on("close", () => this.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - startedAt}ms`));
    const handler = route[req.method ?? ""];
    if (!handler) {
      sendJson(res, 405, { error: "Method not allowed" }, { Allow: [...Object.keys(route), "OPTIONS"].join(", ") });
      return true;
    }
    try {
      await handler(req, res, url);
    } catch (error) {
      this.answerFailure(res, url, error);
    }
    return true;
  }

  isAccessToken(credential: string): boolean {
    return this.tokens.isAccessToken(credential);
  }

  apiKeyOf(accessToken: string): string | null {
    return this.tokens.apiKeyOf(accessToken);
  }

  challenge(failure?: string): string {
    const pointer = `resource_metadata="${this.config.issuer}${RESOURCE_METADATA_PATH}"`;
    if (!failure) return `Bearer ${pointer}`;
    return `Bearer error="invalid_token", error_description="${failure}", ${pointer}`;
  }

  private answerFailure(res: ServerResponse, url: URL, error: unknown): void {
    if (error instanceof OAuthError) {
      sendOAuthError(res, error);
      return;
    }
    this.log(`${url.pathname} failed: ${error instanceof Error ? error.message : String(error)}`);
    sendOAuthError(res, new ServerError("Internal server error"));
  }
}
