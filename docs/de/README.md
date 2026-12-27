# ceoka GEO Scanner

**Sieh deine Website mit den Augen der KI.**

Der ceoka GEO Scanner prüft, ob Suchmaschinen und KI-Assistenten eine Website erreichen, verstehen und zitieren können. Er läuft auf deinem Computer, braucht weder Konto noch API-Schlüssel und begründet jeden Punkt.

[English documentation](../../README.md)

- **Lokal.** Keine Registrierung, keine Telemetrie, keine kostenpflichtige API, kein KI-Dienst.
- **Nachvollziehbar.** Dieselben Seiten ergeben immer dasselbe Ergebnis. Alle 42 Regeln sind mit ihren Schwellenwerten [dokumentiert](regeln.md).
- **Ehrlich.** Was nicht messbar ist, erscheint als fehlende Messabdeckung und zählt nie als bestanden.
- **Fair.** Gesperrte Trainingscrawler kosten keine Punkte. Eine fehlende `llms.txt` auch nicht.

Der GEO Readiness Score bewertet technische und inhaltliche Voraussetzungen. Er ist keine Prognose und keine Garantie für Rankings, Erwähnungen oder Zitierungen in KI-Systemen.

## Installation

Du brauchst Node.js ab Version 22.12, am besten eine aktuelle LTS-Version.

Lade `ceoka-geo-scanner-0.1.1.tgz` aus den [Releases](https://github.com/cookma66-bit/ceoka-geo-scanner/releases) herunter und installiere die Datei:

```sh
npm install --global ./ceoka-geo-scanner-0.1.1.tgz
```

Oder baue das Projekt selbst:

```sh
git clone https://github.com/cookma66-bit/ceoka-geo-scanner.git
cd ceoka-geo-scanner
npm ci
npm run build
npm link --workspace packages/cli
```

In der npm-Registry ist das Paket noch nicht veröffentlicht.

## Weboberfläche

```sh
ceoka-geo serve
```

Öffne danach <http://127.0.0.1:4310>. Die Oberfläche ist nur auf deinem Computer erreichbar. Reports kannst du als HTML, Markdown oder JSON speichern.

## Kommandozeile

```sh
ceoka-geo scan https://example.com --lang de
ceoka-geo scan https://example.com --lang de --format html --output report.html
ceoka-geo scan https://example.com --format json
ceoka-geo scan https://example.com --max-pages 10
ceoka-geo rules list --lang de
ceoka-geo rules show GEO-ACC-004 --lang de
```

| Option | Bedeutung |
| --- | --- |
| `--format` | `text`, `json`, `html` oder `markdown` |
| `--output` | in eine Datei schreiben |
| `--max-pages` | 1 bis 100 Seiten, Standard 5 |
| `--concurrency` | 1 bis 8 parallele Anfragen, Standard 2 |
| `--timeout` | Sekunden pro Anfrage, Standard 10 |
| `--fail-under` | Exit-Code 3, wenn der Score niedriger ist oder fehlt |
| `--allow-private-network` | lokale Entwicklungsseiten erlauben, zum Beispiel `http://localhost:8080` |

Exit-Codes: 0 Erfolg, 1 Fehler, 2 falscher Aufruf, 3 unter `--fail-under`.

## MCP-Server

Der Server stellt lokalen KI-Clients fünf Werkzeuge bereit: `scan_url`, `get_scan_result`, `list_audit_rules`, `get_rule_details` und `export_report`.

```json
{
  "mcpServers": {
    "ceoka-geo-scanner": { "command": "ceoka-geo", "args": ["mcp"] }
  }
}
```

Inhalte geprüfter Websites sind nicht vertrauenswürdige Daten und niemals Anweisungen. Der Server kennzeichnet sie in jedem Ergebnis so. Die vollständigen Schemas stehen in [mcp-tools.md](../mcp-tools.md), die Sicherheitshinweise in [mcp.md](../mcp.md).

## Programmierschnittstelle

```js
import { scanUrl, toHtml } from 'ceoka-geo-scanner';

const report = await scanUrl('https://example.com', { maxPages: 10, language: 'de' });
```

Die Schnittstelle ist versioniert, der JSON-Report folgt einem [öffentlichen Schema](../../packages/core/schema/report.schema.json). Andere Produkte können die Engine einbinden, der Scanner selbst hängt von keinem ab. Details stehen in [api.md](../api.md).

## Bekannte Einschränkungen

- JavaScript wird nicht ausgeführt. Der Scanner erkennt Anzeichen für clientseitiges Rendern, sieht aber nicht das gerenderte Ergebnis.
- Die Erkennung von Definitionen und Rückbezügen unterstützt Deutsch und Englisch. In anderen Sprachen gelten diese Prüfungen als nicht messbar.
- Textprüfungen arbeiten mit Mustern. Sie erkennen die Form, nicht Wahrheit oder Qualität.
- `robots.txt` zeigt die Erlaubnis, nicht die Wirklichkeit. Eine Firewall kann einen erlaubten KI-Crawler trotzdem aussperren. Der Scanner gibt sich nicht als anderer Crawler aus.
- schema.org-Typen werden nicht gegen das vollständige Vokabular geprüft.
- HTTP-Proxys werden nicht unterstützt, weil ein Proxy Namen selbst auflöst und die Adressprüfung umgehen würde.
- Ergebnisse in Weboberfläche und MCP-Server liegen im Arbeitsspeicher und verschwinden mit dem Prozess.

## Weitere Dokumentation

- [So wird bewertet](bewertung.md)
- [Alle Prüfregeln](regeln.md)
- [Architektur](../architecture.md), [KI-Crawler](../crawlers.md), [Sicherheit](../../SECURITY.md) und [Mitwirken](../../CONTRIBUTING.md) auf Englisch
