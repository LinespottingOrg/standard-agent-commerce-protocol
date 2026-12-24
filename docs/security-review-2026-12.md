# Security review, 5 December 2026

Review of the reference plugins and the shared shop library against the SACP REST profile 1.3.0-draft, OWASP ASVS level 2 in the areas that apply to this HTTP service, and the platform notes in the task: WordPress nonces and capabilities, Shopify HMAC, Magento ACL, RFC 9421, webhook SSRF, rate limits, and secrets.

Scope: `packages/sacp-shop`, `packages/sacp-shop-php`, and `plugins/woocommerce`, `plugins/shopify`, `plugins/magento`, `plugins/prestashop`, `plugins/generic`. No card data is accepted. Checkout is `human_handoff`.

## Counts

| Severity | Found | Fixed in this change | Left open |
|---|---|---|---|
| Critical | 0 | 0 | 0 |
| High | 4 | 4 | 0 |
| Medium | 2 | 1 | 1 |
| Low | 4 | 0 | 4 |

## Fixed

### High: signature algorithm was tied to an attacker-controlled parameter

RFC 9421 `alg` and the JWK `alg` can disagree. A MAC, `none`, or a P-256 algorithm presented with an Ed25519 key must not select a verifier. The libraries allow only `ed25519` and `ecdsa-p256-sha256`, choose the verifier from the key type, and reject HMAC and a mismatched curve before verification. `keyid` must be the RFC 7638 thumbprint. The signature lifetime cannot exceed 300 seconds, and the clock window is 60 seconds. Tests cover the published vectors, a swapped algorithm, HMAC, a bad digest, expiry, and nonce replay.

### High: webhook delivery could rebind after a DNS check

The PHP sender checked DNS and then connected to the hostname. That allows the name to resolve to a private address at connect time. It now connects to an address that was checked, sets the TLS peer name to the original host, and stops on a 3xx response. The Node sender pins `lookup` to the checked addresses and does not follow redirects. URLs must be `https`, without userinfo, and must not be loopback, private, link-local, CGNAT, or metadata names. Webhook requests do not send cookies or `Authorization`.

### High: a public value authenticated catalog cursors

The first cursor MAC was SHA-256 of the public key id plus the payload, so any client could mint a cursor. Cursors are now HMAC-SHA256 with the shop private scalar, expire after 10 minutes, and fail as `validation_failed`.

### High: production could run with a per-process nonce map

A second process would not see a used nonce. The Node and Shopify servers refuse `NODE_ENV=production` without `SACP_STORE_DIR`. The Worker refuses checkout until `SACP_KV` is bound. WooCommerce, Magento, and PrestaShop store nonces in their databases.

### Medium: unsigned calls could spend the checkout quota

The checkout limiter now runs after a valid signature. Failed signatures use a separate bucket, so a caller who only knows an agent id cannot empty the agent's checkout budget. Shopping calls are still counted by agent id, which is what the profile says.

## Left open

### Medium: Cloudflare KV is not linearizable

`addIfAbsent` is get-then-put. Two isolates can both observe a missing nonce and both accept it. Idempotency has the same window. A Durable Object would close it. The Worker documents the binding and does not claim multi-isolate exclusion.

### Low: PHP catalog search returns one page

`next_cursor` is null. The Node library issues an HMAC cursor. Shops with more products than `limit` need the Node behavior or a later PHP cursor.

### Low: generic and default Shopify catalogs are fixtures

With `SHOPIFY_ADMIN_TOKEN` and a `*.myshopify.com` domain, the Shopify app reads the Admin API. Without the token it serves the fixture used by the conformance tests. The generic server always uses the fixture. WooCommerce, Magento, and PrestaShop read the shop catalog.

### Low: some platforms cannot mount `/.well-known` themselves

Shopify needs the admin redirects in its README. PrestaShop needs the rewrite in its README. The documents those redirects serve are the discovery file and JWKS from the plugin.

### Low: dev-only linter is not in the lockfile

`@redocly/cli` is run from CI with `npx` and is not a runtime dependency. Current Redocly releases pull a vulnerable `@faker-js/faker` and OpenTelemetry packages. Those packages are not installed by `npm ci` and are not shipped in the plugins. `npm audit` on this repository reports no vulnerabilities. `composer audit` has no third-party packages.

## Platform checks

| Control | Where |
|---|---|
| WordPress capability `manage_woocommerce`, settings nonce, `esc_html` / `esc_textarea`, `$wpdb->prepare` for reads and writes | `plugins/woocommerce/sacp.php` |
| Shopify app-proxy HMAC and webhook HMAC, timing-safe compare, 300 second timestamp | `plugins/shopify/src/hmac.js` |
| Magento ACL `AgentTradeStandard_Sacp::config` on the system section; private key encrypted with `EncryptorInterface` | `plugins/magento/etc/acl.xml`, `etc/adminhtml/system.xml`, data patch |
| PrestaShop admin token on the configuration form; `pSQL` on query values; escaped form output | `plugins/prestashop/sacp.php` |
| No wildcard CORS on checkout responses | shop libraries |
| Body limit 1 MiB, JSON only, card field names rejected | shop libraries |
| Secrets in environment or generated config, not in source | servers, activation hooks, Magento patch |
| HSTS on plugin responses; TLS is still required of the host | shop libraries |

ASVS level 2 items that do not apply to a stateless shop API (session cookies, password storage, file upload) are not implemented. Authentication of the agent is the HTTP message signature, not a password.

## Dependency and secret scanning

CI runs `npm audit --audit-level=moderate`, `composer audit --locked` (an empty lock is reported and treated as nothing to audit), `php -l` on the PHP sources, the unit tests, JSON Schema validation of the examples, and Redocly lint. CodeQL analyzes JavaScript. The CodeQL bundle on GitHub-hosted runners does not accept `php` as a language, so PHP is covered by `php -l`, the PHP tests, and this review. Dependabot and a Gitleaks scan are in `.github/`. The scan uses the gitleaks binary. The organization license required by `gitleaks-action` is not used. `.gitleaks.toml` allowlists the published example thumbprints and test idempotency keys, which are not credentials. Enabling GitHub secret scanning and push protection is a repository setting and is not a file in this commit.
