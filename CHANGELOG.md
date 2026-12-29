# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [Semantic Versioning](https://semver.org/).

## [0.1.2] - 2026-12-29

### Fixed

- The release package works again after `npm install --global`. Before, npm left its dependencies empty and `ceoka-geo` stopped with `ERR_MODULE_NOT_FOUND`

## [0.1.1] - 2026-12-27

### Fixed

- Ordinary pages on which an SEO plugin sets `og:type=article` are no longer rated as articles (rule set 1.1.0)
- The terminal report names the page of each finding when several pages were checked

## [0.1.0] - 2026-12-26

First version.

### Added

- Dependency-free audit engine with 42 documented rules in seven categories
- GEO Readiness Score with measurement coverage and possible range
- Crawler with protection against SSRF and DNS rebinding that respects `robots.txt`
- Separate evaluation of search, user-initiated and training crawlers
- Command line with text, JSON, HTML and Markdown reports
- Local web interface in English and German
- MCP server over STDIO with five tools
- Programming interface version 1 and public report schema 1.0.0
