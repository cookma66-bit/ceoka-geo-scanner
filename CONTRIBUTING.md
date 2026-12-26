# Contributing

Issues and pull requests are welcome, in English or German.

## Setup

```sh
npm ci
npm run check
```

`npm run check` runs linting, type checks, all tests, the documentation check and the release audit. Tests use local fixtures and need no internet access.

## Changing or adding a rule

1. A rule needs a stable ID, category, weight, title, description, evaluation logic and recommendation in English and German.
2. The weights of a category must add up to its maximum points.
3. Return `unknown` when something could not be measured and `not_applicable` when the check makes no sense. Never return `pass` without a measurement.
4. Give evidence that a reader can verify.
5. Increase the `version` of the rule and of the rule set when a result can change.
6. Add tests for every status and run `npm run docs:generate`.

Signals without confirmed effect are marked `experimental` and have weight 0. A new weighted rule needs a public, preferably official source for its relevance.

## Principles

- Works on its own. No dependency on other products.
- No telemetry, no accounts, no required AI service.
- New third-party packages need a good reason and a permissive license.
- Security limits must not be weakened. New network access goes through the HTTP client of the crawler package.
- The brand is always written in lower case: ceoka.

By contributing, you agree that your contribution is published under the MIT License.
