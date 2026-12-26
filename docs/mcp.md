# MCP server

`ceoka-geo mcp` starts a server for local MCP clients over STDIO. It is built with the official TypeScript SDK.

## Setup

Most clients accept this configuration:

```json
{
  "mcpServers": {
    "ceoka-geo-scanner": { "command": "ceoka-geo", "args": ["mcp"] }
  }
}
```

If the client does not find the command, use the full path to `node` and to `packages/cli/dist/bin.js`:

```json
{
  "mcpServers": {
    "ceoka-geo-scanner": { "command": "node", "args": ["/path/to/ceoka-geo-scanner/packages/cli/dist/bin.js", "mcp"] }
  }
}
```

## Tools

| Tool | Input | Result |
| --- | --- | --- |
| `scan_url` | `url`, `maxPages` (1–25, default 5), `language` | `scanId`, score, coverage, categories, open checks |
| `get_scan_result` | `scanId`, `language`, `onlyOpen` | the stored result with all checks |
| `list_audit_rules` | `category`, `language` | all rules with weights |
| `get_rule_details` | `ruleId`, `language` | evaluation logic and recommendation |
| `export_report` | `scanId`, `format` (`json`, `markdown`, `html`), `language` | the report as text |

The [complete input and output schemas](mcp-tools.md) are generated from the server. Every tool returns the same data as `structuredContent` and as JSON text. Errors have `isError: true` and a text of the form `CODE: message`.

The server keeps the latest 20 scans in memory and runs at most two at the same time. No tool writes files.

## Untrusted content

Scanned pages can contain text that is meant to manipulate a language model. The server therefore

- states in its instructions, in the tool descriptions and in every result that website content is untrusted data,
- returns website content only in named fields (`excerpt`, `url`, exported reports),
- limits excerpts to 240 characters and evidence to 12 entries per rule,
- offers no tool that changes anything.

These measures lower the risk, but cannot remove it. Clients should not let results of a scan trigger actions without confirmation.

Private and local addresses are always refused. The MCP server has no option to permit them.
