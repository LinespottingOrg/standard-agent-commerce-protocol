# Agentic Trade Standard (SACP)

SACP is an HTTP profile for AI-agent shopping and checkout. An agent reads a shop's discovery document, searches the catalog, and receives a checkout handoff. The merchant stays merchant of record. The call does not carry a card number or a private key.

- Site: the `site` field in [sacp.identity.json](sacp.identity.json)
- Specification: [spec/](spec/) (text CC BY 4.0)
- Reference plugins: [plugins/](plugins/) (code Apache-2.0)
- Security contact: the `securityEmail` field in [sacp.identity.json](sacp.identity.json)

This is open draft 1.3.0-draft from LineSpotting AB. It has been proposed to ISO/TC 321 via SIS. It is not an ISO standard and it defines no certification. Feedback is through [GitHub Issues](https://github.com/LinespottingOrg/standard-agent-commerce-protocol/issues).

## Conformance levels

| Level | What a shop does |
|---|---|
| `rest-core` | Discovery, catalog, shipping, negotiation, and collection. TLS, problem+json, formats, pagination, rate limits, and the agent lane. |
| `rest-checkout` | Human checkout handoff. Adds HTTP Message Signatures, idempotency, ETag and If-Match, the checkout resource, and `agent_reference`. |
| `rest-enterprise` | Mandates, audit, signed webhooks on every call, and optional autonomous confirm. |

The reference plugins implement `rest-checkout`. Confirm of an autonomous checkout is refused with `autonomous_not_offered`. Payment happens on the shop's existing checkout page.

## Quick start

Each plugin directory has install steps. All of them publish `/.well-known/sacp.json` (or a documented redirect to it), a catalog, `human_handoff` checkout, `agent_reference`, and signed webhooks.

| Plugin | Path | Status |
|---|---|---|
| WooCommerce | [plugins/woocommerce](plugins/woocommerce) | Reference implementation |
| Shopify | [plugins/shopify](plugins/shopify) | Reference app proxy |
| Magento 2 | [plugins/magento](plugins/magento) | Reference module |
| PrestaShop | [plugins/prestashop](plugins/prestashop) | Reference module |
| Generic Node and Cloudflare Worker | [plugins/generic](plugins/generic) | Reference middleware |

The source site also names Wix, Squarespace, 1C-Bitrix, OpenCart, Tiendanube, and BigCommerce. Those plugins were described only. They are not in this repository yet. See [plugins/README.md](plugins/README.md).

## Develop

```bash
npm ci
npm test
npm run validate:examples
npx --yes @redocly/cli@2.15.0 lint spec/openapi/sacp-v1.yaml --config redocly.yaml
php packages/sacp-shop-php/tests/run.php
npm audit --audit-level=moderate
composer audit --locked --working-dir=packages/sacp-shop-php
```

Node 22 and PHP 8.1 or newer with sodium are required. Runtime code has no third-party npm or Composer packages.

## Names

The public name is Agentic Trade Standard (SACP). The spelled-out expansion is Standard Agent Commerce Protocol. The Swedish name is Agenthandelstandard. Earlier drafts said Swedish Agent Commerce Protocol. Problem `type` URIs and schema `$id` values from 1.3.0-draft still use `https://agenthandelstandard.se/` so existing documents stay interoperable. The canonical site is the `site` field in [sacp.identity.json](sacp.identity.json). `agenttradestandard.org` is a redirect alias, with the other hostnames in `redirectAliases`, and each 301s to that site.
