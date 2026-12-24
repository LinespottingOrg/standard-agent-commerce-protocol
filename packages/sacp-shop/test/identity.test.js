import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createShop, fixtureCatalog } from "../src/shop.js";
import { MemoryStore } from "../src/store.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const identity = JSON.parse(readFileSync(join(root, "sacp.identity.json"), "utf8"));

function normalizeHost(host) {
  return String(host || "")
    .replace(/\.$/, "")
    .toLowerCase();
}

function hostnameFromUrl(raw) {
  try {
    return normalizeHost(new URL(raw).hostname);
  } catch {
    return "";
  }
}

function mentionsHost(text, host) {
  const expected = normalizeHost(host);
  if (!expected) return false;

  for (const match of text.matchAll(/\bhttps?:\/\/[^\s"'`<>\\]+/gi)) {
    const candidate = match[0].replace(/[),.;]+$/g, "");
    if (hostnameFromUrl(candidate) === expected) return true;
  }

  for (const token of text.split(/[^A-Za-z0-9.-]+/)) {
    const bare = token.replace(/^\.+|\.+$/g, "");
    if (!bare) continue;
    if (normalizeHost(bare) === expected) return true;
    if (hostnameFromUrl(`https://${bare}`) === expected) return true;
  }
  return false;
}

test("discovery name and openapi URL come from sacp.identity.json", async () => {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const shopPrivate = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const shop = createShop({
    origin: "https://shop.example",
    merchantName: "Example Shop",
    currency: "SEK",
    catalog: fixtureCatalog("SEK"),
    shopPrivateJwk: shopPrivate,
    agents: {},
    store: new MemoryStore(),
    now: () => 1_700_000_100,
    allowInsecure: false,
  });
  const response = await shop.handle({
    method: "GET",
    targetUri: "https://shop.example/.well-known/sacp.json",
    headers: {},
    body: Buffer.alloc(0),
  });
  const body = JSON.parse(response.body.toString());
  assert.equal(body.name, identity.publicName);
  assert.equal(body.extensions.rest.openapi, `${identity.site.replace(/\/$/, "")}/spec/openapi/sacp-v1.yaml`);
});

test("code fallbacks match sacp.identity.json", () => {
  const shopJs = readFileSync(join(root, "packages/sacp-shop/src/shop.js"), "utf8");
  const shopPhp = readFileSync(join(root, "packages/sacp-shop-php/src/Shop.php"), "utf8");
  assert.match(shopJs, new RegExp(`publicName: ${JSON.stringify(identity.publicName)}`));
  assert.match(shopJs, new RegExp(`site: ${JSON.stringify(identity.site)}`));
  assert.match(shopPhp, new RegExp(`'publicName' => '${identity.publicName}'`));
  assert.match(shopPhp, new RegExp(`'site' => '${identity.site}'`));
  assert.equal(identity.expansion, "Standard Agent Commerce Protocol");
  assert.equal(identity.publicName, "Agentic Trade Standard");
  assert.equal(identity.acronym, "SACP");
  assert.deepEqual(identity.redirectAliases, [
    "agenttradestandard.org",
    "agentictradestandard.com",
    "standardagentcommerceprotocol.org",
    "standardagentcommerceprotocol.com",
  ]);
});

test("the canonical host lives only in sacp.identity.json and the code fallbacks", () => {
  const canonical = identity.domain;
  const alias = identity.redirectAliases[0];
  const allowed = new Set([
    "sacp.identity.json",
    "packages/sacp-shop/src/shop.js",
    "packages/sacp-shop-php/src/Shop.php",
    "plugins/woocommerce/lib/Shop.php",
    "plugins/magento/lib/Shop.php",
    "plugins/prestashop/lib/Shop.php",
  ]);
  const aliasOnly = new Set(["sacp.identity.json", "README.md", "spec/README.md"]);
  const hits = [];
  const aliasHits = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (name === ".git" || name === "node_modules") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      let text;
      try {
        text = readFileSync(path, "utf8");
      } catch {
        continue;
      }
      const rel = path.slice(root.length + 1);
      if (rel === "packages/sacp-shop/test/identity.test.js") continue;
      if (mentionsHost(text, canonical) && !allowed.has(rel)) hits.push(rel);
      if (mentionsHost(text, alias) && !aliasOnly.has(rel)) aliasHits.push(rel);
      if (text.includes("Agent Trade Standard")) hits.push(`${rel} still says Agent Trade Standard`);
    }
  }
  walk(root);
  assert.equal(mentionsHost(readFileSync(join(root, "sacp.identity.json"), "utf8"), canonical), true);
  assert.equal(mentionsHost(readFileSync(join(root, "packages/sacp-shop/src/shop.js"), "utf8"), canonical), true);
  assert.equal(mentionsHost(readFileSync(join(root, "README.md"), "utf8"), alias), true);
  assert.equal(mentionsHost(`https://${alias}/`, alias), true);
  assert.equal(new URL(identity.site).hostname, canonical);
  assert.equal(mentionsHost(`https://${alias}.evil.example/`, alias), false);
  assert.equal(mentionsHost(`https://evil.example/${alias}`, alias), true);
  assert.equal(mentionsHost(`not${alias}`, alias), false);
  assert.deepEqual(hits, []);
  assert.deepEqual(aliasHits, []);
});
