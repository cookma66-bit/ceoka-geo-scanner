# ceoka GEO Scanner

**See your website through AI eyes.**

ceoka GEO Scanner checks whether search engines and AI assistants can reach, understand and cite a website. It runs on your computer, needs no account and no API key, and explains every point it gives or takes.

[Deutsche Dokumentation](docs/de/README.md)

![Result of a scan of the test website in this repository, with score, coverage and seven rated areas](docs/images/report.png)

- **Local first.** No registration, no telemetry, no paid API, no AI service.
- **Deterministic.** The same pages always give the same result. All 42 rules are [documented](docs/rules.md) with thresholds.
- **Honest about gaps.** What cannot be measured is shown as missing coverage and never counts as passed.
- **Fair to your choices.** Blocking training crawlers costs no points. A missing `llms.txt` costs no points.
- **Four ways to use it.** Command line, local web interface, MCP server and programming interface.

The GEO Readiness Score rates technical and editorial prerequisites. It is not a prediction and no guarantee of rankings, mentions or citations in AI systems.

## Install

You need Node.js 22.12 or newer, preferably a current LTS version.

Download `ceoka-geo-scanner-0.1.0.tgz` from the [releases](https://github.com/cookma66-bit/ceoka-geo-scanner/releases) and install it:

```sh
npm install --global ./ceoka-geo-scanner-0.1.0.tgz
```

Or build it from source:

```sh
git clone https://github.com/cookma66-bit/ceoka-geo-scanner.git
cd ceoka-geo-scanner
npm ci
npm run build
npm link --workspace packages/cli
```

The package is not published in the npm registry yet.

## Command line

```sh
ceoka-geo scan https://example.com
ceoka-geo scan https://example.com --format json
ceoka-geo scan https://example.com --format html --output report.html
ceoka-geo scan https://example.com --lang de
ceoka-geo scan https://example.com --max-pages 10
ceoka-geo rules list
ceoka-geo rules show GEO-ACC-004
ceoka-geo serve
```

`--fail-under 70` ends with exit code 3 when the score is lower, which is useful in CI. `--allow-private-network` permits local development sites. `ceoka-geo --help` lists all options.

## Web interface

`ceoka-geo serve` starts the interface at <http://127.0.0.1:4310>, in English and German, with export to HTML, Markdown and JSON. It listens on your computer only.

## MCP server

`ceoka-geo mcp` offers five tools over STDIO: `scan_url`, `get_scan_result`, `list_audit_rules`, `get_rule_details` and `export_report`.

```json
{
  "mcpServers": {
    "ceoka-geo-scanner": { "command": "ceoka-geo", "args": ["mcp"] }
  }
}
```

See [MCP setup and security](docs/mcp.md) and the [complete schemas](docs/mcp-tools.md).

## Programming interface

```js
import { scanUrl, toHtml } from 'ceoka-geo-scanner';

const report = await scanUrl('https://example.com', { maxPages: 10, language: 'en' });
console.log(report.summary.score, report.summary.coverage);
```

The interface is versioned, and the JSON report follows a [public schema](packages/core/schema/report.schema.json). Details: [docs/api.md](docs/api.md).

## What is rated

| Area | Points |
| --- | ---: |
| AI accessibility | 25 |
| Content structure | 20 |
| Structured data | 15 |
| Entities | 15 |
| Trust signals | 10 |
| Citability | 10 |
| Technical basics | 5 |

[How the score is calculated](docs/scoring.md)

## Known limitations

- Pages are read without executing JavaScript. The scanner recognizes signs of client-side rendering, but does not see the rendered result.
- Text checks for definitions and back-references support English and German. In other languages they are reported as not measurable.
- Text checks are pattern-based. They recognize form, not truth or quality.
- `robots.txt` shows permission, not reality. A firewall may block an AI crawler that `robots.txt` allows. The scanner identifies itself honestly and does not imitate other crawlers.
- schema.org types are not validated against the complete vocabulary.
- HTTP proxies are not supported, because a proxy would resolve names itself and bypass the address check.
- Scans in the web interface and the MCP server are kept in memory until the process ends.

## Documentation

[Architecture](docs/architecture.md), [scoring](docs/scoring.md), [rules](docs/rules.md), [AI crawlers](docs/crawlers.md), [programming interface](docs/api.md), [MCP](docs/mcp.md), [security](SECURITY.md), [contributing](CONTRIBUTING.md), [changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
