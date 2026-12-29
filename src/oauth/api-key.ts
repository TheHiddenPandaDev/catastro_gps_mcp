import { CatastroGPSClient, type CatastroGPSApiError } from "../client/catastrogps-api.js";
import type { EndpointConfig } from "../server.js";
import { REMOTE_USER_AGENT } from "../version.js";

export type KeyVerdict = "valid" | "malformed" | "refused" | "suspended" | "map-key" | "unavailable";

const KEY_CHECK_TIMEOUT_MS = 8000;
const PLAUSIBLE_KEY = /^[\x21-\x7e]{1,200}$/;

const VERDICT_BY_CODE = new Map<string, KeyVerdict>([
  ["VALIDATION_ERROR", "valid"],
  ["KEY_AUTH_004", "valid"],
  ["KEY_RATE_002", "valid"],
  ["KEY_AUTH_001", "refused"],
  ["KEY_AUTH_002", "refused"],
  ["KEY_AUTH_003", "refused"],
  ["KEY_SUSP_001", "suspended"],
  ["KEY_MAP_001", "map-key"],
]);

export async function checkApiKey(endpoint: EndpointConfig, apiKey: string): Promise<KeyVerdict> {
  if (!PLAUSIBLE_KEY.test(apiKey)) return "malformed";
  const timeout = Math.min(endpoint.timeout, KEY_CHECK_TIMEOUT_MS);
  const client = new CatastroGPSClient({ ...endpoint, timeout, apiKey, userAgent: REMOTE_USER_AGENT });
  try {
    await client.probeKey();
    return "valid";
  } catch (error) {
    return VERDICT_BY_CODE.get((error as CatastroGPSApiError).code) ?? "unavailable";
  }
}
