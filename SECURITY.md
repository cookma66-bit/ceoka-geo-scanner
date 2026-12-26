# Security

## Reporting a vulnerability

Please report vulnerabilities privately through **Security → Report a vulnerability** in this repository, not in a public issue. Describe the affected version, the steps to reproduce and the possible impact.

The latest published version receives security updates.

## Protection

The scanner opens addresses that other people control. It treats every response as hostile.

| Risk | Protection |
| --- | --- |
| SSRF | Only `http` and `https`, ports 80, 443, 8080 and 8443, no credentials in addresses. Only global unicast addresses are allowed. Loopback, private, link-local, shared, reserved, multicast and embedded IPv4 addresses are refused. If one of several DNS records is forbidden, the host is refused. |
| DNS rebinding | A name is resolved once per request. The connection uses exactly the validated addresses. |
| Redirects | Every hop is validated again, including `robots.txt` and sitemaps. |
| Resource exhaustion | Limits for time, size (also after decompression), redirects, pages, parallel requests, nesting depth, evidence and stored scans. |
| Foreign scripts | HTML is parsed, never executed. No subresources are loaded. |
| Manipulated reports | All values are escaped for HTML and Markdown. Control characters and direction overrides are removed. HTML reports contain no scripts and forbid them with a content security policy. |
| Local web interface | Listens on 127.0.0.1. Host and Origin headers are checked against DNS rebinding and requests from other websites. Strict content security policy. |
| Prompt injection via MCP | See [docs/mcp.md](docs/mcp.md#untrusted-content). |

`--allow-private-network` permits loopback and private addresses for your own development sites. Link-local and cloud metadata addresses stay blocked. Do not use the option for addresses you do not trust.

`ceoka-geo serve --host` with another address than loopback makes the interface available to your network. It has no login.

## Known limits

- Very large hostile pages can occupy one CPU core for a few seconds, because analysis is synchronous.
- The protection works inside the process. Operators of a hosted service should also restrict outgoing connections at network level.
