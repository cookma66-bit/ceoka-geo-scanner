# So wird bewertet

Der GEO Readiness Score ist eine Zahl von 0 bis 100. Er bewertet Voraussetzungen und sagt weder Rankings noch Zitierungen voraus.

## Status einer Regel

| Status | Bedeutung | Punkteanteil |
| --- | --- | --- |
| `pass` | erfüllt | 1 |
| `warning` | teilweise erfüllt | 0,5 |
| `fail` | nicht erfüllt | 0 |
| `unknown` | nicht messbar, zum Beispiel nach einem Timeout | keiner, senkt die Messabdeckung |
| `not_applicable` | hier ohne Bedeutung, zum Beispiel ein Autor auf der Kontaktseite | keiner, die Regel entfällt |

Regeln mit Gewicht 0 informieren nur: Trainingscrawler und `llms.txt`.

## Regeln für einzelne Seiten

Eine Seitenregel läuft auf jeder geprüften Seite. Ihre Punkte sind der Durchschnitt aller Seiten mit `pass`, `warning` oder `fail`. Der Gesamtstatus ist `pass`, wenn alle bestanden haben, `warning` ab einem Durchschnitt von 0,5 und darunter `fail`. Ihre Abdeckung ist der Anteil der anwendbaren Seiten, die messbar waren.

## Kategorien

Für jede Kategorie, über alle anwendbaren Regeln:

```text
anwendbar = Summe(Gewicht)
gemessen  = Summe(Gewicht × Abdeckung) / anwendbar
erreicht  = Summe(Punkte × Abdeckung) / anwendbar
Kategorie-Score = erreicht / gemessen × 100
```

Eine nicht anwendbare Regel gibt ihr Gewicht an die übrigen Regeln ihrer Kategorie ab. Ist in einer Kategorie keine Regel anwendbar, entfällt die Kategorie.

## Gesamtergebnis

Die Kategorien fließen mit ihren Höchstpunkten ein (25, 20, 15, 15, 10, 10, 5):

```text
Score          = Summe(Höchstpunkte × erreicht) / Summe(Höchstpunkte × gemessen) × 100
Messabdeckung  = Summe(Höchstpunkte × gemessen) / Summe(Höchstpunkte) × 100
```

Zusätzlich zeigt der Report die mögliche Spanne: den Score, falls alle nicht messbaren Prüfungen durchgefallen wären, und den Score, falls alle bestanden hätten.

- Messabdeckung unter 50 %: Es wird kein Score angezeigt.
- Messabdeckung von 50 % bis unter 80 %: Aussagekraft `limited`.
- Messabdeckung ab 80 %: Aussagekraft `good`.

## Kritische Regeln

Vier Regeln sind kritisch: HTTP-Status, KI-Suchcrawler, Indexierungsanweisungen und Unabhängigkeit von JavaScript. Ein Fehler wird zuerst angezeigt, weil er alles andere bedeutungslos machen kann. Die Formel ändert sich dadurch nicht. Eine Seite mit `noindex` kann also einen hohen Score neben einem kritischen Hinweis haben.

## Vergleichbarkeit

Scores sind nur zwischen Reports mit demselben `ruleSet` und derselben `ruleSetVersion` vergleichbar.
