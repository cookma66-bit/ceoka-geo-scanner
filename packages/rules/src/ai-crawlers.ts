import type { LocalizedText } from '@ceoka/geo-core';

/**
 * `search`: builds indexes for search and answer engines. `user`: fetches a page because a person
 * asked for it. `training`: collects data for model training.
 */
export type CrawlerPurpose = 'search' | 'user' | 'training';

export interface AiCrawler {
  token: string;
  operator: string;
  purpose: CrawlerPurpose;
  documentation: string;
  note?: LocalizedText;
}

const ROBOTS_MAY_NOT_APPLY: LocalizedText = {
  en: 'According to the operator, robots.txt may not apply to this user-initiated fetcher.',
  de: 'Laut Betreiber gilt robots.txt für diesen nutzerinitiierten Abruf möglicherweise nicht.',
};

const OPENAI = 'https://developers.openai.com/api/docs/bots';
const ANTHROPIC = 'https://support.claude.com/en/articles/8896518';
const GOOGLE = 'https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers';
const PERPLEXITY = 'https://docs.perplexity.ai/guides/bots';
const APPLE = 'https://support.apple.com/en-us/119829';
const META = 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers';

/** Operators change these tokens. docs/crawlers.md states what was verified and when. */
export const AI_CRAWLERS: readonly AiCrawler[] = [
  { token: 'OAI-SearchBot', operator: 'OpenAI', purpose: 'search', documentation: OPENAI },
  { token: 'Claude-SearchBot', operator: 'Anthropic', purpose: 'search', documentation: ANTHROPIC },
  { token: 'PerplexityBot', operator: 'Perplexity', purpose: 'search', documentation: PERPLEXITY },
  { token: 'Googlebot', operator: 'Google', purpose: 'search', documentation: GOOGLE },
  {
    token: 'Bingbot',
    operator: 'Microsoft',
    purpose: 'search',
    documentation: 'https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0',
  },
  { token: 'Applebot', operator: 'Apple', purpose: 'search', documentation: APPLE },
  {
    token: 'DuckAssistBot',
    operator: 'DuckDuckGo',
    purpose: 'search',
    documentation: 'https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot',
  },
  {
    token: 'ChatGPT-User',
    operator: 'OpenAI',
    purpose: 'user',
    documentation: OPENAI,
    note: ROBOTS_MAY_NOT_APPLY,
  },
  { token: 'Claude-User', operator: 'Anthropic', purpose: 'user', documentation: ANTHROPIC },
  { token: 'Perplexity-User', operator: 'Perplexity', purpose: 'user', documentation: PERPLEXITY },
  {
    token: 'MistralAI-User',
    operator: 'Mistral AI',
    purpose: 'user',
    documentation: 'https://docs.mistral.ai/robots',
  },
  { token: 'Meta-ExternalFetcher', operator: 'Meta', purpose: 'user', documentation: META },
  { token: 'GPTBot', operator: 'OpenAI', purpose: 'training', documentation: OPENAI },
  { token: 'ClaudeBot', operator: 'Anthropic', purpose: 'training', documentation: ANTHROPIC },
  {
    token: 'Google-Extended',
    operator: 'Google',
    purpose: 'training',
    documentation: GOOGLE,
    note: {
      en: 'Control token, not a separate crawler. It also affects grounding in some Gemini products.',
      de: 'Steuerungstoken, kein eigener Crawler. Es betrifft auch das Grounding in einigen Gemini-Produkten.',
    },
  },
  { token: 'Applebot-Extended', operator: 'Apple', purpose: 'training', documentation: APPLE },
  { token: 'Meta-ExternalAgent', operator: 'Meta', purpose: 'training', documentation: META },
  { token: 'CCBot', operator: 'Common Crawl', purpose: 'training', documentation: 'https://commoncrawl.org/ccbot' },
  {
    token: 'Amazonbot',
    operator: 'Amazon',
    purpose: 'training',
    documentation: 'https://developer.amazon.com/amazonbot',
  },
];
