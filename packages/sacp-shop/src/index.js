export { createShop, fixtureCatalog, agentReference } from "./shop.js";
export { MemoryStore } from "./store.js";
export { FileStore } from "./file-store.js";
export {
  verifyHttpSignature,
  signHttpMessage,
  jwkThumbprint,
  publicJwk,
  contentDigest,
  digestMatches,
  buildSignatureBase,
  parseSignatureInput,
  REQUEST_TAG,
  WEBHOOK_TAG,
} from "./signature.js";
export { inspectWebhookUrl, isBlockedAddress, assertPublicHttps, pinnedRequest } from "./ssrf.js";
export { jcs } from "./jcs.js";

import { createShop } from "./shop.js";

/**
 * Connect-style middleware. HTTPS is required unless the shop was constructed
 * with allowInsecure for a local test. X-Forwarded-Proto is ignored unless
 * trustProxy is set, because a client can spoof that header.
 */
export function sacpMiddleware(shop, { trustProxy = false } = {}) {
  return async function sacp(req, res, next) {
    const host = req.headers.host;
    if (!host) {
      res.writeHead(400, { "content-type": "application/problem+json" });
      res.end(JSON.stringify({ type: "about:blank", title: "Invalid request", status: 400, code: "invalid_request" }));
      return;
    }
    const encrypted = Boolean(req.socket?.encrypted);
    const forwarded = trustProxy && req.headers["x-forwarded-proto"] === "https";
    const proto = encrypted || forwarded ? "https" : "http";
    const target = `${proto}://${host}${req.url}`;
    const pathname = new URL(target).pathname;
    const discovery = pathname.startsWith("/.well-known/");
    const owned = discovery || pathname === shop.basePath || pathname.startsWith(`${shop.basePath}/`);
    if (!owned) {
      if (typeof next === "function") next();
      return;
    }
    if (proto !== "https" && !discovery && !shop.allowInsecure) {
      res.writeHead(400, { "content-type": "application/problem+json", "x-content-type-options": "nosniff" });
      res.end(JSON.stringify({
        type: "https://agenthandelstandard.se/api/#err-invalid_request",
        title: "Invalid request",
        status: 400,
        code: "invalid_request",
        detail: "API calls require https.",
      }));
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const response = await shop.handle({
      method: req.method,
      targetUri: target,
      headers: req.headers,
      body: Buffer.concat(chunks),
    });
    res.writeHead(response.status, response.headers);
    res.end(response.body);
  };
}

export { createShop as createSacpShop };
