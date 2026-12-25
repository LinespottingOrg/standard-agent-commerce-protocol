import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createShop, fixtureCatalog } from "../src/shop.js";
import { MemoryStore } from "../src/store.js";
import { signHttpMessage } from "../src/signature.js";

async function agentKey() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return crypto.subtle.exportKey("jwk", pair.privateKey);
}

async function shopKey() {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return crypto.subtle.exportKey("jwk", pair.privateKey);
}

const NOW = 1_700_000_100;

function shopFor(agentPrivate, shopPrivate, extras = {}) {
  return createShop({
    origin: "https://shop.example",
    merchantName: "Example Shop",
    currency: "SEK",
    catalog: fixtureCatalog("SEK"),
    shopPrivateJwk: shopPrivate,
    agents: { "agent:buyer": { keys: [agentPrivate] } },
    store: new MemoryStore(),
    now: () => NOW,
    allowInsecure: false,
    resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    request: async () => ({ status: 204, body: Buffer.alloc(0) }),
    ...extras,
  });
}

async function signed(shop, agentPrivate, { method, path, body, phase, mode, idem }) {
  const raw = body ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
  const headers = {
    "content-type": "application/json",
    "sacp-agent-id": "agent:buyer",
    "sacp-agent-phase": phase,
  };
  if (mode) headers["sacp-checkout-mode"] = mode;
  if (idem) headers["idempotency-key"] = `"${idem}"`;
  const components = ["@method", "@target-uri", "sacp-agent-id"];
  if (raw.length) components.push("content-type", "content-digest");
  if (idem) components.push("idempotency-key");
  const targetUri = `https://shop.example${path}`;
  const signature = await signHttpMessage({
    method,
    targetUri,
    headers,
    body: raw,
    components,
    privateJwk: agentPrivate,
    tag: "sacp-1",
    now: NOW,
    nonce: `n-${randomBytes(8).toString("hex")}`,
    label: "sacp1",
  });
  return shop.handle({
    method,
    targetUri,
    headers: {
      ...headers,
      ...(signature["content-digest"] ? { "content-digest": signature["content-digest"] } : {}),
      "signature-input": signature["signature-input"],
      signature: signature.signature,
    },
    body: raw,
  });
}

test("discovery and jwks are public and checkout is a handoff", async () => {
  const agent = await agentKey();
  const signing = await shopKey();
  const shop = shopFor(agent, signing);
  const discovery = await shop.handle({
    method: "GET",
    targetUri: "https://shop.example/.well-known/sacp.json",
    headers: {},
    body: Buffer.alloc(0),
  });
  assert.equal(discovery.status, 200);
  const doc = JSON.parse(discovery.body);
  assert.equal(doc.protocol, "sacp");
  assert.equal(doc.extensions.rest.level, "rest-checkout");
  assert.equal(discovery.headers["access-control-allow-origin"], "*");

  const prepareBody = {
    agent: { id: "agent:buyer", name: "Buyer", agent_phase: "checkout", checkout_mode: "human_handoff" },
    items: [{ id: "sku-1042", qty: 1 }],
    shipping: { method: "home-delivery", destination: { country: "SE" } },
    payment_handoff: "swish",
    webhook: { url: "https://agent.example/hooks/sacp", events: ["checkout.confirmed", "checkout.cancelled"] },
  };
  const prepared = await signed(shop, agent, {
    method: "POST",
    path: "/sacp/v1/checkout/prepare",
    body: prepareBody,
    phase: "checkout",
    mode: "human_handoff",
    idem: "idem-prepare-0001",
  });
  assert.equal(prepared.status, 200, prepared.body);
  const checkout = JSON.parse(prepared.body);
  assert.equal(checkout.status, "awaiting_human");
  assert.equal(checkout.handoff.type, "swish");
  assert.match(checkout.handoff.url, /^https:\/\/shop\.example\/checkout\?sacp=co_/);
  assert.equal(checkout.agent_reference.key_id.length, 43);
  assert.match(checkout.agent_reference.ref, /\/-\//);
  assert.equal(prepared.headers["access-control-allow-origin"], undefined);
  assert.match(prepared.headers.etag, /^"co_/);

  const replay = await signed(shop, agent, {
    method: "POST",
    path: "/sacp/v1/checkout/prepare",
    body: prepareBody,
    phase: "checkout",
    mode: "human_handoff",
    idem: "idem-prepare-0001",
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.headers["idempotent-replayed"], "true");
  assert.equal(replay.body, prepared.body);

  const card = await signed(shop, agent, {
    method: "POST",
    path: "/sacp/v1/checkout/prepare",
    body: { ...prepareBody, card_number: "4242424242424242" },
    phase: "checkout",
    mode: "human_handoff",
    idem: "idem-prepare-0002",
  });
  assert.equal(card.status, 422);

  const auto = await signed(shop, agent, {
    method: "POST",
    path: "/sacp/v1/checkout/prepare",
    body: {
      ...prepareBody,
      agent: { ...prepareBody.agent, checkout_mode: "autonomous" },
    },
    phase: "checkout",
    mode: "autonomous",
    idem: "idem-prepare-0003",
  });
  assert.equal(auto.status, 403);
  assert.equal(JSON.parse(auto.body).code, "autonomous_not_offered");
});

test("a prepared checkout can be read back, confirmed and cancelled", async () => {
  const agent = await agentKey();
  const signing = await shopKey();
  const events = [];
  const shop = shopFor(agent, signing, {
    request: async (_url, { body }) => {
      events.push(JSON.parse(body.toString("utf8")).type);
      return { status: 204, body: Buffer.alloc(0) };
    },
  });
  const prepareBody = {
    agent: { id: "agent:buyer", name: "Buyer", agent_phase: "checkout", checkout_mode: "human_handoff" },
    items: [{ id: "sku-1042", qty: 1 }],
    payment_handoff: "swish",
    webhook: { url: "https://agent.example/hooks/sacp", events: ["checkout.confirmed", "checkout.cancelled"] },
  };
  const prepare = async (idem) => {
    const response = await signed(shop, agent, {
      method: "POST",
      path: "/sacp/v1/checkout/prepare",
      body: prepareBody,
      phase: "checkout",
      mode: "human_handoff",
      idem,
    });
    assert.equal(response.status, 200, response.body);
    return JSON.parse(response.body);
  };
  const read = (id) => signed(shop, agent, { method: "GET", path: `/sacp/v1/checkout/${id}`, phase: "checkout" });

  const first = await prepare("idem-readback-0001");
  const pending = await read(first.checkout_id);
  assert.equal(pending.status, 200, pending.body);
  assert.equal(JSON.parse(pending.body).status, "awaiting_human");

  const confirmed = await shop.markConfirmed(first.checkout_id, "order-1001");
  assert.equal(confirmed?.status, "confirmed");
  const afterOrder = await read(first.checkout_id);
  assert.equal(afterOrder.status, 200, afterOrder.body);
  assert.equal(JSON.parse(afterOrder.body).order.order_id, "order-1001");

  const second = await prepare("idem-readback-0002");
  const cancelled = await signed(shop, agent, {
    method: "POST",
    path: `/sacp/v1/checkout/${second.checkout_id}/cancel`,
    body: {},
    phase: "checkout",
    mode: "human_handoff",
    idem: "idem-readback-0003",
  });
  assert.equal(cancelled.status, 200, cancelled.body);
  assert.equal(JSON.parse(cancelled.body).status, "cancelled");
  assert.deepEqual(events, ["checkout.confirmed", "checkout.cancelled"]);
});

test("search is unsigned shopping and a private webhook URL is refused", async () => {
  const agent = await agentKey();
  const shop = shopFor(agent, await shopKey());
  const search = await shop.handle({
    method: "POST",
    targetUri: "https://shop.example/sacp/v1/catalog/search",
    headers: {
      "content-type": "application/json",
      "sacp-agent-id": "agent:buyer",
      "sacp-agent-phase": "shopping",
    },
    body: Buffer.from(JSON.stringify({ query: "trail", limit: 1 })),
  });
  assert.equal(search.status, 200, search.body);
  const page = JSON.parse(search.body);
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].price.amount, "1290.00");

  const refused = await signed(shop, agent, {
    method: "POST",
    path: "/sacp/v1/checkout/prepare",
    body: {
      agent: { id: "agent:buyer", agent_phase: "checkout", checkout_mode: "human_handoff" },
      items: [{ id: "sku-1042", qty: 1 }],
      webhook: { url: "https://127.0.0.1/hook", events: ["checkout.cancelled"] },
    },
    phase: "checkout",
    mode: "human_handoff",
    idem: "idem-prepare-ssrf",
  });
  assert.equal(refused.status, 422, refused.body);
});

test("collection items accept quantities from 1 to 1000 only", async () => {
  const agent = await agentKey();
  const shop = shopFor(agent, await shopKey());
  const collect = (qty, n) =>
    shop.handle({
      method: "POST",
      targetUri: "https://shop.example/sacp/v1/collection/items",
      headers: {
        "content-type": "application/json",
        "sacp-agent-id": "agent:buyer",
        "sacp-agent-phase": "shopping",
        "idempotency-key": `"idem-collection-${n}-0001"`,
      },
      body: Buffer.from(JSON.stringify({ items: [{ id: "sku-1042", qty }] })),
    });
  for (const [n, qty] of [-3, 0, 1001].entries()) {
    const refused = await collect(qty, n);
    assert.equal(refused.status, 422, `qty ${qty}: ${refused.body}`);
    assert.equal(JSON.parse(refused.body).code, "validation_failed");
  }
  const accepted = await collect(2, 9);
  assert.equal(accepted.status, 200, accepted.body);
  assert.equal(JSON.parse(accepted.body).subtotal.amount, "2580.00");
});

test("the same nonce cannot be replayed", async () => {
  const agent = await agentKey();
  const shop = shopFor(agent, await shopKey());
  const body = {
    agent: { id: "agent:buyer", agent_phase: "checkout", checkout_mode: "human_handoff" },
    items: [{ id: "sku-1042", qty: 1 }],
  };
  const raw = Buffer.from(JSON.stringify(body));
  const headers = {
    "content-type": "application/json",
    "sacp-agent-id": "agent:buyer",
    "sacp-agent-phase": "checkout",
    "sacp-checkout-mode": "human_handoff",
    "idempotency-key": '"idem-nonce-00001"',
  };
  const signature = await signHttpMessage({
    method: "POST",
    targetUri: "https://shop.example/sacp/v1/checkout/prepare",
    headers,
    body: raw,
    components: ["@method", "@target-uri", "content-type", "content-digest", "sacp-agent-id", "idempotency-key"],
    privateJwk: agent,
    tag: "sacp-1",
    now: NOW,
    nonce: "n-replay-check",
    label: "sacp1",
  });
  const request = {
    method: "POST",
    targetUri: "https://shop.example/sacp/v1/checkout/prepare",
    headers: {
      ...headers,
      "content-digest": signature["content-digest"],
      "signature-input": signature["signature-input"],
      signature: signature.signature,
    },
    body: raw,
  };
  const first = await shop.handle(request);
  assert.equal(first.status, 200, first.body);
  const replay = await shop.handle(request);
  assert.equal(replay.status, 401);
  assert.equal(JSON.parse(replay.body).code, "replay_detected");
});
