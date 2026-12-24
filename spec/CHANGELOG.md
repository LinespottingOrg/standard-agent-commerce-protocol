# Changelog

What changed in each version of the Agentic Trade Standard (SACP).

The public name is Agentic Trade Standard (SACP). The spelled-out expansion is Standard Agent Commerce Protocol. Drafts through 1.3.0-draft were first published as AgentHandel Standard, with the expansion Swedish Agent Commerce Protocol. Problem `type` URIs and schema `$id` values still use `https://agenthandelstandard.se/` so this draft stays interoperable. The human-readable home is the `site` field in [sacp.identity.json](../sacp.identity.json).

## 1.3.0-draft · 2026-12-05

Minor version. Additive. A shop that does not advertise `rest.profile` behaves as in 1.2.0. One field is deprecated, none is removed.

- Added the [REST profile](https://agenthandelstandard.se/api/): transport and TLS, versioning and deprecation, HTTP Message Signatures (RFC 9421) with key discovery through JWKS and a replay defence, `Idempotency-Key`, RFC 9457 problem+json errors with an [error code registry](https://agenthandelstandard.se/api/#error-registry), cursor pagination, rate-limit headers, ETag with `If-Match`, formats for money, time and country, signed webhooks, security and privacy rules, and the conformance levels `rest-core`, `rest-checkout` and `rest-enterprise`.
- Added the OpenAPI 3.1 document [`/openapi.yaml`](https://agenthandelstandard.se/openapi.yaml) and [`/openapi.json`](https://agenthandelstandard.se/openapi.json), with request and response schemas, security schemes, error responses and webhooks. It replaces the skeleton and is also served at `/openapi/sacp-v1.yaml`. It passes `redocly lint` with no warnings.
- Added three checkout calls and the checkout resource: `GET /checkout/{checkout_id}`, `POST /checkout/{checkout_id}/confirm` (autonomous checkout only) and `POST /checkout/{checkout_id}/cancel`, with the states `awaiting_human`, `ready_to_confirm`, `confirmed`, `expired`, `cancelled` and `failed`.
- Added JSON Schemas [`rest.schema.json`](https://agenthandelstandard.se/schemas/rest.schema.json), [`problem.schema.json`](https://agenthandelstandard.se/schemas/problem.schema.json) and [`discovery.schema.json`](https://agenthandelstandard.se/schemas/discovery.schema.json), the [error registry](https://agenthandelstandard.se/files/sacp-error-registry.json) and signature test vectors.
- Changed the error bodies of 1.1.0 and 1.2.0: they are now also `application/problem+json` and carry `type`, `title` and `status`. Every existing member stays.
- Changed `POST /checkout/prepare`: the answer carries `checkout_id` and `status`, and `handoff` is present only for `human_handoff`.
- Deprecated a plain number as `max_price` in catalog search. Use a money object with a decimal-string amount and an ISO 4217 currency.
- Changed the discovery example: capabilities `checkout.status` and `rest.profile`, the extension `extensions.rest`, and the endpoints for status, cancel and keys.
- Added answers to [the FAQ](https://agenthandelstandard.se/aeo/#how-agent-authenticates).
- Added from community feedback: [standing mandates and batch approval](https://agenthandelstandard.se/authority/#standing-mandates), with limits per order, per day, per supplier and per category, escalation to `human_handoff` outside the policy, exception-only review and a per-mandate audit log. New optional mandate member `standing`, new reason `outside_standing_policy`, new capability `authority.standing`.
- Added from community feedback: the [agent reference](https://agenthandelstandard.se/api/#agent-reference) (`key_id`, `mandate_id`, `checkout_id`, `ref`) as a critical data element. It is required on every checkout answer, order and webhook event, in the schemas and the OpenAPI document, and must be kept through settlement and reconciliation (requirement `C-5`).
- Added from community feedback: [agent behaviour typologies](https://agenthandelstandard.se/phases/#agent-typologies). Fraud and AML monitoring should score declared agent traffic against agent-specific baselines, per mandate and per agent key. The signals a shop can pass to PSP or bank screening are listed.
- Added from community feedback: [the mandate as a signed, scoped, expiring token](https://agenthandelstandard.se/authority/#signed-token), verified through JWKS and bound to the agent key.
- Added from community feedback: [discovery first](https://agenthandelstandard.se/phases/#discovery-first). A shop can implement the shopping phase alone and claim `rest-core`.
- Fixed in the site review: the Content-Security-Policy no longer lists a hash for each JSON-LD block (a data block is never executed, so the hashes were not needed), which keeps the header well under the 2000-character limit of the host. The pages that repeated one menu label no longer do.

## 1.2.0-draft · 2026-12-04

Minor version. Additive. Every new field is optional. A shop that does not advertise `agent.lane` behaves as in 1.1.0.

- Added [agentic shopping and agentic checkout](https://agenthandelstandard.se/phases/): a declared, machine-readable agent lane. Every request carries `agent_phase` (`shopping` or `checkout`) and, at checkout, `checkout_mode` (`human_handoff` or `autonomous`).
- Shopping (discovery, browsing, comparison, cart building, recommendation) creates no financial obligation and requires identification and rate limits. Checkout (executing or initiating a payment or an order commitment) requires intent binding, authority where advertised, and fraud and risk signals labelled separately from shopping.
- Merchants' fraud teams should label and score the two phases separately. A shopping volume is not by itself a checkout risk. A missing or mismatched phase is itself a risk signal.
- Added JSON Schemas [`agent-lane.schema.json`](https://agenthandelstandard.se/schemas/agent-lane.schema.json) and [`agent-lane-outcomes.schema.json`](https://agenthandelstandard.se/schemas/agent-lane-outcomes.schema.json), and the answers 400, 403 and 429 for phase and rate-limit errors.
- Changed the discovery example: capability `agent.lane` and the extension `agent_lane`. Autonomous checkout is a separate, optional capability, `checkout.autonomous`.
- Added answers to [the FAQ](https://agenthandelstandard.se/aeo/#shopping-vs-checkout).

## 1.1.0-draft · 2026-12-04

Minor version. Additive. Every new field is optional. A shop that does not advertise the new capabilities behaves as in 1.0.0.

- Added [approved terms (intent binding)](https://agenthandelstandard.se/intent-binding/): a hashed terms snapshot, a re-quote at checkout, a tolerance policy that defaults to zero for price increases, the `terms_changed` answer with a diff, and a rule that the customer confirmation shows exactly the bound terms.
- Added the [authority layer](https://agenthandelstandard.se/authority/): a signed mandate that separates capability from authority, delegation, scope and spend limits, an approval matrix with named approvers, approval evidence bound to the terms hash, policy-bound execution, revocation, an audit trail, and the levels `consumer` and `enterprise`. Compatible with any external authority or governance provider.
- Added JSON Schemas under [`/schemas/`](https://agenthandelstandard.se/schemas/terms-snapshot.schema.json) and examples under `/files/example-*.json`.
- Changed `POST /checkout/prepare` in the OpenAPI skeleton: optional `approved_terms` and `authority` in the request, and the answers 403, 409 and 428.
- Changed the discovery example: capabilities `terms.binding` and `authority.mandate`, and the extensions `terms_binding` and `authority`.
- Added answers to [the FAQ](https://agenthandelstandard.se/aeo/#price-change-before-checkout).

## 1.0.0-draft · 2026-12-02

First public draft. Catalog search, shipping quotes, negotiation, item collection and the purchase handoff. On 2026-12-03 the text named negotiation, item collection and purchase without a version change.
