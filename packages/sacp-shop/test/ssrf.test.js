import assert from "node:assert/strict";
import test from "node:test";
import { inspectWebhookUrl, isBlockedAddress } from "../src/ssrf.js";

test("private, loopback, link-local and metadata addresses are blocked", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "192.168.0.4",
    "172.16.0.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.1.1",
    "255.255.255.255",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  assert.equal(isBlockedAddress("8.8.8.8"), false);
  assert.equal(isBlockedAddress("2001:4860:4860::8888"), false);
});

test("webhook URLs must be public https with no credentials", () => {
  assert.equal(inspectWebhookUrl("http://shop.example/hook").ok, false);
  assert.equal(inspectWebhookUrl("https://user:pass@shop.example/hook").ok, false);
  assert.equal(inspectWebhookUrl("https://127.0.0.1/hook").ok, false);
  assert.equal(inspectWebhookUrl("https://localhost/hook").ok, false);
  assert.equal(inspectWebhookUrl("https://169.254.169.254/latest").ok, false);
  assert.equal(inspectWebhookUrl("https://shop.example/hook").ok, true);
  assert.equal(inspectWebhookUrl("https://metadata.google.internal/").ok, false);
});
