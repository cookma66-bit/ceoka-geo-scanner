import { CATEGORIES, type Language, type Report, type RuleStatus } from '@ceoka/geo-core';
import { escapeMarkdown, oneLine } from './escape.js';
import { formatDate, formatNumber, LABELS } from './labels.js';
import { priorities } from './priorities.js';

const MARKS: Record<RuleStatus, string> = { pass: '+', warning: '!', fail: 'x', unknown: '?', not_applicable: '-' };
const COLORS: Record<RuleStatus, number> = { pass: 32, warning: 33, fail: 31, unknown: 36, not_applicable: 90 };

export interface TextOptions {
  color?: boolean;
}

export function toText(report: Report, language: Language = report.language, options: TextOptions = {}): string {
  const l = LABELS[language];
  const number = (value: number): string => formatNumber(value, language);
  const paint = (code: number, text: string): string => (options.color ? `\u001b[${code}m${text}\u001b[0m` : text);
  const { summary } = report;
  const lines = [
    paint(1, 'ceoka GEO Scanner'),
    `${l.website}: ${oneLine(report.target.startUrl)}`,
    '',
    summary.score === null ? paint(1, l.noScore) : `${l.score}: ${paint(1, `${number(summary.score)} / 100`)}`,
    `${l.coverage}: ${number(summary.coverage)} %${summary.possibleRange ? `   ${l.range}: ${number(summary.possibleRange.min)}–${number(summary.possibleRange.max)}` : ''}`,
    '',
  ];
  const width = Math.max(...CATEGORIES.map((c) => c.title[language].length));
  for (const c of report.categories) {
    const filled = c.shares ? Math.round(c.shares.earned * 20) : 0;
    const unknown = c.shares ? Math.min(20 - filled, Math.round(c.shares.unknown * 20)) : 0;
    const bar = '█'.repeat(filled) + '░'.repeat(20 - filled - unknown) + '?'.repeat(unknown);
    lines.push(`  ${c.title[language].padEnd(width)}  ${bar}  ${c.score === null ? '–' : number(c.score)}`);
  }
  for (const category of report.categories) {
    lines.push('', paint(1, category.title[language]));
    for (const r of report.results.filter((result) => result.category === category.id)) {
      lines.push(`  ${paint(COLORS[r.status], MARKS[r.status])} ${r.title[language]}: ${l.states[r.status]}  (${r.ruleId})`);
      if (r.recommendation) {
        for (const e of r.evidence.slice(0, 2)) {
          lines.push(`      ${e.message[language]}${e.excerpt ? ` [${oneLine(e.excerpt).slice(0, 100)}]` : ''}`);
          if (e.url && report.pages.length > 1) lines.push(`        ${oneLine(e.url)}`);
        }
      }
    }
  }
  const important = priorities(report);
  if (important.length > 0) {
    lines.push('', paint(1, l.priorities));
    important.forEach((r, index) => lines.push(`  ${index + 1}. ${r.title[language]}: ${r.recommendation?.[language] ?? ''}`));
  }
  lines.push('', `${l.pages}: ${report.pages.length}   ${l.skipped}: ${report.skipped.length}`, '', report.disclaimer[language], '');
  return lines.join('\n');
}

export function toMarkdown(report: Report, language: Language = report.language): string {
  const l = LABELS[language];
  const number = (value: number): string => formatNumber(value, language);
  const { summary } = report;
  const lines = [
    `# ${l.reportTitle}`,
    '',
    `- ${l.website}: ${escapeMarkdown(report.target.startUrl)}`,
    `- ${l.scanned}: ${formatDate(report.target.scannedAt, language)}`,
    `- ${summary.score === null ? l.noScore : `${l.score}: **${number(summary.score)} / 100**`}`,
    `- ${l.coverage}: ${number(summary.coverage)} %`,
    ...(summary.possibleRange ? [`- ${l.range}: ${number(summary.possibleRange.min)}–${number(summary.possibleRange.max)}`] : []),
    '',
    `> ${report.disclaimer[language]}`,
    '',
    `## ${l.categories}`,
    '',
    `| ${l.category} | Score | ${l.coverage} | ${l.points} |`,
    '| --- | ---: | ---: | ---: |',
    ...report.categories.map((c) => `| ${c.title[language]} | ${c.score === null ? '–' : number(c.score)} | ${c.coverage === null ? '–' : `${number(c.coverage * 100)} %`} | ${c.maxPoints} |`),
  ];
  const important = priorities(report);
  if (important.length > 0) {
    lines.push('', `## ${l.priorities}`, '', ...important.map((r, i) => `${i + 1}. **${r.title[language]}** (${r.ruleId}): ${r.recommendation?.[language] ?? ''}`));
  }
  lines.push('', `## ${l.checks}`, '', l.excerptNote);
  for (const r of report.results) {
    lines.push('', `### ${r.title[language]}`, '', `${l.status}: **${l.states[r.status]}** (${r.ruleId})`, '');
    if (r.recommendation) lines.push(`${l.recommendation}: ${r.recommendation[language]}`, '');
    for (const e of r.evidence) {
      lines.push(`- ${escapeMarkdown(e.message[language])}${e.excerpt ? ` "${escapeMarkdown(e.excerpt)}"` : ''}${e.url ? ` (${escapeMarkdown(e.url)})` : ''}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
