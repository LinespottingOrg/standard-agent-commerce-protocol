# AEO standards

Canonical: https://agenthandelstandard.se/related-standards/aeo/

> Note from 1.3.0-draft: this page analyses the 1.0.0 OpenAPI skeleton (no response schemas, bodies as open objects). The OpenAPI document of 1.3.0-draft supersedes it: see [OpenAPI](https://agenthandelstandard.se/spec/) and the [REST profile](https://agenthandelstandard.se/api/). Statements below about the skeleton describe 1.0.0.

Kicker: Related Standards

Answer engine optimization is the work of publishing a page so an agent can quote it without guessing.

This page is a December 2026 draft for a merchant or an agent who needs a sentence they can repeat. It is not an adopted ISO standard. It does not define a new response schema. It names outside specifications, says what a site may publish, and says what those specifications are not.

The documents menu still has a separate answer-engines note at `/aeo/`. This page is the related-standards note. Finding pages, previews, and the rest of canonical practice stay on the SEO page at `/related-standards/seo/`. Protocol neighbors stay on the protocols page at `/related-standards/protocols/`. The menu hub is `/related-standards/`.

In this section: Hub `/related-standards/`, this page `/related-standards/aeo/`, SEO `/related-standards/seo/`, Protocols `/related-standards/protocols/`.

## llms.txt

llms.txt is a community proposal for a markdown file that gives an agent a short map of a site. It is not an RFC.

### What a site should publish

Publish the file only if you want agents to start from a curated map. The proposal, read at https://llmstxt.org/, uses the filename `llms.txt` at the origin root or at a path that covers the pages under that path. The only section it treats as required is an H1 naming the site. A blockquote summary, an optional base-URL line, and H2 sections of links may follow. Links should point at markdown the agent can read. The proposal also suggests two link relations: an alternate markdown version of a page, and a described-by link to the `llms.txt` that covers that page. Those relations can be HTML link elements or an HTTP Link header.

On this documentation host the root location the proposal names is `https://agenthandelstandard.se/llms.txt`. A missing file is not a fault in this draft. A file under a deeper path covers that path, and the more specific file wins when two could apply. That is the proposal’s own rule, summarized here, not a rule this draft adds.

### What it is not

It is not a law, not an IETF standard, and not an ISO standard. The proposal page presents it as a proposal, with a public repository for discussion. It is not `robots.txt`: that file is a crawl preference, while `llms.txt` is a map an agent reads when it needs a topic. It is not a sitemap. A sitemap lists addresses for indexing. This file is a short guide, and the detail stays behind the links. It is not a substitute for the pages themselves. It is not required for Agentic Trade Standard discovery, catalog, shipping, or payment handoff.

### Is llms.txt an RFC?

No. It is a community proposal published at llmstxt.org. This draft does not turn it into a conformance test.

### Does a missing llms.txt break a merchant site?

No. The proposal describes an optional file. An agent that does not find one reads the pages it is allowed to fetch.

## Robots Exclusion Protocol

RFC 9309 is the IETF standards-track Robots Exclusion Protocol, published in September 2022. It tells crawlers which paths a site asks them not to fetch.

https://www.rfc-editor.org/rfc/rfc9309

### What a site should publish

Publish one `robots.txt` at the origin root if you want to state a preference. The file is groups. A group starts with one or more user-agent lines and then allow or disallow rules. A crawler matches its own product token to a group. The match is case-insensitive. If no named group matches, the crawler uses the group whose user-agent is `*`, when that group exists. If nothing matches, no rules apply. The path `/robots.txt` itself is implicitly allowed. The most specific matching path wins. When an allow and a disallow are equivalent, the allow should be used.

This documentation site publishes a single group: `User-agent: *` and `Allow: /`, plus a sitemap line. That group does not ask answer-engine crawlers to stay away. A merchant who wants a different preference names the operator token in its own group. A named group replaces the star group for that token, so copy any path bans you still want into the named group.

### What it is not

It is not access control. RFC 9309 says the rules are not a form of access authorization. A client can ignore them. It is not a list of answer-engine crawlers. The RFC defines the product-token mechanism and uses a fictional example token. It does not name the crawlers in the next section. It is not a content license, not a privacy policy, and not a promise that a user-triggered fetch will honor the file. It is not an ISO standard.

### Does robots.txt grant or refuse access?

No. It records a request. Locks, authentication, and payment stay elsewhere.

### Which group applies on this docs site?

The published file has only the star group, and that group allows the site. A crawler with no more specific group is asked to follow that.

## Named crawler tokens

GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Google-Extended, and Applebot-Extended are product tokens published by their operators. They are not a standard.

### What a site should publish

Publish a named group only when you want a preference that differs from the star group. Leave the token out if the star group already says what you mean. Do not invent tokens. Use the spelling the operator documents. These notes are summaries of the operator pages read for this draft, not a copy of those pages.

- **GPTBot.** OpenAI documents this token for crawling that may be used to train its generative models. Disallowing it is how OpenAI says the content should not be used for that training. The search setting is separate. Source: https://developers.openai.com/api/docs/bots
- **OAI-SearchBot.** OpenAI documents this token for surfacing sites in ChatGPT search. OpenAI says a site that opts out is not shown in those search answers, though it can still appear as a navigational link. Allowing both this token and GPTBot does not make them the same control. OpenAI says the settings are independent, and that a robots.txt change for search can take about a day to be picked up.
- **ChatGPT-User.** OpenAI documents this token for fetches a person starts in ChatGPT, including custom GPTs. It is not an automatic crawl. OpenAI says robots.txt rules may not apply, and that this token is not how you opt out of search. Search opt-out is OAI-SearchBot.
- **PerplexityBot.** Perplexity documents this token for surfacing and linking sites in Perplexity search. Perplexity says it is not used to crawl content for foundation models, and that a robots.txt change can take up to a day. Source: https://docs.perplexity.ai/docs/resources/perplexity-crawlers
- **ClaudeBot.** Anthropic documents this token for collecting web content that could contribute to model training. Restricting it is how Anthropic says future material should stay out of those training sets. Anthropic says its bots honor robots.txt. Anthropic also documents other robots, including a search robot and a user-triggered robot. Those are separate tokens. Source: https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
- **Google-Extended.** Google documents this as a standalone product token. It has no separate HTTP user-agent string. Crawling is done by existing Google crawlers, and the token records whether that crawled content may be used to train later Gemini models and for grounding in certain Gemini products. Google says the token does not affect inclusion in Google Search and is not a Search ranking signal. Source: https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
- **Applebot-Extended.** Apple documents this as a control on how data crawled by Applebot may be used to train Apple foundation models. Apple says the token does not itself crawl pages, that pages which disallow it can still appear in search results, and that the token is not considered when Search ranks results. The crawling user agent is Applebot, which is a different token. Source: https://support.apple.com/en-gb/119829

### What it is not

The seven names are not a registry inside RFC 9309, not an ISO list, and not a single robot. Blocking one does not block the others. A training token is not a search token. Google-Extended and Applebot-Extended are controls on later use of crawled data. They are not proof that a separate crawler with that name fetched the page. A user-triggered token is not a promise that `robots.txt` will be honored. None of these tokens is Agentic Trade Standard, and none of them charges a card or changes who the merchant of record is.

### If a site names one token, has it named them all?

No. Each operator publishes its own token, and operators that publish more than one say the settings are independent.

### Does Google-Extended fetch pages under that name?

No. Google says it has no separate HTTP user-agent string. The token is a robots.txt control on later use.

## Schema.org FAQPage and QAPage

FAQPage and QAPage are Schema.org types for questions on a web page. They are vocabulary, not an ISO standard.

- https://schema.org/FAQPage
- https://schema.org/QAPage

### What a site should publish

Publish the type that matches the page a person can read. Schema.org describes FAQPage as a web page that presents one or more frequently asked questions. It describes QAPage as a web page focused on a specific question and its answers, for example a question-and-answer site. Use FAQPage for a list the site itself wrote, with one accepted answer per question. Use QAPage when the page is one question. Put the same words in the HTML and in any structured data. Do not mark up a question that is not on the page. This page uses FAQPage for the Mini FAQ at the bottom only.

### What it is not

It is not an ISO standard, not a W3C syntax, and not a response schema invented by this draft. It does not promise a citation, a rich result, or a ranking. It does not replace the visible answer. It does not make the merchant into an answer engine, and it does not move merchant-of-record status. QAPage is not a second name for FAQPage. Pick the type that matches the page.

### When is QAPage the wrong type?

When the page is a list of questions the site wrote. That list is an FAQPage. QAPage is for one question and the answers to it.

### Can the markup add answers the page does not show?

No. The visible text is the source. The structured data repeats it. An agent should quote the visible answer.

## JSON-LD

JSON-LD 1.1 is the W3C syntax for writing linked data as JSON. It is not the vocabulary those statements use.

https://www.w3.org/TR/json-ld11/

### What a site should publish

The W3C Recommendation of 16 July 2020 defines a JSON serialization of linked data that ordinary JSON parsers can read. In HTML, the usual place is a script element whose type is `application/ld+json`. The `@context` says which vocabulary the keys come from. For the questions on this page, that vocabulary is Schema.org and the type is FAQPage. Publish one block that matches the visible page-level questions. Do not add a second block that contradicts the first. Do not publish JSON-LD for the short questions under each section above. Those stay in the prose so the structured copy does not grow past the list a person can check.

### What it is not

It is not Schema.org. Schema.org is a vocabulary. JSON-LD is one syntax for it. Microdata and RDFa are other syntaxes. This draft does not require a merchant to pick JSON-LD for a shop. It is not an answer-engine response schema, not the catalog schema, and not the discovery document. It is not an ISO standard. A JSON-LD block that the page does not show is not something an agent should prefer over the sentences on the page.

### Is JSON-LD the same thing as Schema.org?

No. JSON-LD is the W3C syntax. Schema.org is a vocabulary you can write in that syntax.

### Which questions does the JSON-LD on this page cover?

Only the Mini FAQ at the bottom. The two-question notes under each section are not in that script.

## Well-known URIs

RFC 8615 reserves the path prefix `/.well-known/` so origin-wide metadata has one place and names can be registered instead of colliding.

https://www.rfc-editor.org/rfc/rfc8615

### What a site should publish

RFC 8615, a standards-track memo from May 2019, obsoletes RFC 5785. A well-known URI is one whose path begins with `/.well-known/`, on a scheme that allows it, including HTTPS. The name is only well-known at the top of the path. The same shape under some other folder is not a well-known URI. New names are supposed to be registered, and a registered name cannot contain a slash. The memo does not say which discovery file a shop must serve.

This draft lists three names and does not unify them. Read the discovery note before you pick one.

- `/.well-known/sacp.json` — one of the two locations named in the architecture.
- `/.well-known/agent-commerce` — the other location named in the architecture.
- `GET /.well-known/sacp` — the path in the OpenAPI skeleton.

A merchant should serve the discovery document at the path that merchant’s implementation actually uses, and should say which path in human text. An agent should call the path the merchant documented. It should not rewrite one name into another. The example discovery file and the API skeleton are unchanged by this page. See Discovery.

### What it is not

The prefix is not a format. RFC 8615 does not define the JSON inside an Agentic Trade Standard file. The three names are not one registered suffix, and this page does not claim that any of them has been registered. They are not `robots.txt` and they are not `llms.txt`. The llms.txt proposal discusses well-known URIs and rejects that location for its own file, because a well-known URI sits at the origin root and many publishers control only a path. That is why a markdown map and a discovery file can both exist and still mean different things. A well-known file does not charge a card and does not make the agent the merchant of record.

### Why do discovery files use /.well-known/?

Because RFC 8615 set that prefix aside for origin-wide metadata, so a client can look in one place without guessing a folder the shop invented.

### Which of the three names should an agent call?

The one the merchant serves. This draft does not define the other two as aliases.

## Speakable

Schema.org documents a speakable property for marking passages that are especially suitable to read aloud. This draft does not require it.

https://schema.org/speakable

### What a site should publish

Nothing, unless the merchant chooses to mark a short passage that is already on the page. The property is used on Article and WebPage. The value can be a URL that points at an element id, or a SpeakableSpecification that carries a CSS selector or an XPath. The page read for this note is schema.org’s own page for the property, including its development view of the vocabulary. It documents the property. It does not say every merchant page must carry it, and it does not define an Agentic Trade Standard field.

### What it is not

It is not a stable requirement of this draft. It is not an ISO test. It is not a substitute for the visible answer, for `llms.txt`, or for FAQPage. An agent must not assume a speakable block exists. If one exists, the words it points at should be words a person can already see. Marking a passage does not grant a citation and does not change payment or merchant of record.

### Must a merchant publish speakable markup?

No. The property is documented vocabulary. This draft does not make it mandatory.

### Did this draft find a requirement that every page mark speech sections?

No. The schema.org page documents the property. It does not impose a requirement on this draft, so none is claimed here.

## Open Graph

Open Graph is a preview format. It lets another site show a title, a type, an image, and a URL for a page. It is not an answer format.

https://ogp.me/

### What a site should publish

The protocol’s basic fields are `og:title`, `og:type`, `og:image`, and `og:url`. A short description and a site name are optional and widely used. Put them in the head of a public page, and point `og:url` at the same preferred URL as the canonical link. The description should be the page, not an offer. This page sets those preview fields. The SEO page does too. That is the whole of the claim: the SEO and AEO pages on this site already use the preview format.

### What it is not

It is not AEO, not Schema.org, and not a catalog. It does not describe products, stock, or shipping. It does not replace the SEO page, which keeps the rest of preview practice. It is not an ISO standard. A preview card is not a quote an agent should prefer over the body of the page. It is not a ranking method, and this page makes no ranking claim.

### Is Open Graph how an agent should read the answer?

No. It is how another site builds a preview card. The answer is the visible prose.

### Where is the rest of the preview guidance?

On the SEO page. This page does not repeat it.

## Canonical links

RFC 6596 defines the canonical link relation so an author can name one preferred IRI when the same content is available at more than one address.

https://www.rfc-editor.org/rfc/rfc6596

### What a site should publish

The memo is informational, from April 2012. It is not a standards-track specification. Declare one canonical relation per resource, as an HTML link or as an HTTP Link header. The target should be the same content or a superset of it, and it may be the page itself. This page’s canonical link is `https://agenthandelstandard.se/related-standards/aeo/`. Do not chain the target at a permanent redirect or at an error page. The rest of how this site uses canonical links is on the SEO page.

### What it is not

It is not a redirect. It is not Open Graph, though `og:url` should name the same preferred URL. It is not a license, not a crawler rule, and not an ISO standard. One page of notes here is enough. Do not treat this section as the SEO guide.

### How many canonical links should one page declare?

One. RFC 6596 treats more than one preferred IRI as confusing.

### Where is the rest of this site’s canonical practice?

On the SEO page at /related-standards/seo/.

## Mini FAQ

The Mini FAQ answers the questions a merchant or an agent is most likely to quote from this page. The HTML page repeats only this list as FAQPage JSON-LD.

### What is AEO?

Answer engine optimization is the work of publishing a page so an agent can quote it without guessing. The page gives a direct answer, a stable URL, and the same words in any machine-readable copy.

### How does AEO differ from SEO?

SEO helps a person find a page in a search index. AEO helps an agent lift a short answer from a page it is allowed to read. One page can do both. Longer notes on finding and previewing pages are on the SEO page.

### Is llms.txt required by law?

No. The llms.txt file is a community proposal, not a statute and not an RFC. This draft does not make the file mandatory.

### Does this draft invent response schemas?

No. This page does not define an answer-engine response schema. It points at vocabulary and syntax that already exist, such as Schema.org and JSON-LD. Catalog and handoff shapes stay in the API skeleton.

### Where is /llms.txt?

The proposal uses the filename llms.txt at the origin root, or at a deeper path that covers only the pages under that path. On this documentation host the root URL is https://agenthandelstandard.se/llms.txt. Publishing the file is optional.

### Where is /aeo/?

The documents menu points the answer-engines note at https://agenthandelstandard.se/aeo/. This standards page is https://agenthandelstandard.se/related-standards/aeo/.

### May answer engines crawl this documentation site?

Yes. The published robots.txt has one group, User-agent: *, with Allow: /. That group does not ask answer-engine crawlers to stay away. The file is a request, not a lock.

### Is Agentic Trade Standard an adopted ISO standard?

No. This is a December 2026 draft. It is not an adopted ISO standard.

### Does the merchant remain the merchant of record?

Yes. The merchant stays the merchant of record. An agent that reads the site does not become the seller.

### Do the reference plugins charge a card?

No. The reference plugins do not charge a card, and they do not create an order. Payment stays a handoff.

### Are the three well-known names one path?

No. This draft lists /.well-known/sacp.json, /.well-known/agent-commerce, and GET /.well-known/sacp. It does not unify them. An agent must not treat the other two as aliases of the one it found.

### Does FAQPage markup promise a citation?

No. FAQPage describes questions that are already visible on the page. It does not promise a citation, a rich result, or a ranking.

### Are the named crawler tokens part of RFC 9309?

No. RFC 9309 defines how a crawler matches a product token. GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Google-Extended, and Applebot-Extended are tokens published by their operators. The RFC does not list them.

### What must an agent not assume?

An agent must not assume this draft is an ISO standard, must not assume the agent has become the merchant of record, and must not assume a plugin will charge a card.

December 2026 draft. Not an adopted ISO standard. Privacy: https://linespotting.com/privacy-policy/
