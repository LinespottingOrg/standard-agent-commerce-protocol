# Generic SACP shop

Two runtimes of the same `rest-checkout` profile: a Node server and a Cloudflare Worker. Both serve discovery, a small fixture catalog, `human_handoff` to `{origin}{CHECKOUT_PATH}?sacp={checkout_id}`, `agent_reference`, and signed webhooks. Neither runtime charges a card.

The fixture catalog is the conformance stand-in for a custom storefront. Replace `catalog` with your shop's products if you embed the library.

## Node

```bash
cd plugins/generic/node
npm install
export SHOP_ORIGIN=https://shop.example
export SACP_SHOP_PRIVATE_JWK='{"kty":"OKP","crv":"Ed25519","x":"...","d":"..."}'
export SACP_AGENTS='{"agent:buyer":{"keys":[{"kty":"OKP","crv":"Ed25519","x":"..."}]}}'
export SACP_STORE_DIR=/var/lib/sacp
export NODE_ENV=production
node server.js
```

`NODE_ENV=production` refuses to start without `SACP_STORE_DIR`. The file store serializes nonce and idempotency writes on one machine. It is not a multi-host store. `SACP_ALLOW_INSECURE=1` is only for a local process. `SACP_TRUST_PROXY=1` is required before `X-Forwarded-Proto` is believed, and only when a trusted proxy sets it.

`server.js` is also a program you can run behind your own TLS terminator. The library export `sacpMiddleware` is the same handler for an existing Node server.

## Cloudflare Worker

```bash
cd plugins/generic/worker
# set SHOP_ORIGIN, SACP_SHOP_PRIVATE_JWK, and SACP_AGENTS as Worker secrets
npx wrangler kv namespace create SACP_KV
# put the id in wrangler.jsonc
npx wrangler deploy
```

The Worker returns 503 until `SACP_KV` is bound. Webhook delivery uses the same HTTPS and address checks as the Node library. KV writes are not linearizable: see the security review. Do not put the private JWK in `wrangler.jsonc`.

Discovery example: [discovery/sacp.json](discovery/sacp.json).
