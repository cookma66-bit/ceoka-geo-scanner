import type { Language } from '@ceoka/geo-scanner';

export const HELP: Record<Language, string> = {
  en: `ceoka GEO Scanner – See your website through AI eyes.

Usage
  ceoka-geo scan <url> [options]     Scan a website
  ceoka-geo rules list [options]     List all audit rules
  ceoka-geo rules show <id>          Explain one rule
  ceoka-geo serve [options]          Start the local web interface
  ceoka-geo mcp                      Start the MCP server (STDIO)

Scan options
  --format <text|json|html|markdown> Output format (default: text)
  --output <file>                    Write to a file instead of standard output
  --lang <en|de>                     Language (default: en)
  --max-pages <1-100>                Pages to check (default: 5)
  --concurrency <1-8>                Parallel requests (default: 2)
  --timeout <seconds>                Per request (default: 10)
  --fail-under <0-100>               Exit code 3 when the score is lower or missing
  --allow-private-network            Permit loopback and private addresses, for local development sites
  --quiet                            No progress on standard error

Serve options
  --port <number>                    Port (default: 4310)
  --host <address>                   Address to listen on (default: 127.0.0.1)
  --allowed-host <name>              Accepted Host header, repeatable

General
  --help, --version

Exit codes: 0 success, 1 error, 2 wrong usage, 3 below --fail-under
`,
  de: `ceoka GEO Scanner – Sieh deine Website mit den Augen der KI.

Aufruf
  ceoka-geo scan <url> [Optionen]    Website prüfen
  ceoka-geo rules list [Optionen]    Alle Prüfregeln auflisten
  ceoka-geo rules show <id>          Eine Regel erklären
  ceoka-geo serve [Optionen]         Lokale Weboberfläche starten
  ceoka-geo mcp                      MCP-Server starten (STDIO)

Optionen für scan
  --format <text|json|html|markdown> Ausgabeformat (Standard: text)
  --output <Datei>                   In eine Datei statt auf die Standardausgabe schreiben
  --lang <en|de>                     Sprache (Standard: en)
  --max-pages <1-100>                Zu prüfende Seiten (Standard: 5)
  --concurrency <1-8>                Parallele Anfragen (Standard: 2)
  --timeout <Sekunden>               Pro Anfrage (Standard: 10)
  --fail-under <0-100>               Exit-Code 3, wenn der Score niedriger ist oder fehlt
  --allow-private-network            Loopback- und private Adressen erlauben, für lokale Entwicklungsseiten
  --quiet                            Kein Fortschritt auf der Fehlerausgabe

Optionen für serve
  --port <Zahl>                      Port (Standard: 4310)
  --host <Adresse>                   Adresse, auf der gelauscht wird (Standard: 127.0.0.1)
  --allowed-host <Name>              Akzeptierter Host-Header, mehrfach möglich

Allgemein
  --help, --version

Exit-Codes: 0 Erfolg, 1 Fehler, 2 falscher Aufruf, 3 unter --fail-under
`,
};
