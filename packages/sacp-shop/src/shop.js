import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { jcs } from "./jcs.js";
import { add, exponent, formatDecimal, isCurrency, multiply, parseDecimal } from "./money.js";
import {
  MAX_SKEW_SECONDS,
  REQUEST_TAG,
  WEBHOOK_TAG,
  contentDigest,
  publicJwk,
  signHttpMessage,
  verifyHttpSignature,
} from "./signature.js";
import { MemoryStore } from "./store.js";
import { assertPublicHttps, pinnedRequest } from "./ssrf.js";

const ERRORS = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "errors.json"), "utf8"),
);
const IDENTITY_FALLBACK = {
  publicName: "Agentic Trade Standard",
  site: "https://agentictradestandard.org",
};

function loadIdentity() {
  try {
    const raw = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../sacp.identity.json"), "utf8");
    const parsed = JSON.parse(raw);
    return {
      publicName: typeof parsed.publicName === "string" && parsed.publicName ? parsed.publicName : IDENTITY_FALLBACK.publicName,
      site: typeof parsed.site === "string" && parsed.site ? parsed.site.replace(/\/$/, "") : IDENTITY_FALLBACK.site,
    };
  } catch {
    return IDENTITY_FALLBACK;
  }
}

const identity = loadIdentity();
const TYPE_BASE = "https://agenthandelstandard.se/api/#err-";
const MAX_BODY = 1048576;
const SUPPORTED_VERSIONS = ["1.0", "1.1", "1.2", "1.3"];
const FORBIDDEN_KEYS = new Set([
  "pan",
  "cvv",
  "cvc",
  "cvc2",
  "card",
  "card_number",
  "cardnumber",
  "primary_account_number",
  "private_key",
  "privatekey",
  "secret",
  "password",
  "client_secret",
]);

const CHECKOUT_PHASE = new Set([
  "checkout/prepare",
  "checkout/status",
  "checkout/confirm",
  "checkout/cancel",
]);

function traceId() {
  return randomBytes(8).toString("hex");
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function fingerprint(method, path, body) {
  return sha256Hex(`${method}\n${path}\n${body}`);
}

function normalizeHeaders(headers) {
  const out = {};
  const counts = {};
  for (const [name, value] of Object.entries(headers || {})) {
    const lower = name.toLowerCase();
    const text = Array.isArray(value) ? value.join(", ") : String(value);
    counts[lower] = (counts[lower] || 0) + (Array.isArray(value) ? value.length : 1);
    out[lower] = text.trim();
  }
  return { headers: out, counts };
}

function idempotencyToken(header) {
  if (typeof header !== "string") return null;
  const match = /^"([A-Za-z0-9._~-]{16,255})"$/.exec(header.trim());
  return match ? match[1] : null;
}

function forbiddenKey(value) {
  if (!value || typeof value !== "object") return false;
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(String(key).toLowerCase())) return true;
    if (key === "__proto__" || key === "constructor" || key === "prototype") return true;
    if (child && typeof child === "object" && forbiddenKey(child)) return true;
  }
  return false;
}

function mandateIdFromPresentation(authority) {
  const compact = authority?.mandate;
  if (typeof compact !== "string") return null;
  const parts = compact.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof payload.mandate_id === "string" && payload.mandate_id.length <= 64 && !payload.mandate_id.includes("/")) {
      return payload.mandate_id;
    }
  } catch {
    return null;
  }
  return null;
}

export function agentReference(keyId, checkoutId, mandateId) {
  const mandate = mandateId || "-";
  return {
    key_id: keyId,
    ...(mandateId ? { mandate_id: mandateId } : {}),
    checkout_id: checkoutId,
    ref: `${keyId}/${mandate}/${checkoutId}`,
  };
}

function securityHeaders(extra = {}) {
  return {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "strict-transport-security": "max-age=31536000",
    "cache-control": "no-store",
    ...extra,
  };
}

export function createShop(options) {
  const origin = new URL(options.origin);
  if (origin.protocol !== "https:" && !options.allowInsecure) {
    throw new Error("SACP shop origin must be https");
  }
  const basePath = options.basePath || "/sacp/v1";
  const currency = options.currency || "SEK";
  const store = options.store || new MemoryStore();
  const catalog = options.catalog;
  const nowFn = options.now || (() => Math.floor(Date.now() / 1000));
  const resolve = options.resolve;
  const request = options.request || pinnedRequest;
  const shopPrivateJwk = options.shopPrivateJwk;
  const shopPublic = publicJwk(shopPrivateJwk);
  if (!shopPublic) throw new Error("shop signing key is not an Ed25519 or P-256 JWK");
  const agents = options.agents || {};
  const level = options.level || "rest-checkout";
  const offersAutonomous = options.offersAutonomous === true;
  const limits = {
    shopping: { q: 60, window: 60 },
    checkout: { q: 10, window: 60 },
    ...(options.limits || {}),
  };
  const paymentHandoff = options.paymentHandoff || ["swish", "iban", "card", "crypto"];
  const checkoutPath = options.checkoutPath || "/checkout";

  function checkoutUrl(checkout) {
    const custom = options.checkoutUrl ? options.checkoutUrl(checkout) : null;
    const url = new URL(custom || `${origin.origin}${checkoutPath}`, origin.origin);
    if (url.origin !== origin.origin) throw new Error("checkout_origin");
    if (url.protocol !== "https:" && !options.allowInsecure) throw new Error("checkout_origin");
    url.searchParams.set("sacp", checkout.checkout_id);
    return url.toString();
  }

  function discovery() {
    return {
      protocol: "sacp",
      version: "1.3.0-draft",
      name: options.name || identity.publicName,
      capabilities: [
        "catalog.search",
        "catalog.product",
        "shipping.quote",
        "negotiation.offer",
        "collection.items",
        "checkout.handoff",
        "checkout.status",
        "terms.binding",
        "agent.lane",
        "rest.profile",
        ...(offersAutonomous ? ["checkout.autonomous"] : []),
      ],
      endpoints: {
        catalog_search: `${basePath}/catalog/search`,
        catalog_product: `${basePath}/catalog/product/{id}`,
        shipping_quote: `${basePath}/shipping/quote`,
        negotiation_offer: `${basePath}/negotiation/offer`,
        collection_items: `${basePath}/collection/items`,
        checkout_prepare: `${basePath}/checkout/prepare`,
        checkout_status: `${basePath}/checkout/{checkout_id}`,
        checkout_cancel: `${basePath}/checkout/{checkout_id}/cancel`,
        jwks: "/.well-known/jwks.json",
      },
      payment_handoff: paymentHandoff,
      identity_handoff: ["bankid"],
      extensions: {
        agent_lane: {
          phases: ["shopping", "checkout"],
          checkout_modes: offersAutonomous ? ["human_handoff", "autonomous"] : ["human_handoff"],
          identification: ["body.agent", "SACP-Agent-Id"],
          shopping_rate_limit: { requests_per_minute: limits.shopping.q, burst: 20 },
          checkout_rate_limit: { requests_per_minute: limits.checkout.q, burst: 3 },
        },
        rest: {
          profile: "1.3",
          level,
          versions: ["1"],
          openapi: `${identity.site}/spec/openapi/sacp-v1.yaml`,
          jwks_uri: "/.well-known/jwks.json",
          signature: {
            algorithms: ["ed25519", "ecdsa-p256-sha256"],
            required_for: level === "rest-enterprise" ? ["shopping", "checkout"] : ["checkout"],
            max_clock_skew_seconds: MAX_SKEW_SECONDS,
            max_validity_seconds: 300,
            mtls: false,
          },
          idempotency: { retention_seconds: 86400 },
          pagination: { default_limit: 20, max_limit: 100 },
          max_body_bytes: MAX_BODY,
          webhooks: true,
        },
      },
    };
  }

  function problem(code, extra = {}, headers = {}) {
    const def = ERRORS[code];
    const body = {
      type: `${TYPE_BASE}${code}`,
      title: def.title,
      status: def.status,
      code,
      retryable: def.retryable,
      trace_id: traceId(),
      ...extra,
    };
    return {
      status: def.status,
      headers: securityHeaders({
        "content-type": "application/problem+json",
        "sacp-version": "1.3",
        ...headers,
      }),
      body: JSON.stringify(body),
    };
  }

  function ok(data, headers = {}, status = 200) {
    const published = {};
    for (const [key, value] of Object.entries(headers)) {
      if (!key.startsWith("_")) published[key] = value;
    }
    return {
      status,
      headers: securityHeaders({
        "content-type": "application/json",
        "sacp-version": "1.3",
        ...rateHeaders(headers._phase, headers._remaining, headers._reset),
        ...published,
      }),
      body: status === 304 ? "" : JSON.stringify(data),
    };
  }

  function rateHeaders(phase, remaining, reset) {
    if (!phase) return {};
    const policy = limits[phase];
    return {
      "ratelimit-policy": `"${phase}";q=${policy.q};w=${policy.window}`,
      ratelimit: `"${phase}";r=${Math.max(0, remaining)};t=${reset}`,
    };
  }

  async function rateLimit(agentId, phase, now, { commit = true } = {}) {
    const policy = limits[phase] || limits.shopping;
    const slot = Math.floor(now / policy.window);
    const key = `${phase}:${agentId}:${slot}`;
    const current = Number((await store.get("rate", key, now)) || "0");
    if (current >= policy.q) {
      const reset = policy.window - (now % policy.window);
      return { limited: true, reset, remaining: 0 };
    }
    if (commit) await store.set("rate", key, String(current + 1), (slot + 1) * policy.window);
    return {
      limited: false,
      remaining: policy.q - current - 1,
      reset: policy.window - (now % policy.window),
    };
  }

  function routeOf(path) {
    if (path === "/.well-known/sacp.json" || path === "/.well-known/sacp" || path === "/.well-known/agent-commerce") {
      return { name: "discovery" };
    }
    if (path === "/.well-known/jwks.json") return { name: "jwks" };
    if (!path.startsWith(basePath)) return null;
    const rest = path.slice(basePath.length).replace(/^\//, "");
    if (rest === "catalog/search") return { name: "catalog/search", phase: "shopping" };
    const product = /^catalog\/product\/([^/]+)$/.exec(rest);
    if (product) return { name: "catalog/product", phase: "shopping", id: decodeURIComponent(product[1]) };
    if (rest === "shipping/quote") return { name: "shipping/quote", phase: "shopping" };
    if (rest === "negotiation/offer") return { name: "negotiation/offer", phase: "shopping" };
    if (rest === "collection/items") return { name: "collection/items", phase: "shopping", idempotent: true };
    if (rest === "checkout/prepare") return { name: "checkout/prepare", phase: "checkout", idempotent: true };
    const status = /^checkout\/([^/]+)$/.exec(rest);
    if (status) return { name: "checkout/status", phase: "checkout", id: status[1] };
    const confirm = /^checkout\/([^/]+)\/confirm$/.exec(rest);
    if (confirm) return { name: "checkout/confirm", phase: "checkout", id: confirm[1], idempotent: true };
    const cancel = /^checkout\/([^/]+)\/cancel$/.exec(rest);
    if (cancel) return { name: "checkout/cancel", phase: "checkout", id: cancel[1], idempotent: true };
    return null;
  }

  function findAgentKey(agentId, keyid) {
    const entry = agents[agentId];
    const keys = entry?.keys || [];
    return keys.find((key) => publicJwk(key)?.kid === keyid) || null;
  }

  async function verifySignature(ctx, tag) {
    const agentId = ctx.headers["sacp-agent-id"];
    if (tag === REQUEST_TAG) {
      if (!agentId) return { error: problem("signature_invalid") };
      const key = findAgentKey(agentId, null);
      void key;
      const keyid = headerKeyId(ctx.headers["signature-input"]);
      const jwk = findAgentKey(agentId, keyid);
      if (!jwk) return { error: problem("signature_invalid", {}, acceptSignature()) };
      const result = await verifyHttpSignature({
        method: ctx.method,
        targetUri: ctx.targetUri,
        headers: ctx.headers,
        body: ctx.rawBody,
        tag,
        now: ctx.now,
        jwk,
      });
      if (!result.ok) return { error: problem(result.code, {}, result.code === "signature_required" ? acceptSignature() : {}) };
      const seen = await store.addIfAbsent(
        "nonce",
        `${result.keyid}:${result.nonce}`,
        "1",
        result.expires + MAX_SKEW_SECONDS,
        ctx.now,
      );
      if (!seen) return { error: problem("replay_detected") };
      return { keyid: result.keyid };
    }
    const result = await verifyHttpSignature({
      method: ctx.method,
      targetUri: ctx.targetUri,
      headers: ctx.headers,
      body: ctx.rawBody,
      tag,
      now: ctx.now,
      jwk: shopPublic,
    });
    return result;
  }

  function headerKeyId(signatureInput) {
    if (typeof signatureInput !== "string") return "";
    const match = /(?:^|;)keyid="([^"]+)"/.exec(signatureInput);
    return match ? match[1] : "";
  }

  function acceptSignature() {
    return {
      "accept-signature": '("@method" "@target-uri" "content-type" "content-digest" "sacp-agent-id");alg="ed25519";alg="ecdsa-p256-sha256";tag="sacp-1"',
    };
  }

  function readPhase(ctx, data) {
    const headerPhase = ctx.headers["sacp-agent-phase"];
    const headerId = ctx.headers["sacp-agent-id"];
    const headerMode = ctx.headers["sacp-checkout-mode"];
    const bodyAgent = data?.agent && typeof data.agent === "object" ? data.agent : null;
    const phase = headerPhase || bodyAgent?.agent_phase;
    const id = headerId || bodyAgent?.id;
    const mode = headerMode || bodyAgent?.checkout_mode;
    if (!phase || !id) return { error: problem("phase_undeclared") };
    if (headerPhase && bodyAgent?.agent_phase && headerPhase !== bodyAgent.agent_phase) {
      return { error: problem("phase_conflict") };
    }
    if (headerId && bodyAgent?.id && headerId !== bodyAgent.id) return { error: problem("phase_conflict") };
    if (headerMode && bodyAgent?.checkout_mode && headerMode !== bodyAgent.checkout_mode) {
      return { error: problem("phase_conflict") };
    }
    if (phase !== "shopping" && phase !== "checkout") return { error: problem("phase_mismatch", { declared: "shopping", required: "checkout" }) };
    return { phase, id, mode: mode || null };
  }

  async function withIdempotency(ctx, agentId, run) {
    const token = idempotencyToken(ctx.headers["idempotency-key"]);
    if (!ctx.headers["idempotency-key"]) return problem("idempotency_key_missing");
    if (!token) return problem("invalid_request", { detail: "Idempotency-Key must be a quoted token of 16 to 255 characters." });
    const fp = fingerprint(ctx.method, ctx.path, ctx.rawBody.toString("utf8"));
    const storeKey = `${agentId}:${token}`;
    const existing = await store.get("idem", storeKey, ctx.now);
    if (existing) {
      const saved = JSON.parse(existing);
      if (saved.fingerprint !== fp) return problem("idempotency_key_reuse");
      if (saved.status === "inflight") {
        return problem("idempotency_in_progress", { retry_after_seconds: 1 }, { "retry-after": "1" });
      }
      return {
        status: saved.response.status,
        headers: { ...saved.response.headers, "idempotent-replayed": "true" },
        body: saved.response.body,
      };
    }
    const created = await store.addIfAbsent(
      "idem",
      storeKey,
      JSON.stringify({ fingerprint: fp, status: "inflight" }),
      ctx.now + 86400,
      ctx.now,
    );
    if (!created) return problem("idempotency_in_progress", { retry_after_seconds: 1 }, { "retry-after": "1" });
    const response = await run();
    if (response.status >= 500) {
      await store.delete("idem", storeKey);
      return response;
    }
    await store.set(
      "idem",
      storeKey,
      JSON.stringify({
        fingerprint: fp,
        status: "done",
        response: { status: response.status, headers: response.headers, body: response.body },
      }),
      ctx.now + 86400,
    );
    return response;
  }

  async function buildTerms(items, shipping, now) {
    const lines = [];
    let subtotal = 0n;
    const exp = exponent(currency);
    for (const item of items) {
      const product = await catalog.getProduct(item.id);
      if (!product) return { error: problem("not_found") };
      if (product.availability === "out_of_stock") {
        return { error: problem("validation_failed", { errors: [{ pointer: "/items", detail: "The item is out of stock." }] }) };
      }
      if (!isCurrency(product.price?.currency) || product.price.currency !== currency) {
        return { error: problem("validation_failed", { errors: [{ pointer: "/items", detail: "Currency is not the shop currency." }] }) };
      }
      const unit = parseDecimal(product.price.amount, exp);
      if (unit === null || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 1000) {
        return { error: problem("validation_failed", { errors: [{ pointer: "/items", detail: "Quantity or price is not valid." }] }) };
      }
      const line = multiply(unit, item.qty);
      subtotal = add(subtotal, line);
      if (product.availability !== "in_stock" && product.availability !== "preorder") {
        return { error: problem("validation_failed", { errors: [{ pointer: "/items", detail: "The item cannot be checked out." }] }) };
      }
      const availability = product.availability === "preorder" ? "backorder" : "in_stock";
      lines.push({
        id: product.id,
        name: product.name,
        qty: item.qty,
        unit_price: formatDecimal(unit, exp),
        line_total: formatDecimal(line, exp),
        availability,
      });
    }
    let shipMinor = 0n;
    let method = "collect";
    let carrier;
    let eta;
    let destination;
    if (shipping) {
      const quote = await catalog.quoteShipping({ items, destination: shipping.destination, method: shipping.method });
      const option = (quote.options || []).find((row) => !shipping.method || row.method === shipping.method) || quote.options?.[0];
      if (!option) return { error: problem("validation_failed", { errors: [{ pointer: "/shipping", detail: "No shipping option." }] }) };
      shipMinor = parseDecimal(option.cost.amount, exponent(option.cost.currency));
      if (shipMinor === null) return { error: problem("internal_error") };
      method = option.method;
      carrier = option.carrier;
      eta = option.eta_date;
      if (shipping.destination?.country) destination = { country: shipping.destination.country };
    }
    const total = add(subtotal, shipMinor);
    const snapshot = {
      sacp_terms_version: "1.1",
      quote_id: `q_${randomBytes(8).toString("hex")}`,
      merchant: { id: origin.host, name: options.merchantName || origin.host, origin: origin.origin },
      items: lines,
      currency,
      subtotal: formatDecimal(subtotal, exp),
      taxes: [],
      shipping: {
        method,
        ...(carrier ? { carrier } : {}),
        cost: formatDecimal(shipMinor, exp),
        ...(eta ? { eta_date: eta } : {}),
        ...(destination ? { destination } : {}),
      },
      total: formatDecimal(total, exp),
      valid_from: new Date(now * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      valid_until: new Date((now + 900) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      tolerance: {
        price_increase_max_percent: "0",
        price_increase_max_amount: "0.00",
        shipping_cost_increase_max: "0.00",
        eta_delay_max_days: 0,
        total_increase_max: "0.00",
      },
    };
    const termsHash = `sha256:${sha256Hex(jcs(snapshot))}`;
    return { snapshot, termsHash };
  }

  async function deliverWebhook(checkout, type) {
    const hook = checkout.webhook;
    if (!hook?.url || !(hook.events || []).includes(type)) return;
    const eventId = `evt_${randomBytes(8).toString("hex")}`;
    const event = {
      id: eventId,
      type,
      created: new Date(nowFn() * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      checkout_id: checkout.checkout_id,
      agent_reference: checkout.agent_reference,
      data: { checkout: publicCheckout(checkout) },
    };
    const body = Buffer.from(JSON.stringify(event));
    let target;
    try {
      target = await assertPublicHttps(hook.url, resolve);
    } catch {
      return;
    }
    const signed = await signHttpMessage({
      method: "POST",
      targetUri: target.url.toString(),
      headers: {
        "content-type": "application/json",
        "sacp-webhook-id": eventId,
      },
      body,
      components: ["@method", "@target-uri", "content-type", "content-digest", "sacp-webhook-id"],
      privateJwk: shopPrivateJwk,
      tag: WEBHOOK_TAG,
      now: nowFn(),
      nonce: `w-${randomBytes(8).toString("hex")}`,
      label: "sacpwh",
    });
    try {
      await request(target.url, {
        addresses: target.addresses,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-digest": signed["content-digest"],
          "signature-input": signed["signature-input"],
          signature: signed.signature,
          "sacp-webhook-id": eventId,
          "user-agent": "sacp-shop/1.3",
        },
        body,
        timeoutMs: 8000,
        maxBytes: 65536,
      });
    } catch {
      // Delivery is at least once. A later retry uses a new signature. The event id stays.
    }
  }

  function publicCheckout(checkout) {
    const body = {
      checkout_id: checkout.checkout_id,
      status: checkout.status,
      created_at: checkout.created_at,
      expires_at: checkout.expires_at,
      terms_hash: checkout.terms_hash,
      agent_reference: checkout.agent_reference,
    };
    if (checkout.status === "awaiting_human") {
      body.handoff = checkout.handoff;
      body.terms_check = { status: "match", terms_hash: checkout.terms_hash };
    }
    if (checkout.status === "confirmed" && checkout.order) body.order = checkout.order;
    return body;
  }

  async function loadCheckout(id, agentId, now) {
    const raw = await store.get("checkout", id, now + 86400 * 30);
    if (!raw) return null;
    const checkout = JSON.parse(raw);
    if (checkout.agent_id !== agentId) return null;
    if (checkout.status === "awaiting_human" && Date.parse(checkout.expires_at) <= now * 1000) {
      checkout.status = "expired";
      checkout.etag = etagFor(checkout);
      await store.set("checkout", id, JSON.stringify(checkout), now + 86400 * 30);
    }
    return checkout;
  }

  function etagFor(checkout) {
    const version = sha256Hex(`${checkout.terms_hash}|${checkout.status}|${checkout.expires_at}`).slice(0, 16);
    return `"${checkout.checkout_id}-${version}"`;
  }

  async function handle(requestCtx) {
    const now = nowFn();
    const { headers, counts } = normalizeHeaders(requestCtx.headers);
    const rawBody = Buffer.isBuffer(requestCtx.body) ? requestCtx.body : Buffer.from(requestCtx.body || "");
    if (rawBody.length > MAX_BODY) return problem("payload_too_large");
    for (const name of ["signature", "signature-input", "content-digest", "idempotency-key"]) {
      if ((counts[name] || 0) > 1) return problem("invalid_request");
    }
    const url = new URL(requestCtx.targetUri);
    const path = url.pathname;
    const route = routeOf(path);
    if (!route) return problem("not_found");
    const ctx = {
      method: requestCtx.method.toUpperCase(),
      targetUri: requestCtx.targetUri,
      path,
      headers,
      rawBody,
      now,
    };

    if (route.name === "discovery") {
      if (ctx.method !== "GET" && ctx.method !== "HEAD") return problem("invalid_request");
      const response = ok(discovery(), { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" });
      if (ctx.method === "HEAD") response.body = "";
      return response;
    }
    if (route.name === "jwks") {
      if (ctx.method !== "GET" && ctx.method !== "HEAD") return problem("invalid_request");
      const response = ok({ keys: [shopPublic] }, { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" });
      if (ctx.method === "HEAD") response.body = "";
      return response;
    }

    if (ctx.method === "OPTIONS") return { status: 204, headers: securityHeaders(), body: "" };

    const version = headers["sacp-version"];
    if (version && !SUPPORTED_VERSIONS.includes(version)) {
      return problem("version_unsupported", { supported_versions: SUPPORTED_VERSIONS });
    }

    let data = null;
    if (ctx.method === "POST") {
      const type = headers["content-type"] || "";
      if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)) return problem("unsupported_media_type");
      try {
        data = rawBody.length ? JSON.parse(rawBody.toString("utf8")) : {};
      } catch {
        return problem("invalid_request");
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) return problem("invalid_request");
      if (forbiddenKey(data)) {
        return problem("validation_failed", { errors: [{ pointer: "/", detail: "The body contains a field this profile does not accept." }] });
      }
    } else if (ctx.method !== "GET" && ctx.method !== "HEAD") {
      return problem("invalid_request");
    }

    const phase = readPhase(ctx, data);
    if (phase.error) return phase.error;
    if (CHECKOUT_PHASE.has(route.name) && phase.phase !== "checkout") {
      return problem("phase_mismatch", { declared: phase.phase, required: "checkout", path });
    }
    if (!CHECKOUT_PHASE.has(route.name) && phase.phase !== "shopping") {
      return problem("phase_mismatch", { declared: phase.phase, required: "shopping", path });
    }
    if (phase.phase === "checkout" && route.name !== "checkout/status" && !phase.mode) {
      return problem("phase_undeclared");
    }

    const needsSignature = phase.phase === "checkout" || level === "rest-enterprise" || Boolean(headers.signature || headers["signature-input"]);
    let keyid = null;
    if (needsSignature) {
      const failPeek = await rateLimit(`fail:${phase.id}`, "checkout", now, { commit: false });
      if (failPeek.limited) {
        return problem("rate_limited", { retry_after_seconds: failPeek.reset }, { "retry-after": String(failPeek.reset) });
      }
      const rejectAuth = async (response) => {
        await rateLimit(`fail:${phase.id}`, "checkout", now);
        return response;
      };
      if (!headers.signature || !headers["signature-input"]) {
        return rejectAuth(problem("signature_required", {}, acceptSignature()));
      }
      if (headers["content-digest"] && !headers["content-digest"].startsWith("sha-256=:")) {
        return rejectAuth(problem("signature_invalid"));
      }
      const verified = await verifySignature(ctx, REQUEST_TAG);
      if (verified.error) return rejectAuth(verified.error);
      keyid = verified.keyid;
    }

    const limit = await rateLimit(phase.id, phase.phase, now);
    if (limit.limited) {
      return problem(
        "rate_limited",
        { retry_after_seconds: limit.reset },
        { "retry-after": String(limit.reset), ...rateHeaders(phase.phase, 0, limit.reset) },
      );
    }
    const rate = { _phase: phase.phase, _remaining: limit.remaining, _reset: limit.reset };

    const run = () => dispatch(ctx, route, data, phase, keyid, rate);
    if (route.idempotent) return withIdempotency(ctx, phase.id, run);
    return run();
  }

  async function dispatch(ctx, route, data, phase, keyid, rate) {
    if (route.name === "catalog/search") return search(data, rate);
    if (route.name === "catalog/product") {
      const product = await catalog.getProduct(route.id);
      if (!product) return problem("not_found");
      return ok(product, rate);
    }
    if (route.name === "shipping/quote") return shipping(data, rate);
    if (route.name === "negotiation/offer") return offer(data, rate);
    if (route.name === "collection/items") return collection(ctx, data, phase, rate);
    if (route.name === "checkout/prepare") return prepare(ctx, data, phase, keyid, rate);
    if (route.name === "checkout/status") return status(ctx, route.id, phase, rate);
    if (route.name === "checkout/confirm") return confirm(ctx, route.id, data, phase, rate);
    if (route.name === "checkout/cancel") return cancel(ctx, route.id, phase, rate);
    return problem("not_found");
  }

  async function search(data, rate) {
    const limit = data.limit ?? 20;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return problem("validation_failed", { errors: [{ pointer: "/limit", detail: "limit must be from 1 to 100." }] });
    }
    let offset = 0;
    if (data.cursor) {
      const cursor = decodeCursor(data.cursor);
      if (!cursor) return problem("validation_failed", { errors: [{ pointer: "/cursor", detail: "The cursor is expired or invalid." }] });
      offset = cursor.offset;
    }
    const page = await catalog.search({ query: data.query || "", limit, offset, maxPrice: data.max_price || null });
    const next = page.nextOffset == null ? null : encodeCursor(page.nextOffset);
    return ok({ items: page.items, next_cursor: next }, rate);
  }

  function encodeCursor(offset) {
    const payload = Buffer.from(JSON.stringify({ o: offset, e: nowFn() + 600 })).toString("base64url");
    const mac = createHmac("sha256", Buffer.from(shopPrivateJwk.d, "base64url")).update(payload).digest("base64url");
    return `${payload}.${mac}`;
  }

  function decodeCursor(cursor) {
    if (typeof cursor !== "string" || !cursor.includes(".")) return null;
    const [payload, mac] = cursor.split(".");
    const expected = createHmac("sha256", Buffer.from(shopPrivateJwk.d, "base64url")).update(payload).digest("base64url");
    const a = Buffer.from(mac);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (parsed.e < nowFn()) return null;
      if (!Number.isInteger(parsed.o) || parsed.o < 0) return null;
      return { offset: parsed.o };
    } catch {
      return null;
    }
  }

  async function shipping(data, rate) {
    if (!Array.isArray(data.items) || data.items.length < 1) {
      return problem("validation_failed", { errors: [{ pointer: "/items", detail: "At least one item is required." }] });
    }
    const country = data.destination?.country;
    if (typeof country !== "string" || !/^[A-Z]{2}$/.test(country)) {
      return problem("validation_failed", { errors: [{ pointer: "/destination/country", detail: "Country must be ISO 3166-1 alpha-2." }] });
    }
    const quote = await catalog.quoteShipping({ items: data.items, destination: data.destination, method: data.method });
    return ok({ options: quote.options, ...(quote.valid_until ? { valid_until: quote.valid_until } : {}) }, rate);
  }

  async function offer(data, rate) {
    const product = data.item?.id ? await catalog.getProduct(data.item.id) : null;
    if (!product) return problem("not_found");
    const exp = exponent(currency);
    const listed = parseDecimal(product.price.amount, exp);
    const proposed = parseDecimal(data.proposal?.unit_price?.amount, exp);
    if (listed === null || proposed === null || data.proposal.unit_price.currency !== currency) {
      return problem("validation_failed", { errors: [{ pointer: "/proposal/unit_price", detail: "The price is not a decimal string in the shop currency." }] });
    }
    if (proposed === listed) return ok({ status: "accepted" }, rate);
    return ok({
      status: "countered",
      counter: { unit_price: { amount: formatDecimal(listed, exp), currency } },
    }, rate);
  }

  async function collection(ctx, data, phase, rate) {
    if (!Array.isArray(data.items) || data.items.length < 1) {
      return problem("validation_failed", { errors: [{ pointer: "/items", detail: "At least one item is required." }] });
    }
    const exp = exponent(currency);
    const items = [];
    let subtotal = 0n;
    for (const item of data.items) {
      const product = await catalog.getProduct(item.id);
      if (!product) return problem("not_found");
      const unit = parseDecimal(product.price.amount, exp);
      if (unit === null || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 1000) {
        return problem("validation_failed", { errors: [{ pointer: "/items", detail: "Item is not valid." }] });
      }
      subtotal = add(subtotal, multiply(unit, item.qty));
      items.push({ id: item.id, qty: item.qty, unit_price: { amount: formatDecimal(unit, exp), currency } });
    }
    const collectionId = `col_${randomBytes(8).toString("hex")}`;
    const record = { collection_id: collectionId, agent_id: phase.id, items: data.items };
    await store.set("collection", collectionId, JSON.stringify(record), ctx.now + 86400);
    return ok({
      collection_id: collectionId,
      items,
      subtotal: { amount: formatDecimal(subtotal, exp), currency },
    }, rate);
  }

  async function prepare(ctx, data, phase, keyid, rate) {
    if (phase.mode === "autonomous" || data.agent?.checkout_mode === "autonomous") {
      if (!offersAutonomous) return problem("autonomous_not_offered");
    }
    if (phase.mode !== "human_handoff") return problem("autonomous_not_offered");
    if (!Array.isArray(data.items) || data.items.length < 1) {
      return problem("validation_failed", { errors: [{ pointer: "/items", detail: "At least one item is required." }] });
    }
    if (data.payment_handoff && !paymentHandoff.includes(data.payment_handoff)) {
      return problem("validation_failed", { errors: [{ pointer: "/payment_handoff", detail: "The handoff name is not offered." }] });
    }
    if (data.webhook) {
      if (typeof data.webhook.url !== "string" || !data.webhook.url.startsWith("https://")) {
        return problem("validation_failed", { errors: [{ pointer: "/webhook/url", detail: "Webhook URL must be https." }] });
      }
      try {
        await assertPublicHttps(data.webhook.url, resolve);
      } catch {
        return problem("validation_failed", { errors: [{ pointer: "/webhook/url", detail: "Webhook URL is not a public https address." }] });
      }
    }
    const terms = await buildTerms(data.items, data.shipping, ctx.now);
    if (terms.error) return terms.error;
    if (data.approved_terms?.terms_hash && data.approved_terms.terms_hash !== terms.termsHash) {
      return problem("terms_changed", {
        approved_terms_hash: data.approved_terms.terms_hash,
        current_terms_hash: terms.termsHash,
        within_tolerance: false,
        reconfirm_required: true,
        current_terms: terms.snapshot,
        diff: [{
          path: "total",
          approved: data.approved_terms.terms_hash,
          current: terms.termsHash,
          change: "replaced",
          material: true,
        }],
      });
    }
    const checkoutId = `co_${randomBytes(16).toString("hex")}`;
    const createdAt = new Date(ctx.now * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const reference = agentReference(keyid, checkoutId, mandateIdFromPresentation(data.authority));
    const checkout = {
      checkout_id: checkoutId,
      agent_id: phase.id,
      status: "awaiting_human",
      created_at: createdAt,
      expires_at: terms.snapshot.valid_until,
      terms_hash: terms.termsHash,
      terms: terms.snapshot,
      items: data.items,
      payment_handoff: data.payment_handoff || paymentHandoff[0],
      webhook: data.webhook || null,
      agent_reference: reference,
    };
    let handoffUrl;
    try {
      handoffUrl = checkoutUrl(checkout);
    } catch {
      return problem("internal_error");
    }
    checkout.handoff = {
      type: checkout.payment_handoff,
      url: handoffUrl,
      expires_at: checkout.expires_at,
    };
    await store.set("checkout", checkoutId, JSON.stringify(checkout), ctx.now + 86400 * 30);
    const body = publicCheckout(checkout);
    return ok(body, { ...rate, etag: etagFor(checkout) });
  }

  async function status(ctx, id, phase, rate) {
    const checkout = await loadCheckout(id, phase.id, ctx.now);
    if (!checkout) return problem("not_found");
    const tag = etagFor(checkout);
    if (ctx.headers["if-none-match"] === tag) {
      return { status: 304, headers: securityHeaders({ etag: tag, "sacp-version": "1.3", ...rateHeaders(rate._phase, rate._remaining, rate._reset) }), body: "" };
    }
    return ok(publicCheckout(checkout), { ...rate, etag: tag });
  }

  async function confirm(ctx, id, data, phase, rate) {
    if (!ctx.headers["if-match"]) return problem("precondition_required");
    const checkout = await loadCheckout(id, phase.id, ctx.now);
    if (!checkout) return problem("not_found");
    if (ctx.headers["if-match"] !== etagFor(checkout)) return problem("precondition_failed");
    if (checkout.status === "expired") return problem("checkout_expired");
    if (checkout.status !== "ready_to_confirm") return problem("checkout_state_conflict");
    if (!offersAutonomous) return problem("autonomous_not_offered");
    return problem("autonomous_not_offered");
  }

  async function cancel(ctx, id, phase, rate) {
    const checkout = await loadCheckout(id, phase.id, ctx.now);
    if (!checkout) return problem("not_found");
    if (checkout.status !== "awaiting_human" && checkout.status !== "ready_to_confirm") {
      return problem("checkout_state_conflict");
    }
    checkout.status = "cancelled";
    await store.set("checkout", id, JSON.stringify(checkout), ctx.now + 86400 * 30);
    await deliverWebhook(checkout, "checkout.cancelled");
    return ok(publicCheckout(checkout), { ...rate, etag: etagFor(checkout) });
  }

  async function markConfirmed(checkoutId, orderId) {
    const now = nowFn();
    const raw = await store.get("checkout", checkoutId, now + 86400 * 30);
    if (!raw) return null;
    const checkout = JSON.parse(raw);
    if (checkout.status === "confirmed") return checkout;
    if (checkout.status !== "awaiting_human") return null;
    checkout.status = "confirmed";
    checkout.order = {
      order_id: orderId,
      confirmed_at: new Date(now * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      agent_reference: checkout.agent_reference,
    };
    await store.set("checkout", checkoutId, JSON.stringify(checkout), now + 86400 * 30);
    await deliverWebhook(checkout, "checkout.confirmed");
    return checkout;
  }

  async function fetch(webRequest) {
    const url = new URL(webRequest.url);
    const body = Buffer.from(await webRequest.arrayBuffer());
    const headers = {};
    webRequest.headers.forEach((value, key) => {
      headers[key] = value;
    });
    const response = await handle({
      method: webRequest.method,
      targetUri: webRequest.url,
      headers,
      body,
    });
    return new Response(response.body, { status: response.status, headers: response.headers });
  }

  return {
    handle,
    fetch,
    discovery,
    markConfirmed,
    shopPublic,
    basePath,
    origin: origin.origin,
    allowInsecure: Boolean(options.allowInsecure),
  };
}

export function fixtureCatalog(currency = "SEK") {
  const products = [
    {
      id: "sku-1042",
      name: "Trail running shoes, size 43",
      gtin: "7350012345678",
      price: { amount: "1290.00", currency },
      availability: "in_stock",
      url: "https://shop.example/p/sku-1042",
    },
    {
      id: "sku-2210",
      name: "Trail running shoes, size 43, wide",
      price: { amount: "1390.00", currency },
      availability: "preorder",
      url: "https://shop.example/p/sku-2210",
    },
  ];
  return {
    async search({ query = "", limit = 20, offset = 0 }) {
      const filtered = products.filter((product) => product.name.toLowerCase().includes(String(query).toLowerCase()) || !query);
      const items = filtered.slice(offset, offset + limit);
      const nextOffset = offset + limit < filtered.length ? offset + limit : null;
      return { items, nextOffset };
    },
    async getProduct(id) {
      return products.find((product) => product.id === id) || null;
    },
    async quoteShipping() {
      const eta = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      return {
        options: [{ method: "home-delivery", carrier: "Shop carrier", cost: { amount: "59.00", currency }, eta_date: eta }],
        valid_until: new Date(Date.now() + 900000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      };
    },
  };
}
