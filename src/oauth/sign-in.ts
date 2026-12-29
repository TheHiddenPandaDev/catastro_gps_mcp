import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  InvalidRequestError,
  OAuthError,
  UnsupportedResponseTypeError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { EndpointConfig } from "../server.js";
import { checkApiKey, type KeyVerdict } from "./api-key.js";
import { acceptsRedirect, clientHash, type ClientDirectory, type OAuthClient } from "./clients.js";
import { Form, readForm } from "./form.js";
import { requireOwnResource } from "./metadata.js";
import { errorPage, sendPage, signInPage } from "./pages.js";
import { callerAddress, RateLimiter } from "./rate-limiter.js";
import { isLoopback } from "./redirect-uri.js";
import type { Sealer, SignInRequest } from "./sealer.js";

export const CODE_LIFETIME_MS = 60 * 1000;
export const PAGE_LIFETIME_MS = 30 * 60 * 1000;
export const LIMIT_WINDOW_MS = 5 * 60 * 1000;
export const MAX_PAGE_VIEWS = 60;
export const MAX_KEY_ATTEMPTS = 10;
export const BROWSER_COOKIE = "__Host-parcelgps-sign-in";

const RANDOM_ID_BYTES = 16;
const MS_PER_SECOND = 1000;
const CODE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const BROWSER_ID = new RegExp(`(?:^|;\\s*)${BROWSER_COOKIE}=([A-Za-z0-9_-]{22})(?:;|$)`);
const LOCAL_APP = "An app on this computer";
const EXPIRED_PAGE = "This page has expired. Go back to your app and connect again.";
const TOO_MANY = "Too many attempts. Wait a few minutes and try again.";

const KEY_PROBLEMS: Record<Exclude<KeyVerdict, "valid">, { status: number; error: string }> = {
  malformed: { status: 400, error: "This does not look like an API key. Copy it again, without spaces." },
  refused: { status: 400, error: "This API key is not valid. Check it and try again." },
  suspended: { status: 400, error: "This API key is suspended. Use another one." },
  "map-key": { status: 400, error: "This is a map key. Use a secret API key." },
  unavailable: { status: 503, error: "We could not check the key right now. Try again in a moment." },
};

type ReturnTarget = Pick<SignInRequest, "redirectUri" | "state">;

interface SignInOptions {
  issuer: string;
  endpoint: EndpointConfig;
  sealer: Sealer;
  clients: ClientDirectory;
}

function randomId(): string {
  return randomBytes(RANDOM_ID_BYTES).toString("base64url");
}

function browserIdOf(req: IncomingMessage): string | undefined {
  return BROWSER_ID.exec(req.headers.cookie ?? "")?.[1];
}

function appNameOf(client: OAuthClient, redirectUri: string): string {
  const uri = new URL(redirectUri);
  return client.host ?? (isLoopback(uri) ? LOCAL_APP : uri.host);
}

export class SignIn {
  private readonly pageViews = new RateLimiter(MAX_PAGE_VIEWS, LIMIT_WINDOW_MS);
  private readonly keyAttempts = new RateLimiter(MAX_KEY_ATTEMPTS, LIMIT_WINDOW_MS);

  constructor(private readonly options: SignInOptions) {}

  async show(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (this.isLimited(this.pageViews, req, res)) return;
    const form = new Form(url.searchParams);
    let clientId: string;
    let redirectUri: string;
    let client: OAuthClient;
    try {
      clientId = form.required("client_id");
      redirectUri = form.required("redirect_uri");
      client = await this.options.clients.find(clientId);
      if (!acceptsRedirect(client, redirectUri)) throw new InvalidRequestError("redirect_uri is not registered");
    } catch (error) {
      this.refuse(res, error);
      return;
    }
    try {
      const codeChallenge = this.codeChallengeOf(form);
      const browserId = browserIdOf(req) ?? randomId();
      const appName = appNameOf(client, redirectUri);
      const state = form.optional("state");
      const request = { clientHash: clientHash(clientId), redirectUri, codeChallenge, appName, browserId, state };
      this.sendForm(res, request, 200);
    } catch (error) {
      this.refuse(res, error, { redirectUri, state: url.searchParams.get("state") ?? undefined });
    }
  }

  async submit(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (this.isLimited(this.keyAttempts, req, res)) return;
    const form = await readForm(req);
    const request = this.options.sealer.open("signin", form.optional("request") ?? "");
    if (!request || request.browserId !== browserIdOf(req)) {
      sendPage(res, 400, errorPage({ message: EXPIRED_PAGE }));
      return;
    }
    if (form.optional("action") === "cancel") {
      this.goBack(res, request, { error: "access_denied", error_description: "The sign-in was cancelled" });
      return;
    }
    const apiKey = form.optional("api_key")?.trim() ?? "";
    const verdict = await checkApiKey(this.options.endpoint, apiKey);
    if (verdict !== "valid") {
      const { status, error } = KEY_PROBLEMS[verdict];
      this.sendForm(res, request, status, error);
      return;
    }
    this.goBack(res, request, { code: this.codeFor(request, apiKey) });
  }

  private codeChallengeOf(form: Form): string {
    if (form.required("response_type") !== "code") throw new UnsupportedResponseTypeError("response_type must be code");
    const codeChallenge = form.required("code_challenge");
    if (form.optional("code_challenge_method") !== "S256" || !CODE_CHALLENGE.test(codeChallenge)) {
      throw new InvalidRequestError("PKCE with code_challenge_method S256 is required");
    }
    requireOwnResource(form.optional("resource"), this.options.issuer);
    return codeChallenge;
  }

  private codeFor({ clientHash, redirectUri, codeChallenge }: SignInRequest, apiKey: string): string {
    const grant = { grantId: randomId(), clientHash, redirectUri, codeChallenge, apiKey };
    return this.options.sealer.seal("code", grant, CODE_LIFETIME_MS);
  }

  private sendForm(res: ServerResponse, request: SignInRequest, status: number, error?: string): void {
    const { appName, redirectUri, browserId } = request;
    const sealedRequest = this.options.sealer.seal("signin", request, PAGE_LIFETIME_MS);
    const lifetime = PAGE_LIFETIME_MS / MS_PER_SECOND;
    sendPage(res, status, signInPage({ appName, redirectUri, sealedRequest, error }), {
      "Set-Cookie": `${BROWSER_COOKIE}=${browserId}; Max-Age=${lifetime}; Path=/; HttpOnly; Secure; SameSite=Lax`,
    });
  }

  private returnUrl({ redirectUri, state }: ReturnTarget, answer: Record<string, string>): URL {
    const url = new URL(redirectUri);
    for (const [name, value] of Object.entries(answer)) url.searchParams.set(name, value);
    if (state !== undefined) url.searchParams.set("state", state);
    url.searchParams.set("iss", this.options.issuer);
    return url;
  }

  private goBack(res: ServerResponse, request: ReturnTarget, answer: Record<string, string>): void {
    const location = this.returnUrl(request, answer).href;
    res.writeHead(303, { Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    res.end();
  }

  private refuse(res: ServerResponse, error: unknown, target?: ReturnTarget): void {
    if (!(error instanceof OAuthError)) throw error;
    const answer = { error: error.errorCode, error_description: error.message };
    const url = target && this.returnUrl(target, answer);
    sendPage(res, 400, errorPage({ message: error.message, back: url && { host: url.host, href: url.href } }));
  }

  private isLimited(limiter: RateLimiter, req: IncomingMessage, res: ServerResponse): boolean {
    const seconds = limiter.secondsToWait(callerAddress(req));
    if (seconds === 0) return false;
    sendPage(res, 429, errorPage({ message: TOO_MANY }), { "Retry-After": String(seconds) });
    return true;
  }
}

