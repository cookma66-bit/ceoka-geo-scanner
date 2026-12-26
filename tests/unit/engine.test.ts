import { describe, expect, it } from 'vitest';
import { analyze, type PageRule, type RuleOutcome, type RuleSet, type RuleStatus, type SiteRule } from '@ceoka/geo-core';
import { page, site } from '../helpers/snapshot.js';

const text = { en: 'x', de: 'x' };
const base = { version: 1, title: text, description: text, logic: text, recommendation: text, critical: false, experimental: false };
const outcome = (status: RuleStatus): RuleOutcome => ({ status, evidence: [] });
const rule = (id: string, category: SiteRule['category'], weight: number, status: RuleStatus, extra: Partial<SiteRule> = {}): SiteRule => ({
  ...base, id, category, weight, scope: 'site', evaluate: () => outcome(status), ...extra,
});
const set = (...rules: RuleSet['rules'][number][]): RuleSet => ({ name: 'test', version: '1', rules });
const run = (...rules: RuleSet['rules'][number][]) => analyze(site(page('')), set(...rules));

describe('scoring', () => {
  it('gives warnings half the points', () => {
    const report = run(rule('A-1', 'access', 10, 'pass'), rule('A-2', 'access', 10, 'warning'));
    expect(report.summary).toMatchObject({ score: 75, coverage: 100, possibleRange: { min: 75, max: 75 }, reliability: 'good' });
  });

  it('never counts unknown as passed and shows it as missing coverage', () => {
    const report = run(rule('A-1', 'access', 10, 'pass'), rule('A-2', 'access', 10, 'unknown'));
    expect(report.summary).toMatchObject({ coverage: 50, possibleRange: { min: 50, max: 100 }, reliability: 'limited' });
    expect(report.results[1]).toMatchObject({ earned: null, coverage: 0 });
  });

  it('shows no score below 50 percent coverage', () => {
    const report = run(rule('A-1', 'access', 9, 'pass'), rule('A-2', 'access', 11, 'unknown'));
    expect(report.summary).toMatchObject({ score: null, coverage: 45, reliability: 'insufficient' });
  });

  it('shows no score when nothing was measured or applies', () => {
    expect(run(rule('A-1', 'access', 5, 'unknown')).summary).toMatchObject({ score: null, coverage: 0 });
    expect(run(rule('A-1', 'access', 5, 'not_applicable')).summary).toMatchObject({ score: null, coverage: 0, possibleRange: null });
  });

  it('spreads the weight of rules that do not apply within the category', () => {
    const report = run(rule('A-1', 'access', 5, 'pass'), rule('A-2', 'access', 20, 'not_applicable'), rule('B-1', 'structure', 20, 'fail'));
    // access keeps its 25 points, structure its 20.
    expect(report.summary.score).toBe(55.6);
    expect(report.categories.find((c) => c.id === 'trust')).toMatchObject({ score: null, shares: null });
  });

  it('ignores informational rules', () => {
    expect(run(rule('A-1', 'access', 5, 'pass'), rule('A-2', 'access', 0, 'fail', { experimental: true })).summary.score).toBe(100);
  });

  it('lists failing critical rules as blockers', () => {
    expect(run(rule('A-1', 'access', 5, 'fail', { critical: true }), rule('A-2', 'access', 5, 'fail')).summary.blockers).toEqual(['A-1']);
  });
});

describe('page rules', () => {
  const byStatus: PageRule = {
    ...base, id: 'P-1', category: 'access', weight: 4, scope: 'page',
    evaluate: ({ page: current }) => outcome(current.html as RuleStatus),
  };
  const statuses = (...values: RuleStatus[]) => analyze(site(values.map((value) => page(value))), set(byStatus)).results[0];

  it('averages over assessed pages', () => {
    expect(statuses('pass', 'fail')).toMatchObject({ status: 'warning', earned: 2, coverage: 1 });
    expect(statuses('fail', 'fail', 'pass')).toMatchObject({ status: 'fail' });
    expect(statuses('pass', 'not_applicable')).toMatchObject({ status: 'pass', coverage: 1 });
  });

  it('keeps unknown pages visible as coverage', () => {
    expect(statuses('pass', 'unknown')).toMatchObject({ status: 'pass', coverage: 0.5 });
    expect(statuses('unknown', 'not_applicable')).toMatchObject({ status: 'unknown', earned: null });
    expect(statuses('not_applicable')).toMatchObject({ status: 'not_applicable', coverage: null });
  });
});

describe('robustness', () => {
  it('turns a crashing rule into a missing measurement', () => {
    const report = run(rule('A-1', 'access', 5, 'pass', { evaluate: () => { throw new Error('boom'); } }));
    expect(report.results[0]).toMatchObject({ status: 'unknown', earned: null });
  });

  it('rejects ambiguous rule sets', () => {
    expect(() => run(rule('A-1', 'access', 1, 'pass'), rule('A-1', 'access', 1, 'pass'))).toThrow('Duplicate');
    expect(() => run(rule('A-1', 'access', 1, 'pass', { experimental: true }))).toThrow('Experimental');
    expect(() => run(rule('A-1', 'access', -1, 'pass'))).toThrow('weight');
  });
});
