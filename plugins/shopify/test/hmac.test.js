import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { verifyAppProxy, verifyWebhookHmac } from "../src/hmac.js";

test("app proxy HMAC rejects a missing, stale, or altered signature", () => {
  const secret = "shpss_test_secret_value";
  const query = { shop: "demo.myshopify.com", timestamp: "1700000100", path_prefix: "/apps/sacp" };
  const message = Object.keys(query).sort().map((key) => `${key}=${query[key]}`).join("");
  query.signature = createHmac("sha256", secret).update(message).digest("hex");
  assert.equal(verifyAppProxy(query, secret, 1700000100), true);
  assert.equal(verifyAppProxy({ ...query, signature: "0".repeat(64) }, secret, 1700000100), false);
  assert.equal(verifyAppProxy(query, secret, 1700000100 + 301), false);
  assert.equal(verifyAppProxy(query, "other", 1700000100), false);
});

test("webhook HMAC covers the raw body", () => {
  const secret = "shpss_test_secret_value";
  const body = Buffer.from('{"id":1}');
  const header = createHmac("sha256", secret).update(body).digest("base64");
  assert.equal(verifyWebhookHmac(body, header, secret), true);
  assert.equal(verifyWebhookHmac(Buffer.from('{"id":2}'), header, secret), false);
});
