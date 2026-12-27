import type { Rule, RuleSet } from '@ceoka/geo-core';
import { describePage } from './document.js';
import { accessRules } from './rules/access.js';
import { citabilityRules } from './rules/citability.js';
import { entityRules } from './rules/entities.js';
import { structureRules } from './rules/structure.js';
import { structuredDataRules } from './rules/structured-data.js';
import { technicalRules } from './rules/technical.js';
import { trustRules } from './rules/trust.js';

export { AI_CRAWLERS, type AiCrawler, type CrawlerPurpose } from './ai-crawlers.js';

export const RULES: readonly Rule[] = [
  ...accessRules,
  ...structureRules,
  ...structuredDataRules,
  ...entityRules,
  ...trustRules,
  ...citabilityRules,
  ...technicalRules,
];

/** The version changes whenever a rule, weight or threshold changes, because scores change with it. */
export const DEFAULT_RULE_SET: RuleSet = {
  name: 'ceoka-geo-default',
  version: '1.1.0',
  rules: RULES,
  describePage,
};
