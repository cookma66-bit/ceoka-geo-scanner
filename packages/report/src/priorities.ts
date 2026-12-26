import type { Report, RuleResult } from '@ceoka/geo-core';

/** Failed and improvable checks, blockers first, then by lost points. */
export function priorities(report: Report, count = 5): RuleResult[] {
  const lost = (result: RuleResult): number => (result.earned === null ? 0 : (result.weight - result.earned) * (result.coverage ?? 0));
  const blocks = (result: RuleResult): number => (report.summary.blockers.includes(result.ruleId) ? 1 : 0);
  return report.results
    .filter((result) => lost(result) > 0)
    .sort((a, b) => blocks(b) - blocks(a) || lost(b) - lost(a) || a.ruleId.localeCompare(b.ruleId))
    .slice(0, count);
}
