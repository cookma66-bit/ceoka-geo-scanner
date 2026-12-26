import type { Language, Report } from '@ceoka/geo-core';
import { toHtml } from './html.js';
import { toMarkdown, toText } from './text.js';

export { escapeHtml, escapeMarkdown, safeHref, stripControl } from './escape.js';
export { priorities } from './priorities.js';
export { toHtml, toMarkdown, toText };
export type { TextOptions } from './text.js';

export const REPORT_FORMATS = ['json', 'html', 'markdown', 'text'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const FORMAT_INFO: Record<ReportFormat, { mediaType: string; extension: string }> = {
  json: { mediaType: 'application/json; charset=utf-8', extension: 'json' },
  html: { mediaType: 'text/html; charset=utf-8', extension: 'html' },
  markdown: { mediaType: 'text/markdown; charset=utf-8', extension: 'md' },
  text: { mediaType: 'text/plain; charset=utf-8', extension: 'txt' },
};

export function toJson(report: Report): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function renderReport(report: Report, format: ReportFormat, language: Language = report.language): string {
  switch (format) {
    case 'json':
      return toJson(language === report.language ? report : { ...report, language });
    case 'html':
      return toHtml(report, language);
    case 'markdown':
      return toMarkdown(report, language);
    case 'text':
      return toText(report, language);
  }
}
