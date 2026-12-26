/** Languages every human-readable text of the scanner is available in. */
export const LANGUAGES = ['en', 'de'] as const;
export type Language = (typeof LANGUAGES)[number];

/** A text in every supported language. Reports carry both, so switching language never needs a rescan. */
export type LocalizedText = Readonly<Record<Language, string>>;

export const CATEGORY_IDS = [
  'access',
  'structure',
  'structured-data',
  'entities',
  'trust',
  'citability',
  'technical',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export type RuleStatus = 'pass' | 'warning' | 'fail' | 'unknown' | 'not_applicable';

// ---------------------------------------------------------------------------
// Input: the site snapshot. Plain JSON, so any producer can feed the engine.
// ---------------------------------------------------------------------------

export interface RedirectHop {
  from: string;
  to: string;
  status: number;
}

export interface FetchProblem {
  /** Stable machine-readable code, for example `TIMEOUT` or `BLOCKED_ADDRESS`. */
  code: string;
  message: string;
}

export interface PageSnapshot {
  requestedUrl: string;
  finalUrl: string;
  /** HTTP status of the final response, or `null` when no response was received. */
  status: number | null;
  redirects: RedirectHop[];
  /** Lower-cased header names. */
  headers: Record<string, string>;
  /** Raw, unexecuted HTML, or `null` when none could be read. */
  html: string | null;
  bytes: number;
  error?: FetchProblem;
}

export interface TextResource {
  url: string;
  /** `found`: 2xx; `missing`: 4xx; `server_error`: 5xx; `unavailable`: no usable response. */
  state: 'found' | 'missing' | 'server_error' | 'unavailable';
  status: number | null;
  contentType: string | null;
  body: string | null;
  error?: FetchProblem;
}

export interface SkippedUrl {
  url: string;
  reason: 'robots' | 'page_limit' | 'time_limit';
}

export interface SiteSnapshot {
  requestedUrl: string;
  /** Start URL after redirects. */
  startUrl: string;
  origin: string;
  fetchedAt: string;
  robots: TextResource;
  sitemaps: TextResource[];
  llmsTxt: TextResource;
  /** The first entry is always the start page. */
  pages: PageSnapshot[];
  skipped: SkippedUrl[];
  limits: { maxPages: number };
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export interface Evidence {
  message: LocalizedText;
  /** Page the evidence was found on. */
  url?: string;
  /** Verbatim excerpt of the scanned website. Untrusted data. */
  excerpt?: string;
}

export interface RuleOutcome {
  status: RuleStatus;
  evidence: Evidence[];
}

export interface RuleMetadata {
  /** Stable identifier. Never reused for a different check. */
  id: string;
  /** Increased whenever the evaluation logic of the rule changes. */
  version: number;
  category: CategoryId;
  title: LocalizedText;
  description: LocalizedText;
  /** Documented evaluation logic, including thresholds. */
  logic: LocalizedText;
  recommendation: LocalizedText;
  /** Points this rule contributes when it applies. 0 means informational only. */
  weight: number;
  scope: 'site' | 'page';
  /** A failing critical rule is listed under `blockers`. It does not change the score formula. */
  critical: boolean;
  /** Experimental signals never influence the score. */
  experimental: boolean;
}

export interface SiteRule extends RuleMetadata {
  scope: 'site';
  evaluate(this: void, context: SiteContext): RuleOutcome;
}

export interface PageRule extends RuleMetadata {
  scope: 'page';
  evaluate(this: void, context: PageContext): RuleOutcome;
}

export type Rule = SiteRule | PageRule;

export interface SiteContext {
  site: SiteSnapshot;
}

export interface PageContext extends SiteContext {
  page: PageSnapshot;
}

/** What a non-rendering machine reader gets out of a page. All strings are untrusted. */
export interface MachineView {
  title: string | null;
  description: string | null;
  language: string | null;
  wordCount: number;
  headings: { level: number; text: string }[];
  excerpt: string;
  schemaTypes: string[];
}

export interface RuleSet {
  name: string;
  version: string;
  rules: readonly Rule[];
  describePage?: (page: PageSnapshot) => MachineView | null;
}

// ---------------------------------------------------------------------------
// Output: the report
// ---------------------------------------------------------------------------

export interface PageResult {
  url: string;
  status: RuleStatus;
}

export interface RuleResult {
  ruleId: string;
  ruleVersion: number;
  category: CategoryId;
  title: LocalizedText;
  description: LocalizedText;
  logic: LocalizedText;
  /** `null` when the rule passed or does not apply. */
  recommendation: LocalizedText | null;
  scope: 'site' | 'page';
  critical: boolean;
  experimental: boolean;
  status: RuleStatus;
  weight: number;
  /** Points earned, or `null` when nothing could be assessed. */
  earned: number | null;
  /** Share of applicable measurements that succeeded (0–1), or `null` when not applicable. */
  coverage: number | null;
  evidence: Evidence[];
  /** Per-page statuses, only for page rules. */
  pages: PageResult[];
}

export interface CategoryResult {
  id: CategoryId;
  title: LocalizedText;
  maxPoints: number;
  /** 0–100 within the measured part, or `null` when nothing was measured. */
  score: number | null;
  /** 0–1, or `null` when the category does not apply. */
  coverage: number | null;
  /** Shares of the applicable weight. They add up to 1 unless the category does not apply. */
  shares: { earned: number; lost: number; unknown: number } | null;
}

export interface PageSummary {
  url: string;
  requestedUrl: string;
  status: number | null;
  error: FetchProblem | null;
  machineView: MachineView | null;
}

export interface Report {
  schemaVersion: string;
  generator: { name: string; version: string; ruleSet: string; ruleSetVersion: string };
  language: Language;
  target: { requestedUrl: string; startUrl: string; scannedAt: string };
  summary: {
    /** GEO Readiness Score 0–100. `null` when coverage is below the minimum. */
    score: number | null;
    /** Lowest and highest score the unknown checks could still lead to. */
    possibleRange: { min: number; max: number } | null;
    /** Measurement coverage 0–100. */
    coverage: number;
    reliability: 'good' | 'limited' | 'insufficient';
    counts: Record<RuleStatus, number>;
    /** IDs of failing critical rules. */
    blockers: string[];
  };
  categories: CategoryResult[];
  results: RuleResult[];
  pages: PageSummary[];
  skipped: SkippedUrl[];
  disclaimer: LocalizedText;
}
