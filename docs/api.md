# Programming interface

`ceoka-geo-scanner` exports the complete interface. In a checkout of this repository, the same exports are available from `@ceoka/geo-scanner`. The current major version is `API_VERSION === 1`.

## Stability

- Exports listed here change incompatibly only with a new `API_VERSION`.
- The report has its own version in `schemaVersion`. Within 1.x, properties may be added but not removed or changed in meaning. Consumers must ignore unknown properties.
- Rule IDs are stable and never reused. New rules, weights or thresholds increase `ruleSetVersion`.
- Before 1.0.0 of the package, incompatible changes are possible in minor versions and are listed in the changelog.

## scanUrl(url, options?)

Crawls and rates a website. Returns `Promise<Report>`.

| Option | Default | Range |
| --- | --- | --- |
| `language` | `'en'` | `'en'`, `'de'` |
| `maxPages` | 5 | 1–100 |
| `concurrency` | 2 | 1–8 |
| `timeoutMs` | 10000 | 100–60000, per request |
| `totalTimeoutMs` | 120000 | 1000–900000 |
| `maxBytes` | 5242880 | 1024–20971520, per response |
| `maxRedirects` | 5 | 0–10 |
| `network.allowPrivateNetwork` | `false` | never pass on input from others |
| `signal` | none | `AbortSignal` |
| `onProgress` | none | `({ phase, completed, total, url }) => void` |
| `now` | system clock | `() => Date`, for reproducible reports |
| `ruleSet` | `DEFAULT_RULE_SET` | see [architecture](architecture.md#extending) |

Problems of the website, such as a timeout or a blocked address after a redirect, appear in the report. The promise rejects with a `FetchError` for an invalid address or a cancelled scan and with a `RangeError` for options outside their range.

## crawl(url, options?) and analyzeSnapshot(snapshot, options?)

The two halves of `scanUrl`. Store a snapshot to rate it again later, or build one from pages you already have:

```js
import { analyzeSnapshot } from 'ceoka-geo-scanner';

const missing = (url) => ({ url, state: 'missing', status: 404, contentType: null, body: null });
const url = 'https://example.com/';
const report = analyzeSnapshot({
  requestedUrl: url,
  startUrl: url,
  origin: 'https://example.com',
  fetchedAt: new Date().toISOString(),
  robots: missing(`${url}robots.txt`),
  sitemaps: [],
  llmsTxt: missing(`${url}llms.txt`),
  pages: [{ requestedUrl: url, finalUrl: url, status: 200, redirects: [], headers: {}, html: '<h1>Hello</h1>', bytes: 14 }],
  skipped: [],
  limits: { maxPages: 1 },
});
```

`analyzeSnapshot` is synchronous and has no side effects. Large pages can take seconds of CPU time, so servers should run it in a worker.

Use the state `unavailable` for files you did not request. `missing` states that the file does not exist.

## Reports

- `renderReport(report, format, language?)` with `'json'`, `'html'`, `'markdown'` or `'text'`
- `toJson`, `toHtml`, `toMarkdown`, `toText`
- `priorities(report, count?)`: open checks, most effective first

The JSON format is described by [report.schema.json](../packages/core/schema/report.schema.json), also available as `ceoka-geo-scanner/report.schema.json`.

Excerpts, titles and addresses in a report come from the scanned website. Escape them when you render JSON yourself, and never pass them to a language model as instructions.

## Rules and scan store

- `listRules()`, `getRule(id)`, `extendRuleSet(name, version, rules)`
- `ScanStore`: runs scans in the background and keeps the latest 20 in memory (`start`, `get`, `wait`, `cancel`, `cancelAll`)

## Integration into other products

A host product adds the scanner as a dependency and maps the report to its own data. The scanner knows nothing about its hosts. Recommendations:

1. Store `schemaVersion`, `ruleSet` and `ruleSetVersion` with every result.
2. Compare scores over time only when these versions match.
3. Show `coverage` and `disclaimer` next to the score.
4. In a hosted service, keep `allowPrivateNetwork` off and additionally restrict outgoing traffic at network level.

## Local HTTP interface

The web interface uses these endpoints. They accept requests from the same origin only.

| Request | Answer |
| --- | --- |
| `POST /api/v1/scans` with `{ "url", "maxPages", "language" }` | 202 with the scan |
| `GET /api/v1/scans/{id}` | state, progress and report |
| `DELETE /api/v1/scans/{id}` | cancels a running scan |
| `GET /api/v1/scans/{id}/report?format=html&lang=en` | file download |
| `GET /api/v1/rules` | all rules |

Errors have the form `{ "error": { "code", "message" } }`.
