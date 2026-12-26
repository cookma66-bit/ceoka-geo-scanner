import { analyze, type Language, type Report, type Rule, type RuleMetadata, type RuleSet, type SiteSnapshot } from '@ceoka/geo-core';
import { crawl, type CrawlOptions } from '@ceoka/geo-crawler';
import { DEFAULT_RULE_SET } from '@ceoka/geo-rules';

/** Major version of this programming interface. Breaking changes increase it. */
export const API_VERSION = 1;

export interface AnalyzeSnapshotOptions {
  language?: Language;
  /** Defaults to the built-in rule set. */
  ruleSet?: RuleSet;
}

export interface ScanOptions extends CrawlOptions, AnalyzeSnapshotOptions {}

/** Crawls a website and rates it. Problems of the website end up in the report, not as exceptions. */
export async function scanUrl(url: string, options: ScanOptions = {}): Promise<Report> {
  const { language, ruleSet, ...crawlOptions } = options;
  return analyzeSnapshot(await crawl(url, crawlOptions), {
    ...(language ? { language } : {}),
    ...(ruleSet ? { ruleSet } : {}),
  });
}

/** Rates a snapshot from any source without network access. */
export function analyzeSnapshot(snapshot: SiteSnapshot, options: AnalyzeSnapshotOptions = {}): Report {
  return analyze(snapshot, options.ruleSet ?? DEFAULT_RULE_SET, options.language ? { language: options.language } : {});
}

export function listRules(ruleSet: RuleSet = DEFAULT_RULE_SET): RuleMetadata[] {
  return ruleSet.rules.map(toMetadata);
}

export function getRule(id: string, ruleSet: RuleSet = DEFAULT_RULE_SET): RuleMetadata | null {
  const rule = ruleSet.rules.find((candidate) => candidate.id === id.toUpperCase());
  return rule ? toMetadata(rule) : null;
}

/** Built-in rules plus your own. */
export function extendRuleSet(name: string, version: string, rules: readonly Rule[], base: RuleSet = DEFAULT_RULE_SET): RuleSet {
  return { ...base, name, version, rules: [...base.rules, ...rules] };
}

function toMetadata(rule: Rule): RuleMetadata {
  const { evaluate: _evaluate, ...metadata } = rule;
  return metadata;
}
