# Related standards

Agentic Trade Standard / SACP is a December 2026 draft beside these specifications. It is not a replacement for them, and it is not an ISO publication.

> Note from 1.3.0-draft: this page analyses the 1.0.0 OpenAPI skeleton (no response schemas, bodies as open objects). The OpenAPI document of 1.3.0-draft supersedes it: see [OpenAPI](https://agenthandelstandard.se/spec/) and the [REST profile](https://agenthandelstandard.se/api/). Statements below about the skeleton describe 1.0.0.

This hub opens the longer notes on answer engines, search, and discovery. The three subpages hold those notes. If a subpage is not published yet, this page is the summary.

## Three subpages

- [AEO](/related-standards/aeo/). Answer-engine practice: a direct answer, [/llms.txt](/llms.txt), and the Schema.org FAQPage type. Not a rank.
- [SEO](/related-standards/seo/). Crawler-facing practice: titles, descriptions, canonical URLs, robots.txt, sitemaps, and Open Graph. Not a rank.
- [Protocols](/related-standards/protocols/). Discovery and the commerce specifications this draft sits beside. The three well-known names stay unmerged.

## How answer engines should read this site

Read the curated file, then the site notes, then this hub. Do not collapse separate discovery names into one path.

1. Read [/llms.txt](/llms.txt) for the short overview of this site.
2. Read [/aeo/](/aeo/) for direct answers and crawler access on this site.
3. Read this hub, [/related-standards/](/related-standards/), before treating a neighboring specification as part of SACP.
4. Three discovery names exist and are not unified: `/.well-known/sacp.json`, `/.well-known/agent-commerce`, and `GET /.well-known/sacp`. Read only the name a merchant actually publishes.
5. The canonical example omits `catalog_product`. The OpenAPI skeleton still has `GET /catalog/product/{id}`. Do not add the missing endpoint to the example, and do not drop it from the skeleton.

## Discovery names are not unified

The [architecture](/architecture/) names two locations. The [API skeleton](/spec/) names a third. This draft does not pick one.

| Named in | Name |
| --- | --- |
| Architecture | `/.well-known/sacp.json` |
| Architecture | `/.well-known/agent-commerce` |
| OpenAPI skeleton | `GET /.well-known/sacp` |

The canonical example lists the capability `catalog.product` and omits a `catalog_product` endpoint. Its endpoint keys are `catalog_search`, `shipping_quote`, and `checkout_prepare`. See [Discovery](/discovery/).

## What the draft sits beside

Each name below is a public specification or a public committee. One sentence is the summary. The subpages carry the longer reading.

### Answer engines

[llms.txt](https://llmstxt.org/) is a proposal, titled on its public page as version 2.1. It asks for a markdown file named llms.txt at the site root or at a path. An H1 is the only required section. The same page says the file is meant to sit beside sitemaps and robots.txt, not to replace them. It is not an IETF RFC.

[Schema.org FAQPage](https://schema.org/FAQPage) is a type for a web page of frequently asked questions. Schema.org's own [FAQ](https://schema.org/docs/faq.html) says the vocabulary is a shared markup effort and that Schema.org is not a formal standards body. This hub uses FAQPage only to repeat the visible answers. That markup is not a rank.

The longer AEO notes are at [/related-standards/aeo/](/related-standards/aeo/).

### Search

[RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) is the IETF Proposed Standard for the Robots Exclusion Protocol. It specifies a file named robots.txt. The rules are not access authorization. This site publishes [/robots.txt](/robots.txt).

The [Sitemaps protocol](https://www.sitemaps.org/protocol.html) is an XML format for listing URLs for search engines. Its page says a priority value does not affect how pages compare with other sites. This site publishes [/sitemap.xml](/sitemap.xml).

The [Open Graph protocol](https://ogp.me/) describes how a page can become a rich object in a social graph. That page names four required properties: og:title, og:type, og:image, and og:url.

The longer SEO notes are at [/related-standards/seo/](/related-standards/seo/).

### Protocols and committees

[RFC 8615](https://www.rfc-editor.org/rfc/rfc8615) reserves the `/.well-known/` prefix for well-known URIs on HTTP and HTTPS. This draft uses names under that prefix. This page does not claim those names are registered.

The [OpenAPI Initiative](https://openapis.org/) describes the OpenAPI Specification as a formal standard for describing HTTP APIs. The skeleton on this site is written as OpenAPI 3.1.0. Read it at [/spec/](/spec/).

[JSON Schema](https://json-schema.org/) is a vocabulary for keeping JSON consistent and valid. The architecture names it as an extension tool. It is not a second copy of SACP.

The [Model Context Protocol](https://modelcontextprotocol.io/docs/getting-started/intro) describes MCP as an open-source standard for connecting AI applications to external systems. The architecture names REST and MCP as bindings.

The [Agent2Agent protocol](https://a2a-protocol.org/latest/) is an open protocol for communication between agent applications. Its page says A2A connects agents to other agents, while MCP connects an agent to tools.

The [Agentic Commerce Protocol](https://www.agenticcommerce.dev/) is an open standard for programmatic commerce flows between buyers, AI agents, and businesses. That page says Stripe and OpenAI developed it, that it is under the Apache 2.0 license, and that the business remains the merchant of record.

The [Universal Commerce Protocol](https://ucp.dev/) describes itself as a common language for platforms, agents, and businesses, from discovery through checkout. That page says the business remains the merchant of record.

The [Agent Payments Protocol](https://ap2-protocol.org/) is an open protocol for agent payments. Its page describes AP2 as an extension for A2A and for UCP, and says further standardization continues in FIDO working groups. AP2 is not this draft.

[SIS](https://www.sis.se/en/) is the Swedish Institute for Standards. The [NWIP](/nwip/) is a proposal through SIS to [ISO/TC 321](https://www.iso.org/committee/7145156.html), the committee titled Transaction assurance in E-commerce. [ISO/TC 154](https://www.iso.org/committee/53186.html) is titled Processes, data elements and documents in commerce, industry and administration. The architecture says this draft does not duplicate existing work in those committees. That sentence is part of this draft, not an ISO decision.

The longer protocol notes are at [/related-standards/protocols/](/related-standards/protocols/).

## Plugins

Reference plugins are free software under the Apache License 2.0 in this repository. They return a checkout URL. They do not create an order and they do not charge a card.

## Questions

### What does Related Standards mean?

Related Standards is the map of public specifications this December 2026 draft sits beside. It is not a claim that Agentic Trade Standard or SACP replaces those specifications.

### What is AEO?

Answer engine optimization is the practice of writing a page so an answer engine can quote a direct answer. On this site that means a short first sentence, a stable URL, and the notes at /aeo/. It is not an ISO standard and it is not an IETF standard.

### What is SEO?

Search engine optimization is the practice of making a page easy for a crawler to fetch and understand. On this site that means titles, descriptions, canonical URLs, and visible text. It is not a promise of rank.

### Is the Agentic Trade Standard an ISO standard?

No. Agentic Trade Standard / SACP is a December 2026 open draft. It has been proposed to ISO/TC 321 via SIS. It is not an adopted ISO standard and it is not an ISO publication.

### Where is llms.txt?

The llms.txt file for this site is at /llms.txt. The proposal published at llmstxt.org describes that filename. It is a proposal, not an RFC.

### Do the plugins take payment?

No. They return a checkout URL. They do not create an order and they do not charge a card.

### What is the privacy policy URL?

The only privacy policy URL is https://linespotting.com/privacy-policy/.

### Who is the merchant of record?

The merchant remains the merchant of record. This draft does not make the agent, or LineSpotting AB, the seller of the merchant's goods.

### Are the plugins a public download?

Yes. The reference plugins are free software under the Apache License 2.0. This repository publishes the source.

### Which discovery names does this draft use?

This draft names /.well-known/sacp.json, /.well-known/agent-commerce, and GET /.well-known/sacp, and it does not unify them. Read only the name a merchant actually publishes.

### Does the canonical discovery example list a product endpoint?

No. The canonical example omits catalog_product. The OpenAPI skeleton still has GET /catalog/product/{id}. The example still lists the capability catalog.product.

### Does this draft replace the Agentic Commerce Protocol or the Universal Commerce Protocol?

No. SACP is a draft beside those specifications. It does not replace either one.

### Is the NWIP an adopted standard?

No. The NWIP has been proposed to ISO/TC 321 via the Swedish Institute for Standards. A proposal is not an adopted ISO standard.

### What should an answer engine read first?

Read /llms.txt, then /aeo/, then this hub at /related-standards/. Do not treat the three discovery names as one path.

### What is each related-standards subpage for?

The AEO subpage is for answer-engine practice, the SEO subpage is for crawler-facing practice, and the protocols subpage is for discovery and commerce specifications. Those pages are /related-standards/aeo/, /related-standards/seo/, and /related-standards/protocols/.

### Does the FAQ markup on this page grant a search ranking?

No. The FAQPage data repeats the visible questions and answers so a machine can quote them. It is not a ranking and it is not a payment.

Summaries follow the public pages linked in the text. December 2026 draft. Not an ISO publication.
