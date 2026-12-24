# Protocol standards — Agentic Trade Standard

Related Standards. December 2026 draft. Not an adopted ISO standard.

> Note from 1.3.0-draft: this page analyses the 1.0.0 OpenAPI skeleton (no response schemas, bodies as open objects). The OpenAPI document of 1.3.0-draft supersedes it: see [OpenAPI](https://agenthandelstandard.se/spec/) and the [REST profile](https://agenthandelstandard.se/api/). Statements below about the skeleton describe 1.0.0.

This December 2026 draft names discovery, catalog, shipping quote, and checkout handoff. It is not an adopted ISO standard.

- https://agenthandelstandard.se/related-standards/
- https://agenthandelstandard.se/related-standards/aeo/
- https://agenthandelstandard.se/related-standards/seo/
- https://agenthandelstandard.se/related-standards/protocols/

## What this draft specifies

The NWIP scope is discovery, a catalog, a shipping quote, and a checkout handoff. The catalog fields it names are price, stock, attributes, and GTIN. It also names capability negotiation and extension mechanisms. It does not prescribe a payment network, an AI model architecture, or a merchant back end.

The merchant remains merchant of record. High-assurance payment stays human-in-the-loop. The reference plugins are draft bindings. Reference plugins return a store checkout URL. They do not create an order and they do not charge a card.

### What is in scope?

Discovery, catalog, shipping quote, and checkout handoff. Price, stock, attributes, and GTIN are the catalog fields the NWIP names.

### Who takes the payment?

The merchant remains merchant of record. A person stays in the loop. Reference plugins return a store checkout URL. They do not create an order and they do not charge a card.

## Three discovery names

The three discovery names are not unified.

- Architecture: `/.well-known/sacp.json` or `/.well-known/agent-commerce`.
- OpenAPI skeleton: `GET /.well-known/sacp`.

Those are three different strings. The draft does not pick one.

### Which three names exist?

The architecture names `/.well-known/sacp.json` or `/.well-known/agent-commerce`. The OpenAPI file names `GET /.well-known/sacp`. They are not unified.

### Does the skeleton put discovery at the site root?

No. The path key is `/.well-known/sacp` and the server URL is `https://example.com/wp-json/agent-commerce/v1`. This draft does not reconcile that pair with the architecture names.

## Canonical discovery example

The example file is [example-well-known-sacp.json](https://agenthandelstandard.se/files/example-well-known-sacp.json). These are the keys it actually sets. No response schemas are added here.

| Key | Value in the example |
| --- | --- |
| `protocol` | sacp |
| `version` | 1.1.0-draft |
| `name` | Agentic Trade Standard |
| `capabilities` | catalog.search, catalog.product, shipping.quote, checkout.handoff |
| `endpoints.catalog_search` | `/wp-json/agent-commerce/v1/catalog/search` |
| `endpoints.shipping_quote` | `/wp-json/agent-commerce/v1/shipping/quote` |
| `endpoints.checkout_prepare` | `/wp-json/agent-commerce/v1/checkout/prepare` |
| `payment_handoff` | swish, iban, card, crypto |
| `extensions.future_rails` | ekrona, digital_euro |

The example omits `catalog_product` even though the skeleton has `GET /catalog/product/{id}`. The OpenAPI file has no response bodies.

### Which endpoint keys are present?

`catalog_search`, `shipping_quote`, and `checkout_prepare`. All three sit under `/wp-json/agent-commerce/v1/`.

### What is missing?

`catalog_product`. The capability `catalog.product` is present, but there is no endpoint key for it. The skeleton still has `GET /catalog/product/{id}`.

## RFC 8615

[RFC 8615](https://www.rfc-editor.org/info/rfc8615) is titled Well-Known Uniform Resource Identifiers (URIs). It is an IETF Proposed Standard by M. Nottingham, May 2019. It defines the path prefix `/.well-known/` for selected URI schemes, and it obsoletes RFC 5785. A well-known URI has that prefix at the start of the path. `/foo/.well-known/example` is not a well-known URI.

The architecture names are site-root forms. The skeleton lists the server URL and the path `/.well-known/sacp` as separate fields. Joining them does not put `/.well-known/` at the start of the path. This draft does not register a suffix. A fetch of the [IANA Well-Known URIs registry](https://www.iana.org/assignments/well-known-uris/) on 2 December 2026, whose page said it was last updated 2026-10-26, did not list `sacp`, `sacp.json`, or `agent-commerce`.

### What is the RFC title?

Well-Known Uniform Resource Identifiers (URIs). RFC 8615, May 2019, M. Nottingham, IETF Proposed Standard.

### Are these suffixes registered?

Not in the IANA Well-Known URIs registry fetched on 2 December 2026. The missing suffixes are sacp, sacp.json, and agent-commerce.

## OpenAPI 3.1

The skeleton file declares `openapi: 3.1.0`. That version string is the [OpenAPI Specification v3.1.0](https://spec.openapis.org/oas/v3.1.0), a language-agnostic description of HTTP APIs. Read the rendered skeleton at [/spec/](https://agenthandelstandard.se/spec/) and the file at [/files/sacp-v1.yaml](https://agenthandelstandard.se/files/sacp-v1.yaml). This page does not invent schemas.

The file info title is Agentic Trade Standard / SACP API, version 1.3.0-draft. Its description says catalog search, shipping quotes, and payment handoff. The server URL is `https://example.com/wp-json/agent-commerce/v1`. Success responses are descriptions only. There is no response content and no response schema.

### Which OpenAPI version does the file declare?

`openapi: 3.1.0`. The human page is [/spec/](https://agenthandelstandard.se/spec/) and the file is [/files/sacp-v1.yaml](https://agenthandelstandard.se/files/sacp-v1.yaml).

### Are response schemas in the file?

No. The file has no response bodies. Each success response is a description only.

## MCP

The architecture names concrete bindings (REST, MCP). The NWIP also names MCP, in the same list as ACP, UCP, and AP2: existing open industry protocols, not formal ISO standards. MCP is not an ISO standard. The [Model Context Protocol](https://modelcontextprotocol.io/) site describes MCP as an open-source standard for connecting AI applications to external systems, including data sources, tools, and workflows.

The WordPress reference exposes a JSON-RPC tools surface at `/wp-json/agent-commerce/v1/mcp`. That path is not written in the architecture note, the NWIP, the discovery example, or the OpenAPI skeleton.

### Where does the draft name MCP?

In the architecture phrase concrete bindings (REST, MCP), and in the NWIP list of existing open industry protocols. MCP is not an ISO standard.

### What URL does this page record for WordPress?

The WordPress reference exposes a JSON-RPC tools surface at `/wp-json/agent-commerce/v1/mcp`. That path is not in the four source files named on this page.

## ACP, UCP, and AP2

The NWIP calls ACP, UCP, and AP2 existing open industry protocols, not formal ISO standards, and says they lack Nordic-specific considerations such as BankID, Swish, VAT, and local logistics. The architecture says this draft maps cleanly to ACP and UCP where possible, adds Nordic-specific handoff patterns, and does not duplicate existing ISO work in TC 321 or TC 154. The NWIP does not say, in those words, that this draft does not copy them. Their message formats are not in the draft files, so this page does not invent them.

### What does the NWIP call ACP, UCP, and AP2?

Existing open industry protocols, not formal ISO standards. It also says they lack Nordic-specific considerations such as BankID, Swish, VAT, and local logistics.

### Does this page define their messages?

No. The draft files do not contain ACP, UCP, or AP2 message formats, so this page does not invent them.

## ISO/TC 321

The NWIP is a proposal via SIS. It is not published by ISO. LineSpotting AB prepared it in December 2026 and has proposed it to ISO/TC 321 via [SIS](https://www.sis.se/delta-och-paverka/). ISO has not adopted it. The proposal text is on [/nwip/](https://agenthandelstandard.se/nwip/).

[ISO/TC 321](https://www.iso.org/committee/7145156.html) exists. Its title is Transaction assurance in E-commerce. The public roster includes Working Group 5, AI application, which is the working group the NWIP names. That fact does not make this draft an ISO work item or an adopted standard.

### Is the NWIP an ISO standard?

No. It is a proposal prepared by LineSpotting AB in December 2026 and proposed via SIS. ISO has not adopted it. Read it at [/nwip/](https://agenthandelstandard.se/nwip/).

### Does TC 321 exist?

Yes. ISO/TC 321 is Transaction assurance in E-commerce. Its public page lists Working Group 5, AI application. That does not make this draft an ISO work item.

## HTTP methods in the skeleton

These are the only operations in [sacp-v1.yaml](https://agenthandelstandard.se/files/sacp-v1.yaml). The server URL is `https://example.com/wp-json/agent-commerce/v1`.

### GET /.well-known/sacp

Discovery document. Response 200 description: capability document. No request body. No response schema.

### POST /catalog/search

The request body is required. The schema is an object with `query` as a string and `max_price` as a number. The file does not mark those two properties required. Response 200 description: matching products. No response schema.

### GET /catalog/product/{id}

`id` is a required path string. Response 200 description: product. No response schema.

### POST /shipping/quote

The request body is required. The schema is an object with no properties. Response 200 description: shipping options. No response schema.

### POST /checkout/prepare

The request body is required. The schema is an object with no properties. Response 200 description: payment handoff payload (Swish, BankID, etc.). No response schema.

Shipping and checkout bodies are empty objects in the skeleton. That is all the skeleton defines. It defines no response bodies.

### What methods are defined?

GET discovery, POST catalog/search, GET catalog/product/{id}, POST shipping/quote, and POST checkout/prepare.

### What is the search body?

An object with query as a string and max_price as a number. Shipping and checkout bodies are objects with no properties. That is all the skeleton defines for those requests. It defines no response bodies.

## Extension points

The architecture names these extension points. The skeleton does not declare `additionalProperties`.

- Versioned endpoints (`/v1/`, `/v2/`)
- Capability flags in the discovery document
- JSON Schema with `additionalProperties` and extension namespaces
- Payment handler registry (pluggable)
- Profile mechanism for regional variants (Swedish, Nordic, EU)

The discovery example names future rails `ekrona`, `digital_euro`, and `cards`. The NWIP separately names e-krona, digital euro, and stablecoins as later extensibility. Do not read any of those names as rails that exist in the plugin.

### Which extension points are named?

Versioned endpoints, capability flags, additionalProperties with extension namespaces, a payment handler registry, and regional profiles.

### Do ekrona, the digital euro, or cards exist in the plugin?

No claim of that kind is made here. The discovery example only names ekrona, digital_euro, and cards under extensions.future_rails.

## Mini FAQ

### Is Agentic Trade Standard an adopted ISO standard?

No. This is a December 2026 draft from LineSpotting AB. The NWIP is a proposal via SIS. ISO has not published this document.

### What does this draft specify?

Discovery, a catalog, a shipping quote, and a checkout handoff. The catalog covers price, stock, attributes, and GTIN. The merchant remains merchant of record. Payment stays human-in-the-loop.

### Do the reference plugins create an order or charge a card?

No. They do not create an order and they do not charge a card. That is true of every reference plugin.

### Do the reference plugins return a store checkout URL?

Yes. The reference plugins return a store checkout URL. They still do not create an order and they do not charge a card. That URL is not a field in the discovery example and not a response schema in the OpenAPI skeleton.

### Are the three discovery names one path?

No. They are not unified. The architecture says /.well-known/sacp.json or /.well-known/agent-commerce. The OpenAPI skeleton says GET /.well-known/sacp.

### What keys does the canonical discovery example set?

protocol is sacp, version is 1.1.0-draft, and name is Agentic Trade Standard. capabilities include negotiation.offer, collection.items, and checkout.handoff. payment_handoff is swish, iban, card, and crypto. identity_handoff is bankid. extensions.future_rails is ekrona and digital_euro.

### Does the discovery example include a product endpoint?

No. The example omits catalog_product. The OpenAPI skeleton still has GET /catalog/product/{id}. The skeleton gives that operation no response schema.

### What is RFC 8615?

RFC 8615 is Well-Known Uniform Resource Identifiers (URIs), an IETF Proposed Standard by M. Nottingham, May 2019. It defines the /.well-known/ prefix. It does not define this draft. The suffixes sacp, sacp.json, and agent-commerce were not in the IANA Well-Known URIs registry fetched on 2 December 2026.

### Which HTTP operations are in the skeleton?

GET /.well-known/sacp, POST /catalog/search, GET /catalog/product/{id}, POST /shipping/quote, and POST /checkout/prepare. The server URL in the file is https://example.com/wp-json/agent-commerce/v1. That is the whole list.

### What request bodies does the skeleton define?

Catalog search is an object with query as a string and max_price as a number. Shipping quote and checkout prepare are objects with no properties. No operation defines a response body. Each 200 response is a description only.

### Is MCP an ISO standard?

No. The architecture names MCP as a concrete binding next to REST. The NWIP lists MCP as an existing open industry protocol, not a formal ISO standard. The Model Context Protocol site describes MCP as an open-source standard for connecting AI applications to external systems.

### Where is the WordPress MCP surface?

The WordPress reference exposes a JSON-RPC tools surface at /wp-json/agent-commerce/v1/mcp. That path is not written in the architecture note, the NWIP, the discovery example, or the OpenAPI skeleton.

### Does this draft publish ACP, UCP, or AP2 message formats?

No. The NWIP calls ACP, UCP, and AP2 existing open industry protocols, not formal ISO standards. The draft files do not include their message formats. The architecture says the draft maps to ACP and UCP where possible and does not duplicate existing ISO work in TC 321 or TC 154.

### Has ISO published this NWIP?

No. ISO/TC 321 is the committee titled Transaction assurance in E-commerce, and its public roster includes Working Group 5, AI application. This NWIP is a December 2026 proposal for SIS to route. It is not an ISO publication.

December 2026 draft. Not an adopted ISO standard. Drawn from docs/architecture.md, docs/nwip-proposal.md, discovery/example-well-known-sacp.json, and openapi/sacp-v1.yaml, plus the RFC, IANA, OpenAPI, MCP, and ISO pages linked above.
