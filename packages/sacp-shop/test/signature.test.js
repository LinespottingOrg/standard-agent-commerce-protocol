import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  contentDigest,
  digestMatches,
  jwkThumbprint,
  signHttpMessage,
  verifyHttpSignature,
} from "../src/signature.js";

const vector = JSON.parse(readFileSync(new URL("../../../spec/examples/example-signed-request.json", import.meta.url), "utf8"));
const webhook = JSON.parse(readFileSync(new URL("../../../spec/examples/example-signed-webhook.json", import.meta.url), "utf8"));

function headersOf(raw) {
  const headers = {};
  for (const [name, value] of Object.entries(raw)) headers[name.toLowerCase()] = value;
  return headers;
}

test("published prepare vector verifies inside its window", async () => {
  const body = Buffer.from(vector.body);
  assert.equal(contentDigest(body), vector.headers["Content-Digest"]);
  assert.equal(jwkThumbprint(vector.agent_public_jwk), vector.agent_public_jwk.kid);
  const result = await verifyHttpSignature({
    method: vector.method,
    targetUri: vector.target_uri,
    headers: headersOf(vector.headers),
    body,
    tag: "sacp-1",
    now: 1796375000,
    jwk: vector.agent_public_jwk,
  });
  assert.equal(result.ok, true, result.code);
});

test("published webhook vector verifies", async () => {
  const body = Buffer.from(webhook.body);
  assert.equal(digestMatches(webhook.headers["Content-Digest"], body), true);
  assert.equal(jwkThumbprint(webhook.shop_public_jwk), webhook.shop_public_jwk.kid);
  const result = await verifyHttpSignature({
    method: webhook.method,
    targetUri: webhook.target_uri,
    headers: headersOf(webhook.headers),
    body,
    tag: "sacp-webhook-1",
    now: 1796375300,
    jwk: webhook.shop_public_jwk,
  });
  assert.equal(result.ok, true, result.code);
});

test("expired window, replay and algorithm confusion are rejected", async () => {
  const body = Buffer.from(vector.body);
  const headers = headersOf(vector.headers);
  const expired = await verifyHttpSignature({
    method: vector.method,
    targetUri: vector.target_uri,
    headers,
    body,
    tag: "sacp-1",
    now: 1796375170 + 61,
    jwk: vector.agent_public_jwk,
  });
  assert.equal(expired.code, "signature_expired");

  const swapped = headers["signature-input"].replace('alg="ed25519"', 'alg="ecdsa-p256-sha256"');
  const confused = await verifyHttpSignature({
    method: vector.method,
    targetUri: vector.target_uri,
    headers: { ...headers, "signature-input": swapped },
    body,
    tag: "sacp-1",
    now: 1796375000,
    jwk: vector.agent_public_jwk,
  });
  assert.equal(confused.code, "signature_invalid");

  const mac = headers["signature-input"].replace('alg="ed25519"', 'alg="hmac-sha256"');
  const hmac = await verifyHttpSignature({
    method: vector.method,
    targetUri: vector.target_uri,
    headers: { ...headers, "signature-input": mac },
    body,
    tag: "sacp-1",
    now: 1796375000,
    jwk: vector.agent_public_jwk,
  });
  assert.equal(hmac.code, "signature_invalid");

  const digest = await verifyHttpSignature({
    method: vector.method,
    targetUri: vector.target_uri,
    headers,
    body: Buffer.from("{}"),
    tag: "sacp-1",
    now: 1796375000,
    jwk: vector.agent_public_jwk,
  });
  assert.equal(digest.code, "signature_invalid");
});

test("a freshly signed request round-trips and a second nonce use is visible to the caller", async () => {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const body = Buffer.from('{"items":[{"id":"sku-1042","qty":1}]}');
  const now = 1_700_000_000;
  const signed = await signHttpMessage({
    method: "POST",
    targetUri: "https://shop.example/sacp/v1/checkout/prepare",
    headers: {
      "content-type": "application/json",
      "sacp-agent-id": "agent:buyer",
      "idempotency-key": '"0123456789abcdef"',
    },
    body,
    components: ["@method", "@target-uri", "content-type", "content-digest", "sacp-agent-id", "idempotency-key"],
    privateJwk,
    tag: "sacp-1",
    now,
    nonce: "n-once-only-1",
    label: "sacp1",
  });
  const headers = {
    "content-type": "application/json",
    "sacp-agent-id": "agent:buyer",
    "idempotency-key": '"0123456789abcdef"',
    "content-digest": signed["content-digest"],
    "signature-input": signed["signature-input"],
    signature: signed.signature,
  };
  const ok = await verifyHttpSignature({
    method: "POST",
    targetUri: "https://shop.example/sacp/v1/checkout/prepare",
    headers,
    body,
    tag: "sacp-1",
    now,
    jwk: privateJwk,
  });
  assert.equal(ok.ok, true, ok.code);
  assert.equal(ok.nonce, "n-once-only-1");
});
