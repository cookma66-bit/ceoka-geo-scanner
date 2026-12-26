import type {
  CategoryId,
  Evidence,
  LocalizedText,
  PageContext,
  PageRule,
  RuleOutcome,
  RuleStatus,
  SiteContext,
  SiteRule,
} from '@ceoka/geo-core';
import { getDocument, type PageDocument } from './document.js';

export const t = (en: string, de: string): LocalizedText => ({ en, de });

interface Definition {
  id: string;
  version?: number;
  category: CategoryId;
  weight: number;
  title: LocalizedText;
  description: LocalizedText;
  logic: LocalizedText;
  recommendation: LocalizedText;
  critical?: boolean;
  experimental?: boolean;
}

const complete = (definition: Definition) => ({ version: 1, critical: false, experimental: false, ...definition });

export function siteRule(definition: Definition, evaluate: (context: SiteContext) => RuleOutcome): SiteRule {
  return { ...complete(definition), scope: 'site', evaluate };
}

export function pageRule(definition: Definition, evaluate: (context: PageContext) => RuleOutcome): PageRule {
  return { ...complete(definition), scope: 'page', evaluate };
}

/** Page rule that needs readable HTML. Without it the outcome is `unknown`, never `pass`. */
export function documentRule(
  definition: Definition,
  evaluate: (document: PageDocument, context: PageContext) => RuleOutcome,
): PageRule {
  return pageRule(definition, (context) => {
    const result = getDocument(context.page);
    if ('problem' in result) return unreadable(result.problem);
    return evaluate(result.document, context);
  });
}

/** Site rule that works on all readable pages. */
export function documentsRule(
  definition: Definition,
  evaluate: (documents: PageDocument[], context: SiteContext) => RuleOutcome,
): SiteRule {
  return siteRule(definition, (context) => {
    const results = context.site.pages.map(getDocument);
    const documents = results.flatMap((result) => ('document' in result ? [result.document] : []));
    if (documents.length === 0) {
      const problem = results.flatMap((result) => ('problem' in result ? [result.problem] : []))[0];
      return unreadable(problem ?? 'NO_PAGES');
    }
    return evaluate(documents, context);
  });
}

function unreadable(problem: string): RuleOutcome {
  return unknown(
    t(`Not measurable: the page content could not be read (${problem}).`, `Nicht messbar: Der Seiteninhalt konnte nicht gelesen werden (${problem}).`),
  );
}

type Extra = Omit<Evidence, 'message'>;
const outcome = (status: RuleStatus) => (message: LocalizedText, extra: Extra | Evidence[] = {}): RuleOutcome => ({
  status,
  evidence: Array.isArray(extra) ? [{ message }, ...extra] : [{ message, ...extra }],
});

export const pass = outcome('pass');
export const warning = outcome('warning');
export const fail = outcome('fail');
export const unknown = outcome('unknown');
export const notApplicable = outcome('not_applicable');
