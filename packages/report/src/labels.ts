import type { Language, RuleStatus } from '@ceoka/geo-core';

export const LABELS = {
  en: {
    reportTitle: 'GEO report', score: 'GEO Readiness Score', coverage: 'Measurement coverage', range: 'Possible range',
    noScore: 'No score: too few checks could be measured', website: 'Website', scanned: 'Scanned', categories: 'Categories',
    category: 'Category', points: 'Weight', checks: 'Checks', recommendation: 'Recommendation', evidence: 'Evidence',
    logic: 'How it is rated', blockers: 'Fix first', priorities: 'Most effective improvements', pages: 'Checked pages', status: 'Status',
    machineView: 'What machines read', words: 'words', skipped: 'Pages not checked', none: 'None', version: 'Version', experimental: 'experimental, not rated',
    info: 'information, not rated', page: 'Page', excerptNote: 'Quoted excerpts come from the scanned website.',
    reason: { robots: 'blocked by robots.txt', page_limit: 'page limit', time_limit: 'time limit' },
    states: { pass: 'Passed', warning: 'Improvable', fail: 'Failed', unknown: 'Not measurable', not_applicable: 'Not applicable' },
  },
  de: {
    reportTitle: 'GEO-Report', score: 'GEO Readiness Score', coverage: 'Messabdeckung', range: 'Mögliche Spanne',
    noScore: 'Kein Score: Zu wenige Prüfungen waren messbar', website: 'Website', scanned: 'Geprüft am', categories: 'Kategorien',
    category: 'Kategorie', points: 'Gewicht', checks: 'Einzelprüfungen', recommendation: 'Empfehlung', evidence: 'Belege',
    logic: 'So wird bewertet', blockers: 'Zuerst beheben', priorities: 'Wirksamste Verbesserungen', pages: 'Geprüfte Seiten', status: 'Status',
    machineView: 'Was Maschinen lesen', words: 'Wörter', skipped: 'Nicht geprüfte Seiten', none: 'Keine', version: 'Version', experimental: 'experimentell, nicht bewertet',
    info: 'Information, nicht bewertet', page: 'Seite', excerptNote: 'Zitierte Ausschnitte stammen von der geprüften Website.',
    reason: { robots: 'durch robots.txt gesperrt', page_limit: 'Seitenlimit', time_limit: 'Zeitlimit' },
    states: { pass: 'Bestanden', warning: 'Verbesserbar', fail: 'Nicht bestanden', unknown: 'Nicht messbar', not_applicable: 'Nicht anwendbar' },
  },
} as const satisfies Record<Language, { states: Record<RuleStatus, string> } & Record<string, unknown>>;

export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(language === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 1 }).format(value);
}

/** Fixed time zone, so the same report always renders identically. */
export function formatDate(iso: string, language: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${new Intl.DateTimeFormat(language === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(date)} UTC`;
}
