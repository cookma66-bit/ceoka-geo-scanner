import type { CategoryId, LocalizedText } from './types.js';

export interface Category {
  id: CategoryId;
  title: LocalizedText;
  maxPoints: number;
}

export const CATEGORIES: readonly Category[] = [
  { id: 'access', maxPoints: 25, title: { en: 'AI accessibility', de: 'KI-Zugänglichkeit' } },
  { id: 'structure', maxPoints: 20, title: { en: 'Content structure', de: 'Inhaltsstruktur' } },
  { id: 'structured-data', maxPoints: 15, title: { en: 'Structured data', de: 'Strukturierte Daten' } },
  { id: 'entities', maxPoints: 15, title: { en: 'Entities', de: 'Entitäten' } },
  { id: 'trust', maxPoints: 10, title: { en: 'Trust signals', de: 'Vertrauenssignale' } },
  { id: 'citability', maxPoints: 10, title: { en: 'Citability', de: 'Zitierbarkeit' } },
  { id: 'technical', maxPoints: 5, title: { en: 'Technical basics', de: 'Technische Grundlagen' } },
];

export const DISCLAIMER: LocalizedText = {
  en: 'The GEO Readiness Score rates technical and editorial prerequisites. It is not a prediction and no guarantee of rankings, mentions or citations in AI systems.',
  de: 'Der GEO Readiness Score bewertet technische und inhaltliche Voraussetzungen. Er ist keine Prognose und keine Garantie für Rankings, Erwähnungen oder Zitierungen in KI-Systemen.',
};
