import { createShop, fixtureCatalog } from "../../../../packages/sacp-shop/src/index.js";

class KvStore {
  constructor(kv) {
    this.kv = kv;
  }

  async get(bucket, key) {
    return this.kv.get(`${bucket}:${key}`);
  }

  async set(bucket, key, value, expiresAt) {
    await this.kv.put(`${bucket}:${key}`, value, { expiration: expiresAt });
  }

  async addIfAbsent(bucket, key, value, expiresAt) {
    const name = `${bucket}:${key}`;
    const existing = await this.kv.get(name);
    if (existing !== null) return false;
    await this.kv.put(name, value, { expiration: expiresAt });
    return true;
  }

  async delete(bucket, key) {
    await this.kv.delete(`${bucket}:${key}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== "https:") {
      return Response.json({ title: "Invalid request", status: 400, code: "invalid_request" }, { status: 400 });
    }
    if (!env.SACP_KV) {
      return Response.json({
        type: "https://agenthandelstandard.se/api/#err-service_unavailable",
        title: "Service unavailable",
        status: 503,
        code: "service_unavailable",
        detail: "Bind SACP_KV before serving checkout.",
      }, { status: 503 });
    }
    const privateJwk = JSON.parse(env.SACP_SHOP_PRIVATE_JWK || "null");
    if (!privateJwk || !env.SHOP_ORIGIN) {
      return Response.json({ title: "Service unavailable", status: 503, code: "service_unavailable" }, { status: 503 });
    }
    const shop = createShop({
      origin: env.SHOP_ORIGIN,
      basePath: "/sacp/v1",
      merchantName: env.SHOP_NAME || "Example shop",
      currency: env.SHOP_CURRENCY || "SEK",
      catalog: fixtureCatalog(env.SHOP_CURRENCY || "SEK"),
      shopPrivateJwk: privateJwk,
      agents: JSON.parse(env.SACP_AGENTS || "{}"),
      checkoutPath: env.CHECKOUT_PATH || "/checkout",
      store: new KvStore(env.SACP_KV),
    });
    return shop.fetch(request);
  },
};
