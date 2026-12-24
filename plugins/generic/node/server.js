import { createServer } from "node:http";
import { createShop, fixtureCatalog, FileStore } from "@agenttradestandard/sacp-shop";

const origin = process.env.SHOP_ORIGIN;
const privateJwk = JSON.parse(process.env.SACP_SHOP_PRIVATE_JWK || "null");
const agents = JSON.parse(process.env.SACP_AGENTS || "{}");
const allowInsecure = process.env.SACP_ALLOW_INSECURE === "1";

if (!origin || (!origin.startsWith("https://") && !allowInsecure) || !privateJwk) {
  console.error("Set SHOP_ORIGIN and SACP_SHOP_PRIVATE_JWK in the environment.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && !process.env.SACP_STORE_DIR) {
  console.error("Set SACP_STORE_DIR. The memory nonce store is not used in production.");
  process.exit(1);
}

const shop = createShop({
  origin,
  basePath: "/sacp/v1",
  merchantName: process.env.SHOP_NAME || "Example shop",
  currency: process.env.SHOP_CURRENCY || "SEK",
  catalog: fixtureCatalog(process.env.SHOP_CURRENCY || "SEK"),
  shopPrivateJwk: privateJwk,
  agents,
  checkoutPath: process.env.CHECKOUT_PATH || "/checkout",
  store: process.env.SACP_STORE_DIR ? new FileStore(process.env.SACP_STORE_DIR) : undefined,
  allowInsecure,
});

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1048576) {
        reject(new Error("too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  try {
    const forwarded = process.env.SACP_TRUST_PROXY === "1" && req.headers["x-forwarded-proto"] === "https";
    const proto = req.socket.encrypted || forwarded ? "https" : "http";
    if (proto !== "https" && !allowInsecure && !req.url.startsWith("/.well-known/")) {
      res.writeHead(400, { "content-type": "application/problem+json" });
      res.end(JSON.stringify({ title: "Invalid request", status: 400, code: "invalid_request", detail: "API calls require https." }));
      return;
    }
    const host = req.headers.host || new URL(origin).host;
    const body = await readBody(req);
    const response = await shop.handle({
      method: req.method,
      targetUri: `${proto}://${host}${req.url}`,
      headers: req.headers,
      body,
    });
    res.writeHead(response.status, response.headers);
    res.end(response.body);
  } catch {
    res.writeHead(500, { "content-type": "application/problem+json" });
    res.end(JSON.stringify({ title: "Internal error", status: 500, code: "internal_error" }));
  }
});

server.listen(Number(process.env.PORT || 8080));
