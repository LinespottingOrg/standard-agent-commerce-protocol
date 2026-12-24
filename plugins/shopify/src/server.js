import { createServer } from "node:http";
import { createShop, fixtureCatalog, FileStore } from "@agenttradestandard/sacp-shop";
import { verifyAppProxy, verifyWebhookHmac } from "./hmac.js";

const secret = process.env.SHOPIFY_API_SECRET || "";
const origin = process.env.SHOP_ORIGIN;
const privateJwk = JSON.parse(process.env.SACP_SHOP_PRIVATE_JWK || "null");
const agents = JSON.parse(process.env.SACP_AGENTS || "{}");

if (!origin || !origin.startsWith("https://") || !privateJwk) {
  console.error("Set SHOP_ORIGIN (https) and SACP_SHOP_PRIVATE_JWK. Secrets stay in the environment.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && !process.env.SACP_STORE_DIR) {
  console.error("Set SACP_STORE_DIR so nonce and idempotency records are shared by this process.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && !secret) {
  console.error("Set SHOPIFY_API_SECRET so app proxy and webhook HMAC checks can run.");
  process.exit(1);
}

const currency = process.env.SHOP_CURRENCY || "SEK";
const domain = process.env.SHOP_DOMAIN || "";
const adminToken = process.env.SHOPIFY_ADMIN_TOKEN || "";

function shopifyCatalog() {
  if (!adminToken || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)) return fixtureCatalog(currency);
  const base = `https://${domain}/admin/api/2024-10`;
  const headers = { "X-Shopify-Access-Token": adminToken, accept: "application/json" };
  const money = (amount) => {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount ?? ""));
    if (!match) return "0.00";
    return `${match[1]}.${(match[2] || "").padEnd(2, "0")}`;
  };
  const map = (product) => ({
    id: String(product.variants?.[0]?.id || product.id),
    name: String(product.title || ""),
    price: { amount: money(product.variants?.[0]?.price), currency },
    availability: product.status === "active" ? "in_stock" : "out_of_stock",
  });
  return {
    async search({ query = "", limit = 20 }) {
      const response = await fetch(`${base}/products.json?limit=${limit}&title=${encodeURIComponent(query)}`, { headers, redirect: "error" });
      if (!response.ok) return { items: [], nextOffset: null };
      const payload = await response.json();
      return { items: (payload.products || []).map(map), nextOffset: null };
    },
    async getProduct(id) {
      const response = await fetch(`${base}/variants/${encodeURIComponent(id)}.json`, { headers, redirect: "error" });
      if (!response.ok) return null;
      const payload = await response.json();
      const variant = payload.variant;
      if (!variant) return null;
      return {
        id: String(variant.id),
        name: String(variant.title || id),
        price: { amount: money(variant.price), currency },
        availability: "in_stock",
      };
    },
    async quoteShipping() {
      return { options: [{ method: "shopify", cost: { amount: "0.00", currency } }] };
    },
  };
}

const shop = createShop({
  origin,
  basePath: "/apps/sacp/v1",
  merchantName: process.env.SHOP_NAME || "Shopify shop",
  currency,
  catalog: shopifyCatalog(),
  shopPrivateJwk: privateJwk,
  agents,
  checkoutPath: "/checkout",
  store: process.env.SACP_STORE_DIR ? new FileStore(process.env.SACP_STORE_DIR) : undefined,
  allowInsecure: process.env.SACP_ALLOW_INSECURE === "1",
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
    const url = new URL(req.url, origin);
    const body = await readBody(req);
    if (url.pathname === "/webhooks/orders") {
      const hmac = req.headers["x-shopify-hmac-sha256"];
      if (!verifyWebhookHmac(body, hmac, secret)) {
        res.writeHead(401, { "content-type": "text/plain" });
        res.end("invalid hmac");
        return;
      }
      const order = JSON.parse(body.toString("utf8"));
      const note = (order.note_attributes || []).find((row) => row.name === "sacp_checkout_id");
      if (note?.value) await shop.markConfirmed(String(note.value), String(order.name || order.id || ""));
      res.writeHead(204);
      res.end();
      return;
    }
    const proxy = url.pathname.startsWith("/apps/sacp") || url.pathname.startsWith("/proxy");
    if (proxy && secret) {
      const query = Object.fromEntries(url.searchParams.entries());
      if (!verifyAppProxy(query, secret)) {
        res.writeHead(401, { "content-type": "application/problem+json" });
        res.end(JSON.stringify({
          type: "https://agenthandelstandard.se/api/#err-signature_invalid",
          title: "Signature invalid",
          status: 401,
          code: "signature_invalid",
          detail: "The Shopify app proxy HMAC did not verify.",
        }));
        return;
      }
    }
    const targetPath = url.pathname.replace(/^\/proxy/, "/apps/sacp");
    const response = await shop.handle({
      method: req.method,
      targetUri: `${origin}${targetPath}`,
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
