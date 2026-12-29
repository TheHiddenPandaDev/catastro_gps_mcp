import { createHash } from "node:crypto";
import {
  CustomOAuthError,
  InvalidClientError,
  InvalidClientMetadataError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { z } from "zod";
import { parseUrl } from "../url.js";
import { REMOTE_USER_AGENT } from "../version.js";
import { resolvesToPublicHost } from "./public-host.js";
import { isAllowedRedirectUri, redirectUriMatches } from "./redirect-uri.js";
import { hasPrefix, type Sealer } from "./sealer.js";

export const MAX_DOCUMENT_BYTES = 10 * 1024;
export const MAX_CACHED_CLIENTS = 200;
export const DEFAULT_CACHE_MS = 5 * 60 * 1000;
export const MAX_CACHE_MS = 24 * 60 * 60 * 1000;
export const MAX_REDIRECT_URIS_LENGTH = 2000;

const MAX_REDIRECT_URIS = 10;
const MAX_NAME_LENGTH = 200;
const FETCH_TIMEOUT_MS = 5000;
const MS_PER_SECOND = 1000;

const registrationSchema = z.object({
  redirect_uris: z.array(z.string()).min(1).max(MAX_REDIRECT_URIS),
  client_name: z.string().max(MAX_NAME_LENGTH).optional(),
});

const documentSchema = z.object({
  client_id: z.string(),
  client_name: z.string().min(1),
  redirect_uris: z.array(z.string()),
});

export interface OAuthClient {
  host: string | null;
  redirectUris: string[];
}

interface CachedClient {
  client: OAuthClient;
  expiresAt: number;
}

export function clientHash(clientId: string): string {
  return createHash("sha256").update(clientId).digest("base64url");
}

export function acceptsRedirect(client: OAuthClient, redirectUri: string): boolean {
  return client.redirectUris.some((registered) => redirectUriMatches(redirectUri, registered));
}

function cacheLifetimeMs(cacheControl: string | null): number {
  if (/no-store|no-cache/i.test(cacheControl ?? "")) return 0;
  const seconds = /max-age=(\d+)/i.exec(cacheControl ?? "")?.[1];
  return seconds === undefined ? DEFAULT_CACHE_MS : Math.min(Number(seconds) * MS_PER_SECOND, MAX_CACHE_MS);
}

async function readDocument(response: Response): Promise<unknown> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_DOCUMENT_BYTES) throw new RangeError("client metadata document too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function documentUrl(clientId: string): URL {
  const url = parseUrl(clientId);
  const isPlain = url?.href === clientId && url.protocol === "https:" && url.pathname !== "/";
  if (!isPlain || url.port || url.hash || url.username || url.password) {
    throw new InvalidClientError("client_id must be an https URL with a path, or a registered client");
  }
  return url;
}

export class ClientDirectory {
  private readonly cache = new Map<string, CachedClient>();

  constructor(private readonly sealer: Sealer) {}

  register(metadata: unknown): Record<string, unknown> {
    const parsed = registrationSchema.safeParse(metadata);
    if (!parsed.success) {
      throw new InvalidClientMetadataError(`redirect_uris must list 1 to ${MAX_REDIRECT_URIS} addresses`);
    }
    const { redirect_uris: redirectUris, client_name: clientName } = parsed.data;
    if (!redirectUris.every(isAllowedRedirectUri)) {
      throw new CustomOAuthError("invalid_redirect_uri", "Every redirect URI must use https, or http on localhost");
    }
    if (redirectUris.join("").length > MAX_REDIRECT_URIS_LENGTH) {
      throw new CustomOAuthError("invalid_redirect_uri", "The redirect URIs are too long");
    }
    return {
      client_id: this.sealer.seal("client", { redirectUris }),
      client_id_issued_at: Math.floor(Date.now() / MS_PER_SECOND),
      ...(clientName === undefined ? {} : { client_name: clientName }),
      redirect_uris: redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }

  async find(clientId: string): Promise<OAuthClient> {
    if (hasPrefix("client", clientId)) return this.registered(clientId);
    const cached = this.cache.get(clientId);
    if (cached && cached.expiresAt > Date.now()) return cached.client;
    return this.fetchClient(documentUrl(clientId));
  }

  private registered(clientId: string): OAuthClient {
    const registration = this.sealer.open("client", clientId);
    if (!registration) throw new InvalidClientError("Unknown client_id");
    return { host: null, redirectUris: registration.redirectUris };
  }

  private async fetchClient(url: URL): Promise<OAuthClient> {
    if (!(await resolvesToPublicHost(url.hostname))) {
      throw new InvalidClientError("The client metadata document is not on a public host");
    }
    try {
      const response = await fetch(url.href, {
        headers: { Accept: "application/json", "User-Agent": REMOTE_USER_AGENT },
        redirect: "error",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.status !== 200) throw new Error(`status ${response.status}`);
      const document = documentSchema.parse(await readDocument(response));
      if (document.client_id !== url.href) throw new Error("client_id does not match its URL");
      const client = { host: url.host, redirectUris: document.redirect_uris.filter(isAllowedRedirectUri) };
      this.keep(url.href, client, cacheLifetimeMs(response.headers.get("cache-control")));
      return client;
    } catch {
      throw new InvalidClientError("The client metadata document could not be read");
    }
  }

  private keep(clientId: string, client: OAuthClient, lifetimeMs: number): void {
    this.cache.delete(clientId);
    if (lifetimeMs === 0) return;
    const [oldest] = this.cache.keys();
    if (this.cache.size >= MAX_CACHED_CLIENTS) this.cache.delete(oldest);
    this.cache.set(clientId, { client, expiresAt: Date.now() + lifetimeMs });
  }
}
