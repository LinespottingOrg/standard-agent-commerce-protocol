# 20-Year Architecture for Agentic Trade Standard / SACP

Designed for longevity (2026–2046+) with room for e-krona, new AI capabilities, regulatory changes, and future payment methods.

## Core Principles
- Modular multi-part specification
- Abstract models + concrete bindings (REST, MCP)
- Explicit extension points
- Strict versioning and deprecation policy
- Human-in-the-loop for high-assurance actions
- Merchant remains merchant of record

## Layers
1. **Discovery** – `/.well-known/sacp.json` or `/.well-known/agent-commerce` declares capabilities, versions, endpoints.
2. **Catalog** – Search and retrieve products with live price, stock, attributes, GTIN.
3. **Shipping** – Quote shipping options by postcode / address + cart.
4. **Handoff** – Negotiation, item collection, and purchase. Purchase returns a handoff URL for Swish, IBAN, card, crypto, or another name the shop declares. BankID is identity, not a payment. The API does not carry a card number or a private key.
5. **Extensions** – Pluggable handlers for new payment methods, identity systems, agent features.

## Extensibility Mechanisms
- Versioned endpoints (`/v1/`, `/v2/`)
- Capability flags in discovery document
- JSON Schema with `additionalProperties` and extension namespaces
- Payment handler registry (pluggable)
- Profile mechanism for regional variants (Swedish, Nordic, EU)

## Alignment
Maps cleanly to ACP and UCP where possible while adding Nordic-specific handoff patterns. Does not duplicate existing ISO work in TC 321 or TC 154.

## Reference Implementation
Reference plugins are free software under the Apache License 2.0 in this repository. They do not create an order and they do not charge a card.
