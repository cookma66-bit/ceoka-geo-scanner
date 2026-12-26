# Architecture

The project is a set of npm workspaces written in TypeScript. Dependencies point in one direction only.

```text
cli ──► web ──► scanner ──► crawler ──► core
  └───► mcp ──►    │   └──► rules ────► core
                   └──────► report ───► core
```

`rules` additionally uses the HTML and robots.txt parsers of `crawler`.

| Package | Task | Third-party packages |
| --- | --- | --- |
| `@ceoka/geo-core` | Types, engine, scoring, report schema | none |
| `@ceoka/geo-crawler` | Protected HTTP client, robots.txt, crawl, HTML parsing | `parse5`, `ipaddr.js` |
| `@ceoka/geo-rules` | The 42 rules and the document model | none |
| `@ceoka/geo-report` | JSON, HTML, Markdown and terminal output | none |
| `@ceoka/geo-scanner` | Public programming interface, scan store | none |
| `@ceoka/geo-web` | Local web interface | none |
| `@ceoka/geo-mcp` | MCP server | `@modelcontextprotocol/sdk`, `zod` |
| `@ceoka/geo-cli` | Command line | none |

## Data flow

1. The crawler turns an address into a `SiteSnapshot`: plain JSON with responses, `robots.txt`, sitemaps and raw HTML.
2. The engine runs a `RuleSet` against the snapshot. This step is pure: no network, no clock, no randomness.
3. The result is a `Report`: plain JSON with all texts in every language.
4. The report package renders it.

A snapshot can come from anywhere. The engine works without the crawler, the command line, the web interface or MCP.

## Decisions

**Snapshot between crawler and engine.** It makes results reproducible and lets other products supply pages they have already fetched.

**Rules return a status, not points.** The engine alone turns statuses into points. Rules stay simple and the formula exists once.

**Unknown is a result of its own.** A rule that throws, a page that cannot be read and an unsupported language all become `unknown` and lower the coverage.

**parse5 without a DOM library.** Hostile pages nest hundreds of thousands of elements to exhaust recursive or quadratic code. The scanner limits nesting to 1,000 levels and walks trees iteratively.

**Fixed batches while crawling.** Pages are fetched in parallel, but added in the order they were found. Response times cannot change the result.

**No framework in the web interface.** It builds text nodes only, so website content cannot become markup, and works under a content security policy without exceptions.

## Extending

Add your own rules without changing the project:

```js
import { extendRuleSet, scanUrl } from 'ceoka-geo-scanner';

const text = (en, de) => ({ en, de });
const ruleSet = extendRuleSet('my-rules', '1.0.0', [
  {
    id: 'ACME-001',
    version: 1,
    category: 'trust',
    weight: 2,
    scope: 'page',
    critical: false,
    experimental: false,
    title: text('Mentions ACME', 'Nennt ACME'),
    description: text('The page names the company.', 'Die Seite nennt das Unternehmen.'),
    logic: text('pass: the name occurs. fail: otherwise.', 'pass: Der Name kommt vor. fail: sonst.'),
    recommendation: text('Name the company.', 'Nenne das Unternehmen.'),
    evaluate: ({ page }) =>
      page.html === null
        ? { status: 'unknown', evidence: [] }
        : { status: page.html.includes('ACME') ? 'pass' : 'fail', evidence: [] },
  },
]);
const report = await scanUrl('https://example.com', { ruleSet });
```

Additional rules share the points of their category. Scores of different rule sets are not comparable, so give your rule set its own name.
