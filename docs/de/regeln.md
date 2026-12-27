# Prüfregeln

Erzeugt aus Regelwerk 1.1.0. Nicht von Hand ändern, sondern `npm run docs:generate` ausführen.

## KI-Zugänglichkeit (25 Punkte)

### GEO-ACC-001: HTTP-Status

Seiten müssen mit einem Erfolgsstatus antworten, um überhaupt gelesen zu werden.

- Gewicht: 5 (kritisch)
- Bereich: jede Seite
- Bewertung: pass: 2xx. fail: jeder andere endgültige Status. unknown: keine Antwort, 401/403/407/429 (der Server lehnt diesen Scanner ab, andere Crawler werden eventuell anders behandelt) oder robots.txt verbietet den Abruf.
- Empfehlung: Sorge dafür, dass die Seite mit Status 200 antwortet. Behebe Serverfehler und korrigiere Links auf fehlende Seiten.

### GEO-ACC-002: Weiterleitungen

Kurze, sichere Weiterleitungsketten sparen Crawl-Budget und vermeiden Sackgassen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: pass: höchstens 1 Weiterleitung. warning: 2–3 Weiterleitungen. fail: mehr als 3, eine Schleife, ein ungültiges Ziel oder ein Wechsel von https zu http. unknown: keine Antwort.
- Empfehlung: Verlinke und leite direkt auf die endgültige https-Adresse weiter.

### GEO-ACC-003: robots.txt ist auswertbar

Eine unlesbare robots.txt kann sämtliche Crawler aussperren.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: pass: lesbar oder mit 4xx-Status nicht vorhanden (RFC 9309: keine Einschränkungen). warning: HTML statt Regeln oder ungültige Zeilen. fail: 5xx-Status. unknown: keine Antwort.
- Empfehlung: Liefere robots.txt als reinen Text mit Status 200 und ausschließlich gültigen „Name: Wert“-Zeilen aus.

### GEO-ACC-004: KI-Suchcrawler

Suchcrawler bauen die Indizes auf, aus denen Antwortmaschinen zitieren.

- Gewicht: 6 (kritisch)
- Bereich: gesamte Website
- Bewertung: Wertet robots.txt für jeden bekannten Suchcrawler und jede geprüfte Seite aus. pass: keiner gesperrt. warning: einige gesperrt. fail: alle auf allen Seiten gesperrt oder robots.txt antwortet mit 5xx. unknown: robots.txt nicht abrufbar.
- Empfehlung: Erlaube in robots.txt die Suchcrawler, über die du gefunden werden möchtest. Das ist unabhängig von Trainingscrawlern.

### GEO-ACC-005: Nutzerinitiierte Abrufe

Assistenten rufen eine Seite live ab, wenn eine Person danach fragt.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: Gleiche Logik wie GEO-ACC-004 für nutzerinitiierte Abrufe. Einige Betreiber geben an, dass robots.txt für sie möglicherweise nicht gilt; das wird als Hinweis angezeigt.
- Empfehlung: Erlaube nutzerinitiierte Abrufe, damit Assistenten deine Seiten auf Nachfrage öffnen können.

### GEO-ACC-006: Trainingscrawler (Information)

Trainingscrawler zu erlauben oder zu sperren ist eine legitime Entscheidung des Websitebetreibers.

- Gewicht: 0
- Bereich: gesamte Website
- Bewertung: Beeinflusst den Score nie. pass: Die Regelung konnte ermittelt werden, unabhängig davon, ob sie erlaubt oder sperrt. unknown: robots.txt nicht abrufbar.
- Empfehlung: Entscheide bewusst, ob deine Inhalte für Training genutzt werden dürfen, und lege das in robots.txt fest.

### GEO-ACC-007: Meta-Robots und X-Robots-Tag

Indexierungsanweisungen können eine lesbare Seite von Suche und Antworten ausschließen.

- Gewicht: 4 (kritisch)
- Bereich: jede Seite
- Bewertung: fail: noindex oder none für alle Crawler. warning: nosnippet, max-snippet:0 oder noarchive für alle oder noindex/none/nosnippet für einen einzelnen bekannten Such- oder KI-Crawler. pass: sonst.
- Empfehlung: Entferne noindex und Snippet-Beschränkungen von Seiten, die in KI-Antworten erscheinen sollen.

### GEO-ACC-008: Relevante Inhalte als Text

Maschinen lesen Text. Informationen, die nur in Bildern oder eingebetteten Rahmen stehen, gehen verloren.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: fail: weniger als 50 sichtbare Wörter. warning: weniger als 150 Wörter oder mehr als 30 % der Bilder ohne alt-Attribut (alt="" gilt als bewusst dekorativ). pass: sonst.
- Empfehlung: Stelle wichtige Informationen als HTML-Text bereit und beschreibe informative Bilder im alt-Attribut.

### GEO-ACC-009: Unabhängigkeit von JavaScript

Viele KI-Crawler führen kein JavaScript aus und sehen nur das ausgelieferte HTML.

- Gewicht: 2 (kritisch)
- Bereich: jede Seite
- Bewertung: Heuristik auf dem Roh-HTML, es wird kein Skript ausgeführt. fail: weniger als 50 sichtbare Wörter zusammen mit einem leeren App-Container, einem „Bitte JavaScript aktivieren“-Hinweis oder mindestens 3 externen Skripten. warning: weniger als 150 Wörter zusammen mit einem dieser Signale. pass: sonst.
- Empfehlung: Liefere den Hauptinhalt bereits im ersten HTML aus, zum Beispiel per Server-Side-Rendering oder statischer Generierung.

## Inhaltsstruktur (20 Punkte)

### GEO-STR-001: Überschriftenhierarchie

Überschriften zeigen Maschinen, wovon eine Seite und ihre Teile handeln.

- Gewicht: 4
- Bereich: jede Seite
- Bewertung: pass: genau eine h1 und keine übersprungene Ebene abwärts. warning: mehrere h1 oder übersprungene Ebenen. fail: keine h1.
- Empfehlung: Verwende eine h1 für das Seitenthema und verschachtle h2, h3 und so weiter lückenlos.

### GEO-STR-002: Semantisches HTML

Landmark-Elemente trennen Inhalte von Navigation und Beiwerk.

- Gewicht: 4
- Bereich: jede Seite
- Bewertung: Zählt main, header, nav, footer, article, section, aside und die passenden ARIA-Rollen. pass: main plus mindestens 2 weitere. warning: mindestens 1. fail: keines.
- Empfehlung: Zeichne die Seite mit main, header, nav, footer, article und section statt mit neutralen div-Elementen aus.

### GEO-STR-003: Erkennbarer Hauptinhalt

Extraktoren müssen den eigentlichen Inhalt ohne Raten finden.

- Gewicht: 4
- Bereich: jede Seite
- Bewertung: pass: main, role="main" oder ein einzelnes article enthält mindestens 100 Wörter. warning: mindestens 100 Wörter Inhalt ohne ein solches Element oder 50–99 Wörter. fail: weniger als 50 Wörter Inhalt.
- Empfehlung: Umschließe den eigenständigen Inhalt der Seite mit genau einem main-Element.

### GEO-STR-004: Listen und Tabellen

Echte Listen und Tabellen lassen sich ohne Strukturverlust auslesen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Inhalte unter 300 Wörtern: not applicable. pass: mindestens eine Liste oder Tabelle mit Kopfzellen im Hauptinhalt. warning: keine, nur Tabellen ohne th oder Absätze, die Listen mit Zeichen nachahmen.
- Empfehlung: Nutze ul, ol und table mit th für Schritte, Merkmale und Vergleiche.

### GEO-STR-005: Direkte Antworten

Ein kurzer Absatz direkt unter einer Überschrift lässt sich als Antwort zitieren.

- Gewicht: 3
- Bereich: jede Seite
- Bewertung: Anteil der Abschnitte, deren erster Block nach der Überschrift ein Absatz mit 10–80 Wörtern ist. pass: mindestens 60 %. warning: mindestens 30 %. fail: weniger. not applicable: keine Abschnitte.
- Empfehlung: Beantworte die Frage hinter jeder Überschrift in den ersten zwei bis drei Sätzen und ergänze danach Details.

### GEO-STR-006: Überschaubare Abschnitte

Retrieval-Systeme zerlegen Seiten in Passagen. Mäßig lange Abschnitte bleiben dabei intakt.

- Gewicht: 3
- Bereich: jede Seite
- Bewertung: Inhalte unter 300 Wörtern: not applicable. pass: jeder Abschnitt hat höchstens 300 Wörter. warning: höchstens 25 % der Abschnitte sind länger. fail: mehr oder gar keine Abschnitte.
- Empfehlung: Teile lange Passagen mit aussagekräftigen Zwischenüberschriften, etwa ein Gedanke pro Abschnitt.

## Strukturierte Daten (15 Punkte)

### GEO-SD-001: JSON-LD vorhanden

Strukturierte Daten benennen Fakten über eine Seite ausdrücklich.

- Gewicht: 3
- Bereich: jede Seite
- Bewertung: pass: mindestens ein JSON-LD-Block. warning: nur Microdata oder RDFa. fail: keine strukturierten Daten.
- Empfehlung: Beschreibe die Seite in JSON-LD mit dem passenden schema.org-Typ.

### GEO-SD-002: Gültige JSON-LD-Syntax

Ein einziger Syntaxfehler macht den ganzen Block unlesbar.

- Gewicht: 4
- Bereich: jede Seite
- Bewertung: pass: jeder Block ist gültiges JSON (Objekt oder Array von Objekten). fail: mindestens ein Block ist es nicht. not applicable: kein JSON-LD.
- Empfehlung: Behebe den Syntaxfehler. Typische Ursachen sind überzählige Kommas, nicht maskierte Anführungszeichen und HTML im Block.

### GEO-SD-003: schema.org-Kontext und -Typen

Ohne Kontext und Typ hat JSON-LD keine definierte Bedeutung.

- Gewicht: 3
- Bereich: jede Seite
- Bewertung: pass: alle gültigen Blöcke deklarieren schema.org und jedes Objekt der obersten Ebene hat einen Typ. warning: einige. fail: keiner. not applicable: kein gültiges JSON-LD.
- Empfehlung: Ergänze "@context": "https://schema.org" und bei jedem Objekt einen "@type".

### GEO-SD-004: Zentrale Eigenschaften

Organisationen, Personen, Artikel und Produkte brauchen ihre identifizierenden Eigenschaften.

- Gewicht: 3
- Bereich: jede Seite
- Bewertung: Unverzichtbar: name (Artikel: headline). Erwartet: author und datePublished bei Artikeln; description oder image sowie offers, review oder aggregateRating bei Produkten; url bei Organisationen der obersten Ebene. pass: vollständig. warning: erwartete Eigenschaften fehlen. fail: eine unverzichtbare Eigenschaft fehlt. not applicable: keiner dieser Typen.
- Empfehlung: Ergänze die fehlenden Eigenschaften mit denselben Fakten, die auf der Seite sichtbar sind.

### GEO-SD-005: Übereinstimmung mit sichtbaren Inhalten

Strukturierte Daten dürfen nichts behaupten, was Besucher nicht sehen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Vergleicht Überschrift, Autor, Produktname, Preis und Organisationsname mit sichtbarem Text und Titel, ohne Groß-/Kleinschreibung, Akzente und Satzzeichen. pass: alle gefunden. warning: einige fehlen. fail: keine gefunden. not applicable: nichts zu vergleichen.
- Empfehlung: Bringe strukturierte Daten und sichtbaren Text in Einklang. Korrigiere veraltete Preise, Namen und Überschriften.

## Entitäten (15 Punkte)

### GEO-ENT-001: Unternehmensidentität

Maschinen müssen erkennen, wer hinter einer Website steht.

- Gewicht: 4
- Bereich: gesamte Website
- Bewertung: pass: ein Organization-Knoten (oder Untertyp) mit name und url oder @id auf einer geprüften Seite. warning: nur ein Name aus einem unvollständigen Knoten, og:site_name oder einer Copyright-Zeile. fail: kein Hinweis.
- Empfehlung: Beschreibe dein Unternehmen in JSON-LD mit name, url, logo und sameAs-Profilen, am besten auf der Startseite.

### GEO-ENT-002: Benannte Autoren

Artikel brauchen einen erkennbaren Autor.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Nur Artikel (Article-Typ, og:type=article mit article:published_time oder ein einzelnes article-Element mit h1 und time). pass: Autorenname in JSON-LD, meta author, rel="author" oder itemprop="author". fail: keiner.
- Empfehlung: Nenne den Autor sichtbar und in der Eigenschaft author des Artikels.

### GEO-ENT-003: Einheitlicher Markenname

Eine Schreibweise in allen Quellen macht eine Marke als eine Entität erkennbar.

- Gewicht: 3
- Bereich: gesamte Website
- Bewertung: Sammelt Namen aus og:site_name, application-name und WebSite-Knoten aller Seiten. pass: ein Name (einer darf den anderen enthalten), der auch in sichtbarem Text oder Titel vorkommt. warning: verschiedene Namen oder nie sichtbar. fail: keine Quelle.
- Empfehlung: Verwende denselben Markennamen in og:site_name, im WebSite-Knoten, im Titel und im sichtbaren Text.

### GEO-ENT-004: Produkte und Dienstleistungen

Angebote sollten als Entitäten beschrieben sein, nicht nur als Fließtext.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: pass: ein benannter Product-, SoftwareApplication-, Service- oder Offer-Knoten. warning: mindestens 2 sichtbare Preise ohne einen solchen Knoten. not applicable: weder noch.
- Empfehlung: Beschreibe Produkte als Product und Dienstleistungen als Service in JSON-LD, inklusive Name und Angebot.

### GEO-ENT-005: Standorte

Lokale Anbieter brauchen eine maschinenlesbare Adresse.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: pass: eine PostalAddress mit Straße oder Ort. warning: nur ein address-Element oder eine erkennbare Anschrift im Text. not applicable: keine Adresse erkannt. Die Texterkennung deckt gängige deutsche und englische Formate ab.
- Empfehlung: Ergänze die Anschrift als PostalAddress in deinem Organization- oder LocalBusiness-Knoten.

### GEO-ENT-006: Konsistente Entitätsverweise

Stabile Kennungen verbinden Aussagen über dieselbe Entität.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: Vergleicht Knoten mit derselben @id über alle Seiten und prüft sameAs. pass: keine Widersprüche. warning: ein sameAs-Wert ist keine absolute Webadresse. fail: dieselbe @id trägt verschiedene Namen. not applicable: weder @id noch sameAs verwendet.
- Empfehlung: Gib jeder Entität eine @id mit einem Namen und verknüpfe offizielle Profile mit vollständigen Adressen in sameAs.

## Vertrauenssignale (10 Punkte)

### GEO-TRU-001: Autoreninformationen

Ein Name gewinnt an Gewicht, wenn die Fachkenntnis überprüfbar ist.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Nur Artikel. pass: Autor mit url, sameAs, description, jobTitle oder rel="author"-Link. warning: nur ein Name. fail: kein Autor.
- Empfehlung: Verlinke den Autor mit einer Profilseite, die Rolle und Fachkenntnis zeigt.

### GEO-TRU-002: Externe Quellen

Links zu unabhängigen Quellen machen Aussagen überprüfbar.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Inhalte unter 300 Wörtern: not applicable. pass: mindestens 1 Link zu einer anderen Website im Hauptinhalt, soziale Netzwerke ausgenommen. warning: keiner auf einer normalen Seite. fail: keiner in einem Artikel.
- Empfehlung: Verlinke die Primärquellen wichtiger Aussagen direkt im Text.

### GEO-TRU-003: Veröffentlichungs- und Aktualisierungsdatum

Daten zeigen, wie aktuell eine Aussage ist.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Nur Artikel. Liest JSON-LD, article:-Metadaten und time[datetime] im Format ISO 8601. pass: Veröffentlichung und Änderung. warning: nur eines. fail: keines.
- Empfehlung: Gib datePublished und dateModified an und zeige beide auf der Seite.

### GEO-TRU-004: Kontaktinformationen

Erreichbare Betreiber wirken vertrauenswürdiger.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: Sucht auf allen geprüften Seiten nach mailto:- und tel:-Links, Kontaktseiten sowie email, telephone oder contactPoint in JSON-LD. pass: mindestens eines. fail: keines.
- Empfehlung: Biete eine klar benannte Kontaktseite und mindestens eine direkte Kontaktmöglichkeit.

### GEO-TRU-005: Transparenz

Impressum, Datenschutzerklärung und Selbstdarstellung zeigen, wer verantwortlich ist.

- Gewicht: 2
- Bereich: gesamte Website
- Bewertung: Sucht Links zu Impressum, Datenschutz, Über-uns-Seite und AGB (Englisch, Deutsch, Französisch, Spanisch, Italienisch). pass: mindestens 2. warning: 1. fail: keiner. Das ist keine rechtliche Bewertung.
- Empfehlung: Verlinke Impressum, Datenschutzerklärung und eine Über-uns-Seite auf jeder Seite, zum Beispiel im Footer.

## Zitierbarkeit (10 Punkte)

### GEO-CIT-001: Definitionen

Klare Definitionen gehören zu den am besten zitierbaren Aussagen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Inhalte unter 150 Wörtern: not applicable. pass: dl, dfn oder ein definierender Satz wie „X ist ein …“ am Absatzanfang. warning: keine. unknown: andere Sprache als Deutsch oder Englisch und weder dl noch dfn.
- Empfehlung: Definiere zentrale Begriffe in einem Satz: „X ist ein …, das …“.

### GEO-CIT-002: Fakten und Zahlen

Konkrete Zahlen lassen sich leichter zitieren als allgemeine Behauptungen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Inhalte unter 150 Wörtern: not applicable. Zählt verschiedene Zahlenangaben mit mindestens zwei Zeichen (Mengen, Prozente, Jahre). pass: mindestens 3. warning: 1–2. fail: keine. Die Richtigkeit wird nicht geprüft.
- Empfehlung: Belege Aussagen mit konkreten, überprüfbaren Zahlen samt Einheit und Stand.

### GEO-CIT-003: Verständliche Textabschnitte

Kurze Sätze und Absätze lassen sich ohne Verzerrung auslesen.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: pass: im Schnitt höchstens 20 Wörter pro Satz und kein Absatz über 120 Wörter. fail: Schnitt über 28 Wörter. warning: sonst. not applicable: keine Absätze. unknown: Schriften ohne Wortabstände.
- Empfehlung: Kürze Sätze auf etwa 20 Wörter und gib jedem Absatz eine Aussage.

### GEO-CIT-004: Quellenverweise im Text

Aussagen mit Quelle an Ort und Stelle sind vertrauenswürdiger und leichter zitierbar.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Inhalte unter 150 Wörtern: not applicable. pass: cite, blockquote[cite], Fußnoten, externe Links im Satz oder Formulierungen wie „laut“. fail: keine, obwohl der Text mindestens 3 Zahlenangaben enthält. warning: sonst keine.
- Empfehlung: Nenne die Quelle direkt neben der Zahl oder dem Zitat.

### GEO-CIT-005: Eigenständig verständliche Antworten

Eine zitierte Passage muss ohne den Text davor verständlich sein.

- Gewicht: 2
- Bereich: jede Seite
- Bewertung: Anteil der Abschnitte, deren erster Absatz mit einem Rückbezug wie „Dies“ oder „Daher“ beginnt. pass: höchstens 20 %. warning: höchstens 50 %. fail: mehr. not applicable: keine Abschnitte, die mit einem Absatz beginnen. unknown: andere Sprache als Deutsch oder Englisch.
- Empfehlung: Nenne am Abschnittsanfang das Thema, statt mit einem Pronomen zurückzuverweisen.

## Technische Grundlagen (5 Punkte)

### GEO-TEC-001: Canonical-Adresse

Der Canonical nennt die eine Adresse, unter der eine Seite bekannt sein soll.

- Gewicht: 1
- Bereich: jede Seite
- Bewertung: Liest link rel="canonical" und den HTTP-Link-Header. pass: genau eine absolute Adresse auf derselben Website. warning: keine, relativ oder auf einen anderen Host zeigend. fail: mehrere verschiedene oder eine ungültige Adresse.
- Empfehlung: Setze pro Seite genau eine absolute Canonical-Adresse.

### GEO-TEC-002: XML-Sitemap

Eine Sitemap hilft Crawlern, alle relevanten Seiten zu finden.

- Gewicht: 1
- Bereich: gesamte Website
- Bewertung: Prüft bis zu 3 Sitemaps aus robots.txt, sonst /sitemap.xml. pass: eine gültige oder komprimierte Sitemap antwortet. warning: nicht vorhanden oder die Antwort ist keine Sitemap. unknown: nicht abrufbar.
- Empfehlung: Stelle eine XML-Sitemap bereit und nenne sie in robots.txt.

### GEO-TEC-003: Seitentitel

Der Titel ist die wichtigste Kurzbeschreibung einer Seite.

- Gewicht: 1
- Bereich: jede Seite
- Bewertung: pass: 10–70 Zeichen. warning: kürzer oder länger. fail: fehlt.
- Empfehlung: Formuliere einen eindeutigen Titel mit 10–70 Zeichen, der Thema und Marke nennt.

### GEO-TEC-004: Meta-Beschreibung

Die Beschreibung fasst die Seite in ein bis zwei Sätzen zusammen.

- Gewicht: 1
- Bereich: jede Seite
- Bewertung: pass: 50–200 Zeichen. warning: kürzer oder länger. fail: fehlt.
- Empfehlung: Fasse die Seite in 50–200 Zeichen zusammen.

### GEO-TEC-005: Sprachkennzeichnung

Die angegebene Sprache steuert Verarbeitung und Zuordnung zu einem Markt.

- Gewicht: 1
- Bereich: jede Seite
- Bewertung: pass: gültiges lang-Attribut an html. warning: als Deutsch oder Englisch angegeben, der Text ist aber eindeutig die jeweils andere Sprache. fail: fehlt oder ungültig.
- Empfehlung: Setze das lang-Attribut am html-Element, zum Beispiel lang="de" oder lang="en".

### GEO-TEC-006: llms.txt (experimentell)

Eine vorgeschlagene Konvention ohne bestätigte Nutzung durch die großen KI-Anbieter.

- Gewicht: 0 (experimentell)
- Bereich: gesamte Website
- Bewertung: Beeinflusst den Score nie. pass: vorhanden und keine HTML-Seite. warning: Die Adresse liefert HTML. not applicable: nicht vorhanden. unknown: nicht abrufbar.
- Empfehlung: Wenn du llms.txt nutzt, liefere sie als reinen Markdown-Text aus. Du musst keine anlegen.

## Bekannte KI-Crawler

| Token | Betreiber | Zweck | Dokumentation |
| --- | --- | --- | --- |
| `OAI-SearchBot` | OpenAI | Suche | <https://developers.openai.com/api/docs/bots> |
| `Claude-SearchBot` | Anthropic | Suche | <https://support.claude.com/en/articles/8896518> |
| `PerplexityBot` | Perplexity | Suche | <https://docs.perplexity.ai/guides/bots> |
| `Googlebot` | Google | Suche | <https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers> |
| `Bingbot` | Microsoft | Suche | <https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0> |
| `Applebot` | Apple | Suche | <https://support.apple.com/en-us/119829> |
| `DuckAssistBot` | DuckDuckGo | Suche | <https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot> |
| `ChatGPT-User` | OpenAI | nutzerinitiiert | <https://developers.openai.com/api/docs/bots> |
| `Claude-User` | Anthropic | nutzerinitiiert | <https://support.claude.com/en/articles/8896518> |
| `Perplexity-User` | Perplexity | nutzerinitiiert | <https://docs.perplexity.ai/guides/bots> |
| `MistralAI-User` | Mistral AI | nutzerinitiiert | <https://docs.mistral.ai/robots> |
| `Meta-ExternalFetcher` | Meta | nutzerinitiiert | <https://developers.facebook.com/docs/sharing/webmasters/web-crawlers> |
| `GPTBot` | OpenAI | Training | <https://developers.openai.com/api/docs/bots> |
| `ClaudeBot` | Anthropic | Training | <https://support.claude.com/en/articles/8896518> |
| `Google-Extended` | Google | Training | <https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers> |
| `Applebot-Extended` | Apple | Training | <https://support.apple.com/en-us/119829> |
| `Meta-ExternalAgent` | Meta | Training | <https://developers.facebook.com/docs/sharing/webmasters/web-crawlers> |
| `CCBot` | Common Crawl | Training | <https://commoncrawl.org/ccbot> |
| `Amazonbot` | Amazon | Training | <https://developer.amazon.com/amazonbot> |
