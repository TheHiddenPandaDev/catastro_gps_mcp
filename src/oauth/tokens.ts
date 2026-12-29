import { createHash, timingSafeEqual } from "node:crypto";
import {
  InvalidClientError,
  InvalidGrantError,
  TemporarilyUnavailableError,
  UnsupportedGrantTypeError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { EndpointConfig } from "../server.js";
import { checkApiKey } from "./api-key.js";
import { clientHash } from "./clients.js";
import type { Form } from "./form.js";
import { GrantLedger } from "./grant-ledger.js";
import { requireOwnResource, resourceOf } from "./metadata.js";
import { hasPrefix, type RefreshGrant, type Sealer } from "./sealer.js";

export const ACCESS_LIFETIME_MS = 60 * 60 * 1000;
export const REFRESH_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

const MS_PER_SECOND = 1000;
const CODE_STEP = 0;
const CODE_VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

interface TokenOptions {
  issuer: string;
  endpoint: EndpointConfig;
  sealer: Sealer;
}

function answersChallenge(codeVerifier: string, codeChallenge: string): boolean {
  if (!CODE_VERIFIER.test(codeVerifier)) return false;
  const answer = createHash("sha256").update(codeVerifier).digest();
  return timingSafeEqual(answer, Buffer.from(codeChallenge, "base64url"));
}

export class TokenDesk {
  private readonly ledger = new GrantLedger(REFRESH_LIFETIME_MS);

  constructor(private readonly options: TokenOptions) {}

  async exchange(form: Form): Promise<Record<string, unknown>> {
    const grantType = form.required("grant_type");
    if (grantType === "authorization_code") return this.exchangeCode(form);
    if (grantType === "refresh_token") return this.exchangeRefresh(form);
    throw new UnsupportedGrantTypeError("grant_type must be authorization_code or refresh_token");
  }

  revoke(form: Form): void {
    const token = form.required("token");
    const clientId = form.required("client_id");
    const { sealer } = this.options;
    const grant = sealer.open("refresh", token) ?? sealer.open("access", token);
    if (!grant) return;
    if (grant.clientHash !== clientHash(clientId)) throw new InvalidClientError("The token belongs to another client");
    this.ledger.revoke(grant.grantId);
  }

  isAccessToken(credential: string): boolean {
    return hasPrefix("access", credential);
  }

  apiKeyOf(accessToken: string): string | null {
    const access = this.options.sealer.open("access", accessToken);
    if (!access || access.resource !== resourceOf(this.options.issuer)) return null;
    return this.ledger.isRevoked(access.grantId) ? null : access.apiKey;
  }

  private exchangeCode(form: Form): Record<string, unknown> {
    const code = this.options.sealer.open("code", form.required("code"));
    const codeVerifier = form.required("code_verifier");
    const client = clientHash(form.required("client_id"));
    const redirectUri = form.optional("redirect_uri");
    if (!code || code.clientHash !== client) throw new InvalidGrantError("The code is not valid or has expired");
    if (redirectUri !== undefined && redirectUri !== code.redirectUri) {
      throw new InvalidGrantError("redirect_uri does not match the one of the code");
    }
    if (!answersChallenge(codeVerifier, code.codeChallenge)) {
      throw new InvalidGrantError("code_verifier does not match the code_challenge");
    }
    requireOwnResource(form.optional("resource"), this.options.issuer);
    this.spend(code.grantId, CODE_STEP);
    return this.issue(code.grantId, client, code.apiKey, CODE_STEP + 1);
  }

  private async exchangeRefresh(form: Form): Promise<Record<string, unknown>> {
    const refresh = this.options.sealer.open("refresh", form.required("refresh_token"));
    const client = clientHash(form.required("client_id"));
    if (!refresh || refresh.clientHash !== client || refresh.resource !== resourceOf(this.options.issuer)) {
      throw new InvalidGrantError("The refresh token is not valid or has expired");
    }
    requireOwnResource(form.optional("resource"), this.options.issuer);
    await this.requireLiveKey(refresh);
    this.spend(refresh.grantId, refresh.step);
    return this.issue(refresh.grantId, client, refresh.apiKey, refresh.step + 1);
  }

  private async requireLiveKey({ apiKey, grantId }: RefreshGrant): Promise<void> {
    const verdict = await checkApiKey(this.options.endpoint, apiKey);
    if (verdict === "valid") return;
    if (verdict === "unavailable") throw new TemporarilyUnavailableError("The API key could not be checked");
    this.ledger.revoke(grantId);
    throw new InvalidGrantError("The API key behind this sign-in no longer works");
  }

  private spend(grantId: string, step: number): void {
    if (!this.ledger.use(grantId, step)) throw new InvalidGrantError("Already used or revoked: sign in again");
  }

  private issue(grantId: string, client: string, apiKey: string, step: number): Record<string, unknown> {
    const { issuer, sealer } = this.options;
    const grant = { grantId, clientHash: client, resource: resourceOf(issuer), apiKey };
    return {
      access_token: sealer.seal("access", grant, ACCESS_LIFETIME_MS),
      token_type: "Bearer",
      expires_in: ACCESS_LIFETIME_MS / MS_PER_SECOND,
      refresh_token: sealer.seal("refresh", { ...grant, step }, REFRESH_LIFETIME_MS),
    };
  }
}
