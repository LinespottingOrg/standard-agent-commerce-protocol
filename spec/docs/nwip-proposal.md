# New Work Item Proposal (NWIP) – Draft for SIS / ISO

**Status**: Proposal only. SACP is an open draft from LineSpotting AB. This text has been proposed to ISO/TC 321 via SIS. It is not an ISO standard, and it is not a certification.

**Proposed title**: Transaction assurance in E-commerce — Principles and framework for AI agent-assisted commerce (SACP / Agentic Trade Standard)

**Proposed committee**: ISO/TC 321 (Transaction assurance in E-commerce), Working Group 5 (AI application)

**Proposed document type**: International Standard (multi-part) or Technical Specification initially, if ISO adopts the proposal. This repository does not publish an ISO standard.

## Scope
This document specifies principles, data models, and interface requirements for AI agents to discover, evaluate, and initiate purchases of goods and services in e-commerce environments while maintaining transaction assurance, consumer protection, and merchant control.

It covers:
- Machine-readable product catalog discovery and search (price, stock, attributes, GTIN)
- Shipping and fulfillment quoting
- Structured handoff of payment authorization (human-in-the-loop)
- Discovery documents and capability negotiation
- Extension mechanisms for future payment rails, identity methods, and agent capabilities

It does not prescribe specific payment networks, AI model architectures, or merchant back-end implementations.

## Purpose and Justification
AI shopping agents (e.g. Meta Muse, ChatGPT, Gemini) have reached tens of millions of users and already perform product selection accurately, yet fail at structured data access and payment finalization on most sites. Existing industry protocols (ACP, UCP, AP2, MCP) are open but not formal ISO standards and lack Nordic-specific considerations (BankID, Swish, VAT, local logistics).

A standardized, extensible framework under TC 321 will:
- Increase consumer trust and reduce disputes in AI-assisted transactions
- Enable merchants to expose catalogs once instead of custom integrations
- Support human-in-the-loop payment (critical for high-assurance methods like BankID)
- Provide long-term extensibility for emerging rails (e-krona, digital euro, stablecoins) without breaking existing implementations

Market need is verified by rapid adoption of agentic commerce in 2025–2026 and the absence of any ISO deliverable covering agent-to-merchant product discovery and checkout handoff.

## Stakeholders
- E-commerce merchants and platforms
- AI agent developers and platform operators
- Payment providers and banks
- Consumer organizations
- National standards bodies and regulators

## Sustainable Development Goals
SDG 8 (Decent work and economic growth), SDG 9 (Industry, innovation and infrastructure), SDG 12 (Responsible consumption)

## Proposed multi-part structure (20-year longevity)
1. Vocabulary and principles
2. Catalog and discovery
3. Shipping and quoting
4. Checkout and payment handoff
5. Extensions and versioning

## Next steps for SIS
1. This proposal has been sent to ISO/TC 321 via SIS. ISO has not adopted it.
2. SIS assesses national interest and routes within ISO/TC 321.
3. LineSpotting offers to provide project leadership and reference implementation.

Prepared by LineSpotting AB, December 2026.
