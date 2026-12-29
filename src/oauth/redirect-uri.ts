import { parseUrl } from "../url.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLoopback(uri: URL): boolean {
  return LOOPBACK_HOSTS.has(uri.hostname);
}

export function isAllowedRedirectUri(value: string): boolean {
  const uri = parseUrl(value);
  if (!uri || value.includes("#") || uri.username || uri.password) return false;
  return uri.protocol === "https:" || (uri.protocol === "http:" && isLoopback(uri));
}

function withoutPort(uri: URL): string {
  const copy = new URL(uri);
  copy.port = "";
  return copy.href;
}

export function redirectUriMatches(requested: string, registered: string): boolean {
  if (requested === registered) return true;
  const requestedUri = parseUrl(requested);
  const registeredUri = parseUrl(registered);
  if (!requestedUri || !registeredUri || !isLoopback(requestedUri) || !isAllowedRedirectUri(requested)) return false;
  return withoutPort(requestedUri) === withoutPort(registeredUri);
}
