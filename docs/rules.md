# Audit rules

Generated from rule set 1.1.0. Do not edit by hand, run `npm run docs:generate`.

## AI accessibility (25 points)

### GEO-ACC-001: HTTP status

Pages must answer with a success status to be read at all.

- Weight: 5 (critical)
- Scope: every page
- Evaluation: pass: 2xx. fail: any other final status. unknown: no response, 401/403/407/429 (the server refuses this scanner, other crawlers may be treated differently) or robots.txt forbids the scan.
- Recommendation: Make sure the page answers with status 200. Fix server errors and update links that lead to missing pages.

### GEO-ACC-002: Redirects

Short, secure redirect chains save crawl budget and avoid dead ends.

- Weight: 2
- Scope: every page
- Evaluation: pass: at most 1 redirect. warning: 2–3 redirects. fail: more than 3, a loop, an invalid target or a step from https to http. unknown: no response.
- Recommendation: Link and redirect directly to the final https address.

### GEO-ACC-003: robots.txt is usable

An unreadable robots.txt can lock out every crawler.

- Weight: 2
- Scope: whole website
- Evaluation: pass: readable, or missing with a 4xx status (RFC 9309: no restrictions). warning: HTML instead of rules, or invalid lines. fail: 5xx status. unknown: no response.
- Recommendation: Serve robots.txt as plain text with status 200 and only valid "name: value" lines.

### GEO-ACC-004: AI search crawlers

Search crawlers build the indexes that answer engines cite from.

- Weight: 6 (critical)
- Scope: whole website
- Evaluation: Evaluates robots.txt for every known search crawler and every checked page. pass: none blocked. warning: some blocked. fail: all blocked on all pages, or robots.txt answers 5xx. unknown: robots.txt not retrievable.
- Recommendation: Allow the search crawlers you want to be found by in robots.txt. This is independent of training crawlers.

### GEO-ACC-005: User-initiated fetches

Assistants fetch a page live when a person asks about it.

- Weight: 2
- Scope: whole website
- Evaluation: Same logic as GEO-ACC-004 for user-initiated fetchers. Some operators state that robots.txt may not apply to them; this is shown as a note.
- Recommendation: Allow user-initiated fetchers so assistants can open your pages when people ask for them.

### GEO-ACC-006: Training crawlers (information)

Allowing or blocking training crawlers is a legitimate decision of the site owner.

- Weight: 0
- Scope: whole website
- Evaluation: Never affects the score. pass: the policy could be determined, whether it allows or blocks. unknown: robots.txt not retrievable.
- Recommendation: Decide deliberately whether your content may be used for training and state it in robots.txt.

### GEO-ACC-007: Meta robots and X-Robots-Tag

Indexing directives can exclude a readable page from search and answers.

- Weight: 4 (critical)
- Scope: every page
- Evaluation: fail: noindex or none for all crawlers. warning: nosnippet, max-snippet:0 or noarchive for all, or noindex/none/nosnippet for a single known search or AI crawler. pass: otherwise.
- Recommendation: Remove noindex and snippet restrictions from pages that should appear in AI answers.

### GEO-ACC-008: Relevant content as text

Machines read text. Information that exists only in images or embedded frames gets lost.

- Weight: 2
- Scope: every page
- Evaluation: fail: fewer than 50 visible words. warning: fewer than 150 words, or more than 30 % of the images have no alt attribute (alt="" counts as deliberately decorative). pass: otherwise.
- Recommendation: Provide key information as HTML text and describe informative images in the alt attribute.

### GEO-ACC-009: Independence from JavaScript

Many AI crawlers do not execute JavaScript and see only the delivered HTML.

- Weight: 2 (critical)
- Scope: every page
- Evaluation: Heuristic on the raw HTML, no script is executed. fail: fewer than 50 visible words together with an empty application container, a "please enable JavaScript" notice or at least 3 external scripts. warning: fewer than 150 words together with one of these signals. pass: otherwise.
- Recommendation: Deliver the main content in the initial HTML, for example with server-side rendering or static generation.

## Content structure (20 points)

### GEO-STR-001: Heading hierarchy

Headings tell machines what a page and its parts are about.

- Weight: 4
- Scope: every page
- Evaluation: pass: exactly one h1 and no skipped level going down. warning: several h1 or skipped levels. fail: no h1.
- Recommendation: Use one h1 for the page topic and nest h2, h3 and so on without gaps.

### GEO-STR-002: Semantic HTML

Landmark elements separate content from navigation and decoration.

- Weight: 4
- Scope: every page
- Evaluation: Counts main, header, nav, footer, article, section, aside and the matching ARIA roles. pass: main plus at least 2 others. warning: at least 1. fail: none.
- Recommendation: Mark up the page with main, header, nav, footer, article and section instead of generic div elements.

### GEO-STR-003: Identifiable main content

Extractors need to find the actual content without guessing.

- Weight: 4
- Scope: every page
- Evaluation: pass: main, role="main" or a single article contains at least 100 words. warning: at least 100 words of content without such an element, or 50–99 words. fail: fewer than 50 words of content.
- Recommendation: Wrap the unique content of the page in exactly one main element.

### GEO-STR-004: Lists and tables

Real lists and tables can be extracted without losing their structure.

- Weight: 2
- Scope: every page
- Evaluation: Content below 300 words: not applicable. pass: at least one list or table with header cells in the main content. warning: none, only tables without th, or paragraphs that imitate lists with characters.
- Recommendation: Use ul, ol and table with th for steps, features and comparisons.

### GEO-STR-005: Direct answers

A short paragraph right below a heading can be quoted as an answer.

- Weight: 3
- Scope: every page
- Evaluation: Share of sections whose first block after the heading is a paragraph of 10–80 words. pass: at least 60 %. warning: at least 30 %. fail: less. not applicable: no sections.
- Recommendation: Answer the question behind each heading in the first two or three sentences, then add details.

### GEO-STR-006: Manageable sections

Retrieval systems split pages into passages. Sections of moderate length stay intact.

- Weight: 3
- Scope: every page
- Evaluation: Content below 300 words: not applicable. pass: every section has at most 300 words. warning: at most 25 % of the sections are longer. fail: more, or no sections at all.
- Recommendation: Split long passages with descriptive subheadings, about one idea per section.

## Structured data (15 points)

### GEO-SD-001: JSON-LD present

Structured data states facts about a page explicitly.

- Weight: 3
- Scope: every page
- Evaluation: pass: at least one JSON-LD block. warning: only Microdata or RDFa. fail: no structured data.
- Recommendation: Describe the page in JSON-LD with the matching schema.org type.

### GEO-SD-002: Valid JSON-LD syntax

A single syntax error makes the whole block unreadable.

- Weight: 4
- Scope: every page
- Evaluation: pass: every block is valid JSON (object or array of objects). fail: at least one block is not. not applicable: no JSON-LD.
- Recommendation: Fix the syntax error. Typical causes are trailing commas, unescaped quotes and HTML inside the block.

### GEO-SD-003: schema.org context and types

Without context and type, JSON-LD has no defined meaning.

- Weight: 3
- Scope: every page
- Evaluation: pass: all valid blocks declare schema.org and every top-level object has a type. warning: some do. fail: none does. not applicable: no valid JSON-LD.
- Recommendation: Add "@context": "https://schema.org" and an "@type" to every object.

### GEO-SD-004: Key properties

Organizations, people, articles and products need their identifying properties.

- Weight: 3
- Scope: every page
- Evaluation: Essential: name (articles: headline). Expected: author and datePublished for articles; description or image and offers, review or aggregateRating for products; url for top-level organizations. pass: complete. warning: expected properties missing. fail: an essential property is missing. not applicable: none of these types.
- Recommendation: Complete the missing properties with the same facts that are visible on the page.

### GEO-SD-005: Match with visible content

Structured data must not claim anything visitors cannot see.

- Weight: 2
- Scope: every page
- Evaluation: Compares headline, author, product name, price and organization name with visible text and title, ignoring case, accents and punctuation. pass: all found. warning: some missing. fail: none found. not applicable: nothing to compare.
- Recommendation: Bring structured data and visible text in line. Correct outdated prices, names and headlines.

## Entities (15 points)

### GEO-ENT-001: Organization identity

Machines need to know who is behind a website.

- Weight: 4
- Scope: whole website
- Evaluation: pass: an Organization node (or subtype) with name and url or @id on any checked page. warning: only a name from an incomplete node, og:site_name or a copyright line. fail: no indication.
- Recommendation: Describe your organization in JSON-LD with name, url, logo and sameAs profiles, ideally on the home page.

### GEO-ENT-002: Named authors

Articles need an identifiable author.

- Weight: 2
- Scope: every page
- Evaluation: Articles only (Article type, og:type=article with article:published_time, or a single article element with h1 and time). pass: author name in JSON-LD, meta author, rel="author" or itemprop="author". fail: none.
- Recommendation: Name the author visibly and in the author property of the article.

### GEO-ENT-003: Consistent brand name

One spelling across all sources makes a brand recognizable as one entity.

- Weight: 3
- Scope: whole website
- Evaluation: Collects names from og:site_name, application-name and WebSite nodes of all pages. pass: one name (one may contain the other) that also appears in visible text or title. warning: different names or never visible. fail: no source.
- Recommendation: Use the same brand name in og:site_name, the WebSite node, the title and the visible text.

### GEO-ENT-004: Products and services

Offers should be described as entities, not only as running text.

- Weight: 2
- Scope: whole website
- Evaluation: pass: a named Product, SoftwareApplication, Service or Offer node. warning: at least 2 visible prices without such a node. not applicable: neither.
- Recommendation: Describe products as Product and services as Service in JSON-LD, including name and offer.

### GEO-ENT-005: Locations

Local providers need a machine-readable address.

- Weight: 2
- Scope: whole website
- Evaluation: pass: a PostalAddress with street or city. warning: an address element or a recognizable street address in text only. not applicable: no address recognized. Text recognition covers common German and English formats.
- Recommendation: Add the address as PostalAddress to your Organization or LocalBusiness node.

### GEO-ENT-006: Consistent entity references

Stable identifiers connect statements about the same entity.

- Weight: 2
- Scope: whole website
- Evaluation: Compares nodes with the same @id across all pages and checks sameAs. pass: no contradictions. warning: a sameAs value is not an absolute web address. fail: the same @id carries different names. not applicable: neither @id nor sameAs used.
- Recommendation: Give every entity one @id with one name and link official profiles with full addresses in sameAs.

## Trust signals (10 points)

### GEO-TRU-001: Author information

A name gains weight when expertise can be verified.

- Weight: 2
- Scope: every page
- Evaluation: Articles only. pass: author with url, sameAs, description, jobTitle or a rel="author" link. warning: name only. fail: no author.
- Recommendation: Link the author to a profile page that shows role and expertise.

### GEO-TRU-002: External sources

Links to independent sources make statements verifiable.

- Weight: 2
- Scope: every page
- Evaluation: Content below 300 words: not applicable. pass: at least 1 link to another website in the main content, social networks excluded. warning: none on a normal page. fail: none in an article.
- Recommendation: Link the primary sources of important claims directly in the text.

### GEO-TRU-003: Publication and update date

Dates show how current a statement is.

- Weight: 2
- Scope: every page
- Evaluation: Articles only. Reads JSON-LD, article: meta tags and time[datetime] in ISO 8601 format. pass: published and modified. warning: only one. fail: none.
- Recommendation: Provide datePublished and dateModified and show both on the page.

### GEO-TRU-004: Contact information

Reachable operators appear more trustworthy.

- Weight: 2
- Scope: whole website
- Evaluation: Looks on all checked pages for mailto: and tel: links, contact pages and email, telephone or contactPoint in JSON-LD. pass: at least one. fail: none.
- Recommendation: Offer a clearly labelled contact page and at least one direct contact option.

### GEO-TRU-005: Transparency

Imprint, privacy policy and self-description show who is responsible.

- Weight: 2
- Scope: whole website
- Evaluation: Looks for links to imprint, privacy policy, about page and terms (English, German, French, Spanish, Italian). pass: at least 2. warning: 1. fail: none. This is not a legal assessment.
- Recommendation: Link imprint, privacy policy and an about page on every page, for example in the footer.

## Citability (10 points)

### GEO-CIT-001: Definitions

Clear definitions are among the most quotable statements.

- Weight: 2
- Scope: every page
- Evaluation: Content below 150 words: not applicable. pass: dl, dfn or a defining sentence such as "X is a …" at the start of a paragraph. warning: none. unknown: language other than English or German and no dl or dfn.
- Recommendation: Define central terms in one sentence: "X is a … that …".

### GEO-CIT-002: Facts and figures

Specific figures are cited more easily than general claims.

- Weight: 2
- Scope: every page
- Evaluation: Content below 150 words: not applicable. Counts distinct figures with at least two characters (amounts, percentages, years). pass: at least 3. warning: 1–2. fail: none. Correctness is not checked.
- Recommendation: Support claims with specific, verifiable figures including unit and reference date.

### GEO-CIT-003: Readable passages

Short sentences and paragraphs can be extracted without distortion.

- Weight: 2
- Scope: every page
- Evaluation: pass: on average at most 20 words per sentence and no paragraph above 120 words. fail: average above 28 words. warning: otherwise. not applicable: no paragraphs. unknown: scripts without word spacing.
- Recommendation: Shorten sentences to about 20 words and give each paragraph one statement.

### GEO-CIT-004: Attribution in the text

Statements with a source at the point of use are easier to trust and cite.

- Weight: 2
- Scope: every page
- Evaluation: Content below 150 words: not applicable. pass: cite, blockquote[cite], footnotes, external links inside sentences, or phrases such as "according to". fail: none although the text contains at least 3 figures. warning: none otherwise.
- Recommendation: Name the source directly next to the figure or quotation.

### GEO-CIT-005: Self-contained answers

A quoted passage must make sense without the text before it.

- Weight: 2
- Scope: every page
- Evaluation: Share of sections whose first paragraph starts with a back-reference such as "This" or "Therefore". pass: at most 20 %. warning: at most 50 %. fail: more. not applicable: no sections that start with a paragraph. unknown: language other than English or German.
- Recommendation: Name the subject at the start of a section instead of referring back with a pronoun.

## Technical basics (5 points)

### GEO-TEC-001: Canonical address

The canonical names the one address a page should be known by.

- Weight: 1
- Scope: every page
- Evaluation: Reads link rel="canonical" and the HTTP Link header. pass: exactly one absolute address on the same website. warning: none, relative, or pointing to another host. fail: several different ones or an invalid address.
- Recommendation: Set exactly one absolute canonical address per page.

### GEO-TEC-002: XML sitemap

A sitemap helps crawlers find all relevant pages.

- Weight: 1
- Scope: whole website
- Evaluation: Checks up to 3 sitemaps from robots.txt, otherwise /sitemap.xml. pass: a valid sitemap or compressed sitemap answers. warning: missing, or the answer is not a sitemap. unknown: not retrievable.
- Recommendation: Provide an XML sitemap and name it in robots.txt.

### GEO-TEC-003: Page title

The title is the most important short description of a page.

- Weight: 1
- Scope: every page
- Evaluation: pass: 10–70 characters. warning: shorter or longer. fail: missing.
- Recommendation: Write a unique title of 10–70 characters that names topic and brand.

### GEO-TEC-004: Meta description

The description summarizes the page in one or two sentences.

- Weight: 1
- Scope: every page
- Evaluation: pass: 50–200 characters. warning: shorter or longer. fail: missing.
- Recommendation: Summarize the page in 50–200 characters.

### GEO-TEC-005: Language declaration

The declared language controls processing and assignment to a market.

- Weight: 1
- Scope: every page
- Evaluation: pass: valid lang attribute on html. warning: declared as English or German, but the text is clearly the other. fail: missing or invalid.
- Recommendation: Set the lang attribute on the html element, for example lang="en" or lang="de".

### GEO-TEC-006: llms.txt (experimental)

A proposed convention without confirmed use by the major AI providers.

- Weight: 0 (experimental)
- Scope: whole website
- Evaluation: Never affects the score. pass: present and not an HTML page. warning: the address returns HTML. not applicable: missing. unknown: not retrievable.
- Recommendation: If you use llms.txt, serve it as plain Markdown text. There is no need to add one.

## Known AI crawlers

| Token | Operator | Purpose | Documentation |
| --- | --- | --- | --- |
| `OAI-SearchBot` | OpenAI | search | <https://developers.openai.com/api/docs/bots> |
| `Claude-SearchBot` | Anthropic | search | <https://support.claude.com/en/articles/8896518> |
| `PerplexityBot` | Perplexity | search | <https://docs.perplexity.ai/guides/bots> |
| `Googlebot` | Google | search | <https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers> |
| `Bingbot` | Microsoft | search | <https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0> |
| `Applebot` | Apple | search | <https://support.apple.com/en-us/119829> |
| `DuckAssistBot` | DuckDuckGo | search | <https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot> |
| `ChatGPT-User` | OpenAI | user-initiated | <https://developers.openai.com/api/docs/bots> |
| `Claude-User` | Anthropic | user-initiated | <https://support.claude.com/en/articles/8896518> |
| `Perplexity-User` | Perplexity | user-initiated | <https://docs.perplexity.ai/guides/bots> |
| `MistralAI-User` | Mistral AI | user-initiated | <https://docs.mistral.ai/robots> |
| `Meta-ExternalFetcher` | Meta | user-initiated | <https://developers.facebook.com/docs/sharing/webmasters/web-crawlers> |
| `GPTBot` | OpenAI | training | <https://developers.openai.com/api/docs/bots> |
| `ClaudeBot` | Anthropic | training | <https://support.claude.com/en/articles/8896518> |
| `Google-Extended` | Google | training | <https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers> |
| `Applebot-Extended` | Apple | training | <https://support.apple.com/en-us/119829> |
| `Meta-ExternalAgent` | Meta | training | <https://developers.facebook.com/docs/sharing/webmasters/web-crawlers> |
| `CCBot` | Common Crawl | training | <https://commoncrawl.org/ccbot> |
| `Amazonbot` | Amazon | training | <https://developer.amazon.com/amazonbot> |
