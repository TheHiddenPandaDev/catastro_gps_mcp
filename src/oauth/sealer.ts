import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_CONTEXT = "parcelgps-mcp-oauth-v1";

export interface SignInRequest {
  clientHash: string;
  redirectUri: string;
  codeChallenge: string;
  appName: string;
  browserId: string;
  state?: string;
}

export interface CodeGrant {
  grantId: string;
  clientHash: string;
  redirectUri: string;
  codeChallenge: string;
  apiKey: string;
}

export interface AccessGrant {
  grantId: string;
  clientHash: string;
  resource: string;
  apiKey: string;
}

export interface RefreshGrant extends AccessGrant {
  step: number;
}

interface SealedPayloads {
  client: { redirectUris: string[] };
  signin: SignInRequest;
  code: CodeGrant;
  access: AccessGrant;
  refresh: RefreshGrant;
}

export type SealedKind = keyof SealedPayloads;

const PREFIXES: Record<SealedKind, string> = {
  client: "pgcl_",
  signin: "pgsi_",
  code: "pgco_",
  access: "pgat_",
  refresh: "pgrt_",
};

export function hasPrefix(kind: SealedKind, token: string): boolean {
  return token.startsWith(PREFIXES[kind]);
}

export class Sealer {
  private readonly keys = new Map<SealedKind, Buffer>();

  constructor(secret: string) {
    for (const kind of Object.keys(PREFIXES) as SealedKind[]) {
      this.keys.set(kind, Buffer.from(hkdfSync("sha256", secret, KEY_CONTEXT, kind, KEY_BYTES)));
    }
  }

  seal<K extends SealedKind>(kind: K, payload: SealedPayloads[K], lifetimeMs?: number): string {
    const expiresAt = lifetimeMs === undefined ? null : Date.now() + lifetimeMs;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.keyOf(kind), iv);
    const content = Buffer.concat([cipher.update(JSON.stringify({ payload, expiresAt }), "utf8"), cipher.final()]);
    return PREFIXES[kind] + Buffer.concat([iv, content, cipher.getAuthTag()]).toString("base64url");
  }

  open<K extends SealedKind>(kind: K, token: string): SealedPayloads[K] | null {
    const text = this.decrypt(kind, token);
    if (text === null) return null;
    const { payload, expiresAt } = JSON.parse(text) as { payload: SealedPayloads[K]; expiresAt: number | null };
    return expiresAt !== null && expiresAt <= Date.now() ? null : payload;
  }

  private keyOf(kind: SealedKind): Buffer {
    return this.keys.get(kind)!;
  }

  private decrypt(kind: SealedKind, token: string): string | null {
    if (!hasPrefix(kind, token)) return null;
    const encoded = token.slice(PREFIXES[kind].length);
    const sealed = Buffer.from(encoded, "base64url");
    if (sealed.length <= IV_BYTES + TAG_BYTES || sealed.toString("base64url") !== encoded) return null;
    const decipher = createDecipheriv(ALGORITHM, this.keyOf(kind), sealed.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(sealed.subarray(-TAG_BYTES));
    try {
      const content = decipher.update(sealed.subarray(IV_BYTES, -TAG_BYTES), undefined, "utf8");
      return content + decipher.final("utf8");
    } catch {
      return null;
    }
  }
}
