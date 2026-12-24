# SACP for Shopify

Apache-2.0 Node app. Shopify does not let an app own `/.well-known` directly. This app serves the protocol through an [app proxy](https://shopify.dev/docs/apps/build/online-store/app-proxies) and tells you which redirects to add so agents can still fetch discovery at the well-known paths.

The app does not charge a card. Checkout returns the shop's `/checkout` URL. An `orders/create` webhook, verified with Shopify HMAC, copies `agent_reference` after the shop's own checkout creates the order.

## Install

1. Create a Shopify app and set the app proxy prefix to `apps`, subpath `sacp`, and the proxy URL to this server's `/proxy`. See [shopify.app.toml](shopify.app.toml).
2. Export secrets in the environment, not in source:

```bash
export SHOP_ORIGIN=https://your-shop.myshopify.com
export SHOP_DOMAIN=your-shop.myshopify.com
export SHOPIFY_API_SECRET=...
export SHOPIFY_ADMIN_TOKEN=...   # optional; without it the fixture catalog is served
export SACP_SHOP_PRIVATE_JWK='{"kty":"OKP","crv":"Ed25519","x":"...","d":"..."}'
export SACP_AGENTS='{"agent:buyer":{"keys":[{"kty":"OKP","crv":"Ed25519","x":"..."}]}}'
export SACP_STORE_DIR=/var/lib/sacp
export NODE_ENV=production
npm install
node src/server.js
```

3. In the Shopify admin, add URL redirects so agents find discovery on the shop origin. The app proxy forwards the path after `/apps/sacp`, and the handler recognizes the well-known paths:

| From | To |
|---|---|
| `/.well-known/sacp.json` | `/apps/sacp/.well-known/sacp.json` |
| `/.well-known/sacp` | `/apps/sacp/.well-known/sacp` |
| `/.well-known/agent-commerce` | `/apps/sacp/.well-known/agent-commerce` |
| `/.well-known/jwks.json` | `/apps/sacp/.well-known/jwks.json` |

Generate a shop key with Node's `crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])` and export the private JWK. Keep `d` in the environment.

`SHOP_DOMAIN` is accepted only when it ends in `.myshopify.com`. The Admin API token is sent only to that host.

App proxy requests must carry a current Shopify HMAC (`timestamp` within 300 seconds). Order webhooks must carry `X-Shopify-Hmac-Sha256` over the raw body. Comparisons are timing-safe.
