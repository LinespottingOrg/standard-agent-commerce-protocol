# SEO standards — Agentic Trade Standard

Canonical: https://agenthandelstandard.se/related-standards/seo/

> Note from 1.3.0-draft: this page analyses the 1.0.0 OpenAPI skeleton (no response schemas, bodies as open objects). The OpenAPI document of 1.3.0-draft supersedes it: see [OpenAPI](https://agenthandelstandard.se/spec/) and the [REST profile](https://agenthandelstandard.se/api/). Statements below about the skeleton describe 1.0.0.

Description: SEO for the Agentic Trade Standard draft: sitemaps, robots.txt, canonical URLs, preview tags, and structured data. A December 2026 draft, not a ranking claim.

Kicker: Related Standards

Related Standards · [AEO](/related-standards/aeo/) · SEO · [Protocols](/related-standards/protocols/)

SEO standards, on this page, means the public crawl and preview practices this December 2026 draft site actually uses. It is not an adopted ISO standard, and it does not promise a ranking.

Read this if you publish the draft docs site, or if you run a store that may later speak the draft. Do not stuff keywords into titles or body text. A first sentence that answers its heading is the practice this page follows. SEO is not AEO. Answer engines are the other subpage in this set.

## XML sitemaps

### What it is

An XML sitemap is a UTF-8 list of the URLs you want crawlers to know about. The protocol at sitemaps.org wraps them in a `urlset` element in the namespace `http://www.sitemaps.org/schemas/sitemap/0.9`. Each `url` needs a `loc`. That address must use a scheme such as https and must be shorter than 2,048 characters. `lastmod`, `changefreq`, and `priority` are optional, and support for them varies by engine.

`changefreq` is a hint, not a command. The protocol says crawlers may visit a page less often than an hourly hint, and more often than a yearly hint. `priority` runs from 0.0 to 1.0. The stated default is 0.5. That number is not a price, and it does not compare your pages with other sites. The protocol says the value is not likely to influence where a URL sits in results against other sites, and that giving every URL a high priority is not likely to help. One sitemap file holds at most 50,000 URLs and at most 50MB (52,428,800 bytes). URLs in the file must use the same host and the same scheme as the sitemap itself. A larger set uses a sitemap index. You can also point at the file with a `Sitemap:` line in robots.txt.

### What to publish

Publish one sitemap at the root of the host you want crawled, list only real https URLs on that host, and name the file from robots.txt. Omit `priority` unless you truly mean a relative hint inside your own site. Do not invent URLs, and do not treat the file as a rank control.

### What this draft does

This site publishes `/sitemap.xml`. The file is a 0.9 urlset. It lists six `loc` values and no optional tags: the home page, architecture, NWIP, the API skeleton, discovery, and terms, all on `https://agenthandelstandard.se/`. `/robots.txt` points at that sitemap. The file is far under the 50,000-URL and 50MB limits. Adding a document, including this page, does not by itself rewrite the sitemap.

### Mini FAQ

#### Does leaving out priority hurt this site?

No. Omitted priority falls to the protocol default of 0.5, and that default still does not rank this host against other hosts. This draft leaves the tag out on purpose.

#### Should a store sitemap include every checkout step?

List stable public URLs a crawler should be able to fetch. Do not list URLs you do not want requested, and do not use the sitemap as a lock. The draft API skeleton is not a sitemap.

## robots.txt

### What it is

robots.txt is the Robots Exclusion Protocol, RFC 9309, published in September 2022 as an Internet standards-track document. A crawler looks for `/robots.txt` at the top of the host, as UTF-8 text/plain. Groups start with one or more `User-agent` lines and then `Allow` or `Disallow` rules. The product token is matched without case sensitivity. If no group matches the crawler, the crawler must follow the `*` group when that group exists. The longest matching path wins. If an allow and a disallow are equal, the allow should be used. A `Sitemap` line is an extra record. The RFC says parsing it must not end a group. These rules are not access authorization. A path you name is public to anyone who can read the file.

The RFC also sets operational bounds. A crawler should follow at least five redirects to find the file. A client error in the 400–499 range means the crawler may treat the file as unavailable and then access resources. A server error in the 500–599 range means the crawler must assume a complete disallow while the file is unreachable. Crawlers should not use a cached copy for more than 24 hours unless the file is unreachable. The RFC gives 30 days as an example of a long outage after which a crawler may treat the file as unavailable. A parser limit must be at least 500 kibibytes. None of that is a secrecy control.

### What to publish

Publish a small file that says what you mean. Allow the crawlers you want, including answer-engine crawlers if you want them to read the docs. Do not list secret paths in a disallow rule and then call that security. Do not rely on an error status as a lock.

### What this draft does

This docs site allows general crawlers and named answer-engine crawlers. The file is `/robots.txt`. The `*` group is `Allow: /`. The same allow is repeated for these product tokens: GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, anthropic-ai, Google-Extended, and Applebot-Extended. A named crawler that is not in that list still falls through to `*`, which also allows `/`. The file ends with the sitemap line. It does not disallow a path.

### Mini FAQ

#### Why name crawlers if the star group already allows everything?

The named groups make the permission explicit for those product tokens. Under RFC 9309 a matching group is the group that crawler follows. Here each of those groups allows the whole site, which is the same outcome as the star group.

#### Can a merchant block a crawler with this draft?

The draft does not require a store to copy this allow list. A store that wants a different policy writes its own robots.txt. Blocking a token is still not authorization, and this page does not claim a rank either way.

## Canonical links

### What it is

RFC 6596, an informational document from April 2012, defines the `canonical` link relation. It names the preferred IRI when more than one IRI returns the same content, or when the target is a superset of the page. The target may be the page itself, and it may use another host or another scheme. Authors should declare one canonical, not a chain, and should not point at an error page. Search engines may index the target and fold signals onto it. The RFC does not promise a rank.

### What to publish

On each real HTML document, publish one `link rel="canonical"` to the preferred https URL of that same document. Use a host you actually serve. Do not point a draft page at a name that does not resolve.

### What this draft does

The canonical host is `https://agenthandelstandard.se/` until agenthandelstandard.se resolves. This page does not claim that the .se name is live. Document pages on this host publish a self-referential canonical. This page canonical is `https://agenthandelstandard.se/related-standards/seo/`. The Open Graph `og:url` uses the same address.

### Mini FAQ

#### Should I switch the canonical to the .se name now?

No. Keep `https://agenthandelstandard.se/` until that other name resolves. A canonical must identify content people can fetch.

#### Does a canonical merge two different articles?

No. RFC 6596 says the target must be the same content or a superset. Do not point a shipping page at a catalog page to chase one URL.

## hreflang

### What it is

hreflang tells Google about real language or region editions of a page. Google documents three equivalent methods: a link element, an HTTP `Link` header, or xhtml links in a sitemap. Each edition must list itself and the others, and the links need to be reciprocal or Google may ignore them. The language code is ISO 639-1. An optional region is ISO 3166-1 alpha-2. A country code alone is not valid. `x-default` is a fallback when you already have alternates. Google says it does not use hreflang, and does not use the HTML `lang` attribute, to detect the language of a page.

### What to publish

Publish hreflang only when a second URL carries a real translation or a real regional edition. Do not invent a Swedish copy of a page so that a tag has somewhere to point. A single translated sentence is not an edition.

### What this draft does

The English home page states the standard in English. The answer-engines document has one Swedish sentence, marked `lang="sv"`. That line is not a translated edition of the site.

### Mini FAQ

#### Should the html element be lang sv because the subject is Swedish commerce?

No. The pages are written in English, so the document language stays `en`. The Swedish sentence keeps its own `lang`.

#### Will Google treat the English page as Swedish because of that one line?

Google says it detects language with its own algorithms, not with hreflang and not with the lang attribute. This draft does not claim a language classification beyond the markup it actually ships.

## Open Graph and large-image cards

### What it is

The Open Graph protocol at ogp.me turns a page into an object in a social graph. Every object needs `og:title`, `og:type`, `og:image`, and `og:url`. `og:description` and `og:site_name` are optional and generally recommended. If you omit `og:locale`, the protocol default is `en_US`. `og:image:width` and `og:image:height` are optional structured properties, not a required size. A Twitter large-image card is a preview tag. This site sets `twitter:card` to `summary_large_image` together with a title, a description, and an image. These tags describe how a shared link can look. This draft cannot prove that they change rank.

### What to publish

Publish the four required Open Graph properties with absolute https URLs, plus a short description that matches the page. Use one card type. Do not put a price, an email address, or a phone number in the title or the description. Do not point `og:url` at a different URL than the canonical.

### What this draft does

Document pages send `og:title`, `og:type`, `og:image`, `og:url`, `og:description`, and `og:site_name`. The image is `https://agenthandelstandard.se/og.png`. The home page uses type `website` and also declares image width 1200 and height 630. Those two numbers are a declaration on the home page, not a size this page remeasured, and not an Open Graph minimum. Document pages such as architecture, and this page, use type `article` and do not repeat the width and height tags. This draft does not set `og:locale` or `og:locale:alternate`, because there is no second locale edition. It does not set `twitter:site`, because it does not attach a social account. The card remains a preview, not a rank claim.

### Mini FAQ

#### Is og:type article a claim that a journal published this draft?

No. In Open Graph, `article` is a global object type for an article-like page. It is not an ISO publication and not a ranking label.

#### Should a store copy these preview tags onto a product URL?

Use the store's own title, description, image, and canonical URL. Do not copy this draft's description onto a product, and do not put a price into the preview text of this standard site.

## Schema.org types

### What it is

Schema.org is a public vocabulary, not an ISO standard and not a rank guarantee. `WebPage` is a web page. Schema.org says every page is implicitly a WebPage, and that an explicit type is wise when you state properties. `TechArticle` is a technical article, such as a how-to or a specification, and it sits under Article. `Organization` is an organization such as a corporation. `Product` is any offered product or service. `Offer` is an offer to transfer rights in an item or to provide a service. `FAQPage` is a WebPage of frequently asked questions. This page uses that last type for the questions at the bottom, and only for those questions.

### What to publish

Mark a technical document as `TechArticle` when that is what it is, and name the publisher you actually are. On a store, use `Product` and `Offer` only for a real item and a real offer the store controls. Do not invent a product object, a price, or a review to decorate a protocol page. Do not copy another site's markup.

### What this draft does

The home page is a `TechArticle` named Agentic Trade Standard, in language `en`, dated 2026-12-02, with author and publisher `Organization` LineSpotting AB. It does not state a telephone number or an email address. This page is a `FAQPage`. The OpenAPI skeleton describes catalog search, a product path, shipping quotes, and checkout handoff. Its success responses are descriptions only. It does not define a response schema, so this draft does not invent product JSON. The reference plugins do not create an order and they do not charge a card. See Plugins.

### Mini FAQ

#### Is FAQPage a promise that a search engine will show the questions?

No. FAQPage says the page is a list of questions and answers. It does not promise a rich result and it does not promise a rank.

#### May I add Offer JSON on my store without adding it to this protocol?

Yes, on the store, if the offer is real and the store is the merchant of record. That JSON is the store's, not a response body this draft defines. Keep prices off the public text of this standard site.

## Core Web Vitals

### What it is

Core Web Vitals are Google field metrics for real-world loading, responsiveness, and visual stability. They are not an ISO standard. Google's search documentation names three of them and states a good-experience target for each. Largest Contentful Paint (LCP) should occur within the first 2.5 seconds of the page starting to load. Interaction to Next Paint (INP) should be less than 200 milliseconds. Cumulative Layout Shift (CLS) should be less than 0.1. Google says it recommends good values for success with Search, and that this aligns with what its core ranking systems seek to reward. That is Google's statement. It is not a rank this draft can assign, and it is not a scoreboard.

### What to publish

Measure field data for the host you operate if you want to know these numbers. Publish a score only after you have measured it. Do not paste a laboratory screenshot and call it a field result. Do not invent a target the page did not state.

### What this draft does

This docs site does not publish a score it has not measured. There is no LCP, INP, or CLS figure on this page, because none was measured for this draft. Shipping readable HTML is not a substitute for that measurement.

### Mini FAQ

#### Is a good LCP required before a store may use the draft?

No. The draft does not gate the protocol on a Web Vitals number. A fast page is still a good thing for a person using it.

#### Will you add a score later without measuring?

No. A later page may quote a measurement only after that measurement exists. Until then the honest statement is that this site has not published a score.

## IndexNow

### What it is

IndexNow, at indexnow.org, is a ping so a participating engine can learn that a URL was added, updated, or deleted. The project describes it as instant notice and says that, without it, discovery can take days to weeks. That is the project's claim, not a measurement of this host. The documentation shows a GET to `https://<searchengine>/indexnow` with the changed URL and a key, or a POST of up to 10,000 URLs. The documentation says the key should have a minimum of 8 and a maximum of 128 hexadecimal characters, and that it may contain only letters, digits, and dashes. You prove control of the host by hosting the key in a UTF-8 text file. HTTP 200 means the engine received the submission, not that it indexed the URL. HTTP 202 means the URL was received and key validation is pending. HTTP 400, 403, 422, and 429 mean a bad format, a bad key, a host or key mismatch, or too many requests. Participating engines share submitted URLs with the other participants. The home page of the project names Microsoft Bing, Naver, Seznam.cz, Yandex, and Yep.

### What to publish

Use IndexNow only if you will keep a key file on the host and ping when a URL really changes. Do not ping URLs you do not control. A static file that never sends a request is not an IndexNow client. Do not treat a 200 response as a rank.

### What this draft does

IndexNow is an optional ping protocol. It is not wired on this static draft. The repository has no IndexNow key file and no ping. Crawlers that want the URL list still have `/sitemap.xml`.

### Mini FAQ

#### Should I add a key file just so the docs look complete?

No. A key file without a real submission process only advertises a secret-shaped string. This draft leaves it out.

#### Does the sitemap ping in the old sitemap protocol replace IndexNow?

No. The sitemap protocol has its own way to tell an engine where the file is. This site uses the robots.txt sitemap line. It does not send an IndexNow ping.

## Headings and titles

### What it is

A descriptive title and a clean heading outline are ordinary HTML practice, not a numbered standard and not a rank factor this draft can prove. One `h1` names the page. `h2` marks the topics. Lower headings stay inside that topic. The `title` element names the document for tabs and for previews. The first sentence under a heading should answer the heading. Repeating a keyword in every heading is stuffing, and this page tells you not to do that.

### What to publish

Write the title a person would use to recognize the page, then one h1, then headings that follow the argument. Do not hide keywords in the title. Do not skip from a page title to a pile of unrelated h2 lines.

### What this draft does

This document's title is "SEO standards — Agentic Trade Standard". The h1 is "SEO standards". Each practice on this page is an h2. The four parts under it are h3 lines. The two questions in each section are h4 lines. The page-level questions are h3 lines under one h2, and they are the only questions copied into the FAQPage script.

### Mini FAQ

#### Is there an ISO heading score I should hit?

No. This page does not cite a heading standard number, because the practice is HTML structure, not an ISO deliverable.

#### May I paste the same title on every store page?

No. Each page needs a title that describes that page. A repeated keyword is not a description.

## HTTPS and HSTS

### What it is

HTTPS and the Strict-Transport-Security header are transport protections, not a ranking method.

### What to publish

Serve the site on HTTPS, and send HSTS only for names that should stay on HTTPS.

### What this draft does

This host sends Strict-Transport-Security with max-age 31536000, includeSubDomains, and preload.

### Mini FAQ

#### Does that header raise the draft in search results?

No. It tells a browser to keep using HTTPS. This page does not treat it as a rank signal.

#### Does the preload token mean browsers already ship this host on a preload list?

No. The header includes the directive. This page does not claim a preload-list membership.

## Mobile viewport

### What it is

The viewport meta tag tells the browser to lay the page out for the device width instead of a shrunk desktop page.

### What to publish

Put one viewport meta tag in the head of each HTML document.

### What this draft does

This site, including this page, sets the viewport meta tag to width=device-width and initial-scale=1.

### Mini FAQ

#### Is the viewport tag an SEO standard with a number?

No. It is a layout tag this site already ships. It is not an ISO SEO clause.

#### Should a store omit it on desktop-only pages?

No. People open store pages on small screens. One viewport tag is enough. Do not add a second tag that fights the first.

## Favicon and web manifest

### What it is

A favicon and a web manifest name the icons a browser can use for the site.

### What to publish

Link a real icon set and a manifest from the head, using the site's own name.

### What this draft does

This site ships `/favicon.ico`, 32-pixel and 16-pixel PNG icons, an Apple touch icon, `/android-chrome-192x192.png`, and `/site.webmanifest`, which names Agentic Trade Standard and starts at the home page.

### Mini FAQ

#### Do these icons change ranking?

This draft does not claim that they do. They identify the site in browser chrome.

#### Should the manifest list a store?

No. This manifest is for the draft docs site. A store ships its own name and its own icons.

## Mini FAQ

### Is SEO the same thing as AEO?

SEO is not AEO. This page is about sitemaps, crawler rules, canonical URLs, previews, and page structure for ordinary web search. Answer engines are the other subpage, at /related-standards/aeo/.

### Does this page promise a search ranking?

No. This December 2026 draft does not claim a rank, a score, or a place in any result list.

### Is the Agentic Trade Standard draft an ISO standard?

No. It is a December 2026 draft. It is not an adopted ISO standard.

### Do the reference plugins create orders or charge cards?

No. The reference plugins do not create an order and they do not charge a card.

### Which privacy policy URL does this site use?

The only privacy policy URL is https://linespotting.com/privacy-policy/.

### Can public text on this standard site state a price?

The draft text does not state a price for an API call. Reference plugins in this repository are free software. This specification defines no verification mark and no certification.

### Should a merchant repeat keywords to rank?

No. Do not stuff keywords into titles, headings, or body text. Write a heading, then a first sentence that says what the heading means.

### Does an XML sitemap raise a store above other stores?

No. A sitemap lists URLs. It is not a ranking instruction. The optional priority tag compares URLs only on the same site, and the protocol says a high value on every URL is not likely to help. This draft does not set that tag.

### Does robots.txt hide a page from people?

No. RFC 9309 says these rules are not access authorization. This docs site allows general crawlers and the named answer-engine crawlers in /robots.txt.

### Which host is canonical for this draft?

The canonical host is https://agenthandelstandard.se/ until agenthandelstandard.se resolves. This page does not claim that the .se name is live.

### Does the English home page open in Swedish?

No. The English home page states that sentence in English. Swedish stays on the Svenska pages.

### Should a store publish Product and Offer JSON because the protocol mentions products?

No. Product and Offer exist in schema.org, but this draft does not define an OpenAPI response schema, so this page does not invent product JSON.

### Is IndexNow wired up on this static site?

No. IndexNow is an optional ping protocol. It is not wired here.

### Are Core Web Vitals a score this site publishes?

No. LCP, INP, and CLS are Google field metrics, not an ISO standard. This docs site does not publish a score it has not measured.

### Do Open Graph tags or a large-image card prove a ranking gain?

No. They are preview tags for how a shared link can look. This draft does not claim they change rank.

## Sources

Numbers on this page come from these public pages, opened while the page was written, or from files in this draft. Spec text is summarized, not copied.

- https://www.sitemaps.org/protocol.html
- https://www.rfc-editor.org/rfc/rfc9309
- https://www.rfc-editor.org/rfc/rfc6596
- https://developers.google.com/search/docs/specialty/international/localized-versions
- https://ogp.me/
- https://schema.org/WebPage
- https://schema.org/TechArticle
- https://schema.org/Organization
- https://schema.org/Product
- https://schema.org/Offer
- https://schema.org/FAQPage
- https://developers.google.com/search/docs/appearance/core-web-vitals
- https://www.indexnow.org/
- https://www.indexnow.org/documentation

Rendered from this file in LinespottingOrg/AgentHandelStandard. December 2026 draft. Not an adopted ISO standard.
