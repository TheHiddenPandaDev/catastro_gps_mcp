import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { DEVELOPERS_URL } from "../remote.js";
import type { Headers } from "../http-io.js";
import { isLoopback } from "./redirect-uri.js";

const STYLE = `
:root{color-scheme:light dark;--ink:#111827;--soft:#4b5563;--line:#9ca3af;--paper:#fff;--ground:#f3f4f6;--brand:#1e40af;
--link:#1e40af;--bad:#b91c1c}
@media(prefers-color-scheme:dark){:root{--ink:#f9fafb;--soft:#d1d5db;--line:#6b7280;--paper:#1f2937;--ground:#111827;
--link:#93c5fd;--bad:#fca5a5}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--ground);color:var(--ink);
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:420px;padding:32px;background:var(--paper);border-radius:16px;overflow-wrap:anywhere}
.brand{margin:0 0 24px;font-weight:700;color:var(--link)}
h1{margin:0 0 8px;font-size:24px;line-height:1.25}
p{margin:0 0 16px}
a{color:var(--link)}
label{display:block;margin:24px 0 8px;font-weight:600}
input{width:100%;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:8px;background:transparent;
color:inherit;font:inherit}
button{width:100%;min-height:48px;margin-top:16px;border:0;border-radius:8px;background:var(--brand);color:#fff;
font:inherit;font-weight:600;cursor:pointer}
button.quiet{margin-top:8px;background:transparent;color:var(--soft)}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.error{margin:8px 0 0;color:var(--bad)}
.soft{margin:16px 0 0;color:var(--soft);font-size:14px}
`;

const STYLE_HASH = createHash("sha256").update(STYLE).digest("base64");

const PAGE_HEADERS: Headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    `default-src 'none'; style-src 'sha256-${STYLE_HASH}'; base-uri 'none'; frame-ancestors 'none'`,
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export interface SignInView {
  appName: string;
  redirectUri: string;
  sealedRequest: string;
  error?: string;
}

export interface ErrorView {
  message: string;
  back?: { host: string; href: string };
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
}

function layout(title: string, content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - Parcel GPS</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<p class="brand">Parcel GPS</p>
${content}
</main>
</body>
</html>
`;
}

function returnNotice(redirectUri: string): string {
  const uri = new URL(redirectUri);
  const host = `<strong>${escapeHtml(uri.host)}</strong>`;
  if (!isLoopback(uri)) return `You will go back to ${host}.`;
  return `You will go back to ${host}, an app on this computer. Continue only if you started this yourself.`;
}

export function signInPage({ appName, redirectUri, sealedRequest, error }: SignInView): string {
  const failure = error ? `<p class="error" id="key-error" role="alert">${escapeHtml(error)}</p>` : "";
  const described = error ? ' aria-invalid="true" aria-describedby="key-error"' : "";
  return layout("Connect", `<h1>Connect to Parcel GPS</h1>
<p><strong>${escapeHtml(appName)}</strong> wants to look up parcels with your API key.
Each call counts in your plan.</p>
<p>${returnNotice(redirectUri)}</p>
<form method="post" action="/authorize">
<input type="hidden" name="request" value="${escapeHtml(sealedRequest)}">
<label for="api-key">Your API key</label>
<input id="api-key" name="api_key" type="password" autocomplete="off" spellcheck="false" required autofocus${described}>
${failure}
<button name="action" value="connect">Connect</button>
<button class="quiet" name="action" value="cancel" formnovalidate>Cancel</button>
</form>
<p class="soft">No key yet?
<a href="${DEVELOPERS_URL}" target="_blank" rel="noopener noreferrer">Get a free API key</a></p>`);
}

export function errorPage({ message, back }: ErrorView): string {
  const link = back ? `\n<p><a href="${escapeHtml(back.href)}">Go back to ${escapeHtml(back.host)}</a></p>` : "";
  return layout("Sign-in problem", `<h1>We could not connect</h1>
<p>${escapeHtml(message)}</p>${link}`);
}

export function sendPage(res: ServerResponse, status: number, html: string, headers: Headers = {}): void {
  res.writeHead(status, { ...PAGE_HEADERS, ...headers });
  res.end(html);
}
