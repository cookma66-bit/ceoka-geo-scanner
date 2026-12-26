export {
  crawl,
  CRAWL_LIMITS,
  normalizeStartUrl,
  type CrawlOptions,
  type CrawlProgress,
} from './crawler.js';
export { FetchError, type FetchErrorCode } from './errors.js';
export {
  request,
  requestFollowing,
  USER_AGENT,
  USER_AGENT_TOKEN,
  type HttpResponse,
  type RequestOptions,
} from './http-client.js';
export {
  isAddressAllowed,
  type NetworkPolicy,
  type ResolvedAddress,
  type Resolver,
} from './network-policy.js';
export {
  checkRobots,
  parseRobots,
  type RobotsDecision,
  type RobotsFile,
  type RobotsGroup,
  type RobotsRule,
} from './robots.js';
export {
  attribute,
  byTag,
  elements,
  hasToken,
  HtmlTooDeepError,
  isElement,
  MAX_HTML_DEPTH,
  nodes,
  parseHtml,
  type HtmlElement,
  type HtmlNode,
  type HtmlParent,
} from './html.js';
