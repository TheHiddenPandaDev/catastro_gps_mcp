import { InvalidTargetError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { DEVELOPERS_URL, MCP_PATH } from "../remote.js";
import { parseUrl } from "../url.js";

export const AUTHORIZE_PATH = "/authorize";
export const TOKEN_PATH = "/token";
export const REGISTER_PATH = "/register";
export const REVOKE_PATH = "/revoke";
export const AUTHORIZATION_SERVER_PATH = "/.well-known/oauth-authorization-server";
export const RESOURCE_METADATA_ROOT_PATH = "/.well-known/oauth-protected-resource";
export const RESOURCE_METADATA_PATH = `${RESOURCE_METADATA_ROOT_PATH}${MCP_PATH}`;

export function resourceOf(issuer: string): string {
  return `${issuer}${MCP_PATH}`;
}

export function requireOwnResource(requested: string | undefined, issuer: string): void {
  if (requested === undefined || parseUrl(requested)?.href === resourceOf(issuer)) return;
  throw new InvalidTargetError(`resource must be ${resourceOf(issuer)}`);
}

export function resourceMetadata(issuer: string) {
  return {
    resource: resourceOf(issuer),
    resource_name: "Parcel GPS",
    resource_documentation: DEVELOPERS_URL,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
  };
}

export function authorizationServerMetadata(issuer: string) {
  return {
    issuer,
    authorization_endpoint: `${issuer}${AUTHORIZE_PATH}`,
    token_endpoint: `${issuer}${TOKEN_PATH}`,
    registration_endpoint: `${issuer}${REGISTER_PATH}`,
    revocation_endpoint: `${issuer}${REVOKE_PATH}`,
    service_documentation: DEVELOPERS_URL,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}
