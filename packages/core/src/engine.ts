import { CATEGORIES, DISCLAIMER } from './categories.js';
import type {
  CategoryResult,
  Evidence,
  Language,
  PageResult,
  Report,
  Rule,
  RuleOutcome,
  RuleResult,
  RuleSet,
  RuleStatus,
  SiteSnapshot,
} from './types.js';

export const REPORT_SCHEMA_VERSION = '1.0.0';
export const ENGINE_NAME = 'ceoka GEO Scanner';
export const ENGINE_VERSION = '0.1.1';

/** Below this coverage (percent) no score is shown at all. */
export const MIN_COVERAGE_FOR_SCORE = 50;
/** From this coverage (percent) on, the score counts as well supported. */
export const GOOD_COVERAGE = 80;

const MAX_EVIDENCE_PER_RULE = 12;
const MAX_EXCERPT_LENGTH = 240;

const POINTS: Partial<Record<RuleStatus, number>> = { pass: 1, warning: 0.5, fail: 0 };
const SEVERITY: Record<RuleStatus, number> = { fail: 0, warning: 1, unknown: 2, pass: 3, not_applicable: 4 };

export interface AnalyzeOptions {
  language?: Language;
}

/**
 * Evaluates a site snapshot. Pure and synchronous: no network, no clock, no randomness.
 * The same snapshot and rule set always produce the same report.
 */
export function analyze(site: SiteSnapshot, ruleSet: RuleSet, options: AnalyzeOptions = {}): Report {
  assertRuleSet(ruleSet);
  const results = ruleSet.rules.map((rule) => evaluateRule(rule, site));
  const categories = CATEGORIES.map((category) => scoreCategory(category, results));

  const applicable = categories.filter((c) => c.shares !== null);
  const totalPoints = sum(applicable.map((c) => c.maxPoints));
  const portion = (key: 'earned' | 'unknown'): number =>
    totalPoints === 0 ? 0 : sum(applicable.map((c) => c.maxPoints * (c.shares?.[key] ?? 0))) / totalPoints;
  const earned = portion('earned');
  const unknown = totalPoints === 0 ? 1 : portion('unknown');
  const measured = 1 - unknown;
  const coverage = round(measured * 100);
  const sufficient = coverage >= MIN_COVERAGE_FOR_SCORE && measured > 0;

  const counts: Record<RuleStatus, number> = { pass: 0, warning: 0, fail: 0, unknown: 0, not_applicable: 0 };
  for (const result of results) counts[result.status] += 1;

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    generator: {
      name: ENGINE_NAME,
      version: ENGINE_VERSION,
      ruleSet: ruleSet.name,
      ruleSetVersion: ruleSet.version,
    },
    language: options.language ?? 'en',
    target: { requestedUrl: site.requestedUrl, startUrl: site.startUrl, scannedAt: site.fetchedAt },
    summary: {
      score: sufficient ? round((earned / measured) * 100) : null,
      possibleRange:
        totalPoints === 0 ? null : { min: round(earned * 100), max: round((earned + unknown) * 100) },
      coverage,
      reliability: !sufficient ? 'insufficient' : coverage >= GOOD_COVERAGE ? 'good' : 'limited',
      counts,
      blockers: results.filter((r) => r.critical && r.status === 'fail').map((r) => r.ruleId),
    },
    categories,
    results,
    pages: site.pages.map((page) => ({
      url: page.finalUrl,
      requestedUrl: page.requestedUrl,
      status: page.status,
      error: page.error ?? null,
      machineView: ruleSet.describePage?.(page) ?? null,
    })),
    skipped: site.skipped,
    disclaimer: DISCLAIMER,
  };
}

/** Throws when a rule set would make scores incomparable or ambiguous. */
export function assertRuleSet(ruleSet: RuleSet): void {
  const seen = new Set<string>();
  for (const rule of ruleSet.rules) {
    if (!/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/.test(rule.id)) throw new TypeError(`Invalid rule id: ${rule.id}`);
    if (seen.has(rule.id)) throw new TypeError(`Duplicate rule id: ${rule.id}`);
    if (!Number.isFinite(rule.weight) || rule.weight < 0) throw new TypeError(`Invalid weight: ${rule.id}`);
    if (rule.experimental && rule.weight !== 0) {
      throw new TypeError(`Experimental rules must have weight 0: ${rule.id}`);
    }
    seen.add(rule.id);
  }
}

function evaluateRule(rule: Rule, site: SiteSnapshot): RuleResult {
  let status: RuleStatus;
  let evidence: Evidence[];
  let pages: PageResult[] = [];
  let points: number | null;
  let coverage: number | null;

  if (rule.scope === 'site') {
    const outcome = guard(() => rule.evaluate({ site }));
    status = outcome.status;
    evidence = outcome.evidence;
    points = POINTS[status] ?? null;
    coverage = status === 'not_applicable' ? null : status === 'unknown' ? 0 : 1;
  } else {
    const outcomes = site.pages.map((page) => ({
      page,
      outcome: guard(() => rule.evaluate({ site, page })),
    }));
    pages = outcomes.map(({ page, outcome }) => ({ url: page.finalUrl, status: outcome.status }));
    const assessed = outcomes.flatMap(({ outcome }) => POINTS[outcome.status] ?? []);
    const unknownCount = outcomes.filter(({ outcome }) => outcome.status === 'unknown').length;
    points = assessed.length === 0 ? null : sum(assessed) / assessed.length;
    coverage =
      assessed.length + unknownCount === 0 ? null : assessed.length / (assessed.length + unknownCount);
    status = aggregateStatus(points, unknownCount);
    evidence = outcomes
      .toSorted((a, b) => SEVERITY[a.outcome.status] - SEVERITY[b.outcome.status])
      .flatMap(({ page, outcome }) => outcome.evidence.map((item) => ({ url: page.finalUrl, ...item })));
  }

  const { evaluate: _evaluate, id, version, recommendation, ...metadata } = rule;
  return {
    ruleId: id,
    ruleVersion: version,
    category: metadata.category,
    title: metadata.title,
    description: metadata.description,
    logic: metadata.logic,
    recommendation: status === 'pass' || status === 'not_applicable' ? null : recommendation,
    scope: metadata.scope,
    critical: metadata.critical,
    experimental: metadata.experimental,
    status,
    weight: metadata.weight,
    earned: points === null ? null : round(points * metadata.weight, 3),
    coverage: coverage === null ? null : round(coverage, 4),
    evidence: evidence.slice(0, MAX_EVIDENCE_PER_RULE).map(trimEvidence),
    pages,
  };
}

function aggregateStatus(points: number | null, unknownCount: number): RuleStatus {
  if (points === null) return unknownCount > 0 ? 'unknown' : 'not_applicable';
  if (points === 1) return 'pass';
  return points >= 0.5 ? 'warning' : 'fail';
}

/** A crashing rule is a missing measurement, never a passed or failed check. */
function guard(run: () => RuleOutcome): RuleOutcome {
  try {
    return run();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      status: 'unknown',
      evidence: [
        {
          message: {
            en: 'The check could not be completed because of an internal error.',
            de: 'Die Prüfung konnte wegen eines internen Fehlers nicht abgeschlossen werden.',
          },
          excerpt: reason,
        },
      ],
    };
  }
}

function scoreCategory(category: (typeof CATEGORIES)[number], all: RuleResult[]): CategoryResult {
  const rules = all.filter((r) => r.category === category.id && r.weight > 0 && r.coverage !== null);
  const applicable = sum(rules.map((r) => r.weight));
  const base = { id: category.id, title: category.title, maxPoints: category.maxPoints };
  if (applicable === 0) return { ...base, score: null, coverage: null, shares: null };

  const measured = sum(rules.map((r) => r.weight * (r.coverage ?? 0))) / applicable;
  const earned = sum(rules.map((r) => (r.earned ?? 0) * (r.coverage ?? 0))) / applicable;
  return {
    ...base,
    score: measured === 0 ? null : round((earned / measured) * 100),
    coverage: round(measured, 4),
    shares: {
      earned: round(earned, 4),
      lost: round(measured - earned, 4),
      unknown: round(1 - measured, 4),
    },
  };
}

function trimEvidence(evidence: Evidence): Evidence {
  if (evidence.excerpt === undefined || evidence.excerpt.length <= MAX_EXCERPT_LENGTH) return evidence;
  return { ...evidence, excerpt: `${evidence.excerpt.slice(0, MAX_EXCERPT_LENGTH - 1)}…` };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
