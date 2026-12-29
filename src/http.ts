#!/usr/bin/env node
import { createServer as createHttpServer } from "node:http";
import { loadOAuthConfig } from "./oauth/config.js";
import { OAuthServer } from "./oauth/index.js";
import { loadEndpointConfig } from "./server.js";
import { createRemoteHandler, MCP_PATH } from "./remote.js";

const DEFAULT_PORT = 3001;

const log = (msg: string) => console.error(`[catastro-gps-mcp] ${msg}`);

function main(): void {
  const port = parseInt(process.env.MCP_PORT || process.env.PORT || "", 10) || DEFAULT_PORT;
  const endpoint = loadEndpointConfig();
  const oauthConfig = loadOAuthConfig(log);
  const oauth = oauthConfig && new OAuthServer(oauthConfig, endpoint, log);
  const httpServer = createHttpServer(createRemoteHandler(endpoint, log, oauth));
  httpServer.listen(port, () => {
    log(`Streamable HTTP server listening on :${port}${MCP_PATH}`);
  });
}

main();
