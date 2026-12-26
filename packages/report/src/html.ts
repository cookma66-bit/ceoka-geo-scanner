import type { Language, Report, RuleResult } from '@ceoka/geo-core';
import { escapeHtml, safeHref } from './escape.js';
import { formatDate, formatNumber, LABELS } from './labels.js';
import { priorities } from './priorities.js';

const STYLE = `
:root{color-scheme:dark;--bg:#070b09;--panel:#0f1612;--line:#26332b;--text:#eaf1ec;--soft:#a9b8ae;--accent:#a6e22e;--warn:#ffc45c;--fail:#ff8a7a;--unknown:#8fb7d9}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:1rem/1.6 "Segoe UI Variable","Segoe UI",system-ui,sans-serif}
main,header,footer{max-width:62rem;margin:auto;padding:1.5rem}h1{font-size:1.9rem;line-height:1.2;margin:.2rem 0}h2{margin:2.5rem 0 1rem;font-size:1.35rem}h3{margin:0;font-size:1.05rem}
a{color:var(--accent);overflow-wrap:anywhere}.soft{color:var(--soft)}.score{font-size:4rem;font-weight:700;line-height:1;color:var(--accent)}
.facts{display:flex;flex-wrap:wrap;gap:1.5rem 3rem;align-items:flex-end;margin:1.5rem 0}.facts strong{display:block;font-size:1.4rem}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.55rem .6rem;border-bottom:1px solid var(--line);vertical-align:top}
.bar{display:flex;height:.7rem;min-width:8rem;background:var(--line)}.bar i{display:block;background:var(--accent)}.bar b{display:block;background:repeating-linear-gradient(135deg,var(--unknown) 0 2px,transparent 2px 6px)}
.rule{border-top:1px solid var(--line);padding:1rem 0;break-inside:avoid}.state{font-weight:600}.pass{color:var(--accent)}.warning{color:var(--warn)}.fail{color:var(--fail)}.unknown{color:var(--unknown)}.not_applicable{color:var(--soft)}
q{color:var(--soft);overflow-wrap:anywhere}ul{padding-left:1.2rem}li{margin:.3rem 0}p{margin:.5rem 0}
@media print{:root{color-scheme:light;--bg:#fff;--line:#ccc;--text:#111;--soft:#444;--accent:#3c6300;--warn:#7a4b00;--fail:#a11b0b;--unknown:#1d5480}*{print-color-adjust:exact}}
@media(max-width:40rem){.hide{display:none}}
`;

/** A single file without scripts or external resources. Every dynamic value is escaped. */
export function toHtml(report: Report, language: Language = report.language): string {
  const l = LABELS[language];
  const { summary, target } = report;
  const number = (value: number): string => formatNumber(value, language);
  const link = (url: string): string => {
    const href = safeHref(url);
    return href ? `<a href="${escapeHtml(href)}" rel="noopener noreferrer nofollow">${escapeHtml(url)}</a>` : escapeHtml(url);
  };
  const width = (share: number): string => `style="width:${(Math.min(1, Math.max(0, share)) * 100).toFixed(2)}%"`;

  const categories = report.categories
    .map((c) => {
      const bar = c.shares ? `<div class="bar" aria-hidden="true"><i ${width(c.shares.earned)}></i><b ${width(c.shares.unknown)}></b></div>` : '';
      return `<tr><th scope="row">${escapeHtml(c.title[language])}</th><td class="hide">${bar}</td><td>${c.score === null ? '–' : number(c.score)}</td><td>${c.coverage === null ? '–' : `${number(c.coverage * 100)} %`}</td><td>${number(c.maxPoints)}</td></tr>`;
    })
    .join('');

  const rule = (r: RuleResult): string => `
<section class="rule" id="${escapeHtml(r.ruleId)}"><h3>${escapeHtml(r.title[language])}</h3>
<p><span class="state ${r.status}">${l.states[r.status]}</span> <span class="soft">${escapeHtml(r.ruleId)}${r.experimental ? `, ${l.experimental}` : r.weight === 0 ? `, ${l.info}` : r.earned === null ? '' : `, ${number(r.earned)}/${number(r.weight)}`}</span></p>
<p>${escapeHtml(r.description[language])}</p>
${r.recommendation ? `<p><strong>${l.recommendation}:</strong> ${escapeHtml(r.recommendation[language])}</p>` : ''}
<ul>${r.evidence.map((e) => `<li>${escapeHtml(e.message[language])}${e.excerpt ? ` <q>${escapeHtml(e.excerpt)}</q>` : ''}${e.url ? `<br><span class="soft">${link(e.url)}</span>` : ''}</li>`).join('')}</ul>
<p class="soft">${l.logic}: ${escapeHtml(r.logic[language])}</p></section>`;

  const important = priorities(report);
  return `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">
<title>${l.reportTitle}: ${escapeHtml(target.startUrl)}</title><style>${STYLE}</style></head><body>
<header><p class="soft">ceoka GEO Scanner</p><h1>${l.reportTitle}</h1><p>${link(target.startUrl)}<br><span class="soft">${l.scanned}: ${escapeHtml(formatDate(target.scannedAt, language))}</span></p>
<div class="facts"><div><span class="score">${summary.score === null ? '–' : number(summary.score)}</span><strong>${summary.score === null ? l.noScore : l.score}</strong></div>
<div><strong>${number(summary.coverage)} %</strong>${l.coverage}</div>${summary.possibleRange ? `<div><strong>${number(summary.possibleRange.min)}–${number(summary.possibleRange.max)}</strong>${l.range}</div>` : ''}</div>
<p class="soft">${escapeHtml(report.disclaimer[language])}</p></header><main>
${important.length > 0 ? `<h2>${l.priorities}</h2><ol>${important.map((r) => `<li><a href="#${escapeHtml(r.ruleId)}">${escapeHtml(r.title[language])}</a>${summary.blockers.includes(r.ruleId) ? ` <strong class="fail">(${l.blockers})</strong>` : ''}: ${escapeHtml(r.recommendation?.[language] ?? '')}</li>`).join('')}</ol>` : ''}
<h2>${l.categories}</h2><table><thead><tr><th scope="col">${l.category}</th><td class="hide"></td><th scope="col">Score</th><th scope="col">${l.coverage}</th><th scope="col">${l.points}</th></tr></thead><tbody>${categories}</tbody></table>
<h2>${l.checks}</h2><p class="soft">${l.excerptNote}</p>${report.results.map(rule).join('')}
<h2>${l.pages}</h2><ul>${report.pages.map((p) => `<li>${link(p.url)} <span class="soft">${escapeHtml(String(p.status ?? p.error?.code ?? '–'))}${p.machineView ? `, ${number(p.machineView.wordCount)} ${l.words}` : ''}</span></li>`).join('')}</ul>
${report.skipped.length > 0 ? `<h2>${l.skipped}</h2><ul>${report.skipped.slice(0, 50).map((s) => `<li>${escapeHtml(s.url)} <span class="soft">(${l.reason[s.reason]})</span></li>`).join('')}</ul>` : ''}
</main><footer class="soft">${escapeHtml(`${report.generator.name} ${report.generator.version}, ${report.generator.ruleSet} ${report.generator.ruleSetVersion}`)}</footer></body></html>
`;
}
