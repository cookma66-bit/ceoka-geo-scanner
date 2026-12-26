# Scoring

The GEO Readiness Score is a number from 0 to 100. It rates prerequisites and does not predict rankings or citations.

## Status of a rule

| Status | Meaning | Share of points |
| --- | --- | --- |
| `pass` | Requirement met | 1 |
| `warning` | Partly met | 0.5 |
| `fail` | Not met | 0 |
| `unknown` | Not measurable, for example after a timeout | none, lowers the coverage |
| `not_applicable` | Has no meaning here, for example an author on a contact page | none, the rule is left out |

Rules with weight 0 inform only: training crawlers and `llms.txt`.

## Rules for single pages

A page rule is evaluated on every checked page. Its points are the average of all pages with `pass`, `warning` or `fail`. The combined status is `pass` when all of them passed, `warning` from an average of 0.5 and `fail` below. Its coverage is the share of applicable pages that could be measured.

## Categories

For each category, over all rules that apply:

```text
applicable = sum(weight)
measured   = sum(weight × coverage) / applicable
earned     = sum(points × coverage) / applicable
category score = earned / measured × 100
```

A rule that does not apply passes its weight on to the other rules of its category. When no rule of a category applies, the category is left out of the total.

## Total

The categories are combined by their maximum points (25, 20, 15, 15, 10, 10, 5):

```text
score    = sum(maxPoints × earned) / sum(maxPoints × measured) × 100
coverage = sum(maxPoints × measured) / sum(maxPoints) × 100
```

The report also shows the possible range: the score if every unknown check had failed, and if every one had passed.

- Coverage below 50 %: no score is shown.
- Coverage from 50 % to below 80 %: reliability `limited`.
- Coverage from 80 %: reliability `good`.

## Example

Two rules apply in a category with 25 points: one with weight 6 passes, one with weight 4 is unknown. Measured is 6/10 = 0.6, earned is 0.6. The category score is 100, its coverage 60 %. In the possible range it counts between 60 and 100.

## Blockers

Four rules are critical: HTTP status, AI search crawlers, indexing directives and independence from JavaScript, listed in [rules.md](rules.md). A failure is shown first, because it can make everything else irrelevant. The formula does not change, so a page with `noindex` can still have a high score next to a blocker. This keeps the number explainable.

## Versions

Every rule has a version, and so does the rule set. Scores are comparable only between reports with the same `ruleSet` and `ruleSetVersion`.
