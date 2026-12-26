# AI crawlers

The scanner distinguishes three purposes, because blocking them has different consequences.

| Purpose | What happens when it is blocked | Effect on the score |
| --- | --- | --- |
| Search | The page can be missing from the index an answer engine cites from | up to 6 points |
| User-initiated | An assistant may be unable to open the page when a person asks for it | up to 2 points |
| Training | The content should not be used for model training | none |

The list of known tokens is part of the [rule documentation](rules.md#known-ai-crawlers).

## Sources

The tokens and purposes for OpenAI, Anthropic and Google were compared with the operators' own documentation on 26 December 2026. OpenAI states that `robots.txt` may not apply to `ChatGPT-User`. Google states that its user-triggered fetchers generally ignore `robots.txt`.

The Perplexity documentation confirmed the tokens, but not their purpose in the version that was available. The entries for Microsoft, Apple, DuckDuckGo, Mistral AI, Meta, Common Crawl and Amazon follow general knowledge of these crawlers and were not checked again for this release. Please open an issue if an entry is outdated.

## Limits

The scanner evaluates rules in `robots.txt`. It cannot tell whether a crawler obeys them, or whether a firewall blocks a crawler that `robots.txt` permits.
