import { parseUrl } from "../url.js";

export const DEFAULT_PUBLIC_URL = "https://mcp.parcelgps.com";
export const MIN_SECRET_BYTES = 32;

export interface OAuthConfig {
  secret: string;
  issuer: string;
}

export function loadOAuthConfig(log: (msg: string) => void): OAuthConfig | null {
  const secret = process.env.OAUTH_SECRET?.trim() ?? "";
  if (!secret) {
    log("OAuth sign-in is off: OAUTH_SECRET is not set");
    return null;
  }
  if (Buffer.byteLength(secret) < MIN_SECRET_BYTES) {
    log(`OAuth sign-in is off: OAUTH_SECRET needs at least ${MIN_SECRET_BYTES} bytes`);
    return null;
  }
  const publicUrl = parseUrl(process.env.MCP_PUBLIC_URL?.trim() || DEFAULT_PUBLIC_URL);
  if (!publicUrl) {
    log("OAuth sign-in is off: MCP_PUBLIC_URL is not a URL");
    return null;
  }
  return { secret, issuer: publicUrl.origin };
}
