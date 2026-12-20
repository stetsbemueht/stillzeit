# Entwicklung und Tests

[Übersicht](README.md) · [Prüfplan](ABNAHME.md) · [Technik](TECHNIK.md) · [Sicherheit](SECURITY.md)

## Entwicklungsumgebung

Mit Node.js 26.13.1 und npm 11 getestet. Die Browserprüfungen lesen die lokale SQLite-Datei über `node:sqlite`. Auf Windows bei eingeschränkter Ausführung von PowerShell-Skripten `npm.cmd` und `npx.cmd` verwenden.

```sh
npm ci
npx playwright install chromium --only-shell
npm run verify
```

Der vollständige Lauf prüft Typen und Lint-Regeln, führt die Unit-Tests aus, baut die App, prüft die Worker-Paketierung und führt die Browserprüfungen aus. Für diese Schritte werden keine produktiven Zugangsdaten benötigt.

| Befehl | Aufgabe |
| --- | --- |
| `npm run migrate` | Lokale Entwicklungsdatenbank initialisieren |
| `npm run dev` | Frontend bauen und Worker auf localhost:8787 starten |
| `npm run check` / `npm run lint` | TypeScript und ESLint prüfen |
| `npm test` | Vitest-Tests für Fachlogik und Datenformate |
| `npm run build` | App-Dateien, Installationssymbole und Service Worker in `dist/` erzeugen |
| `npm run dry` | Mit den Platzhaltern aus `wrangler.jsonc` paketieren, ohne zu veröffentlichen |
| `npm run e2e` | Zuvor gebaute App in Chromium gegen die lokale Test-D1 prüfen |
| `npm run check:live` | Separater Test der konfigurierten Cloudflare-Instanz mit Netzwerkzugriff |

Nach Frontend-Änderungen den lokalen Server neu starten, damit Vite und das Cache-Skript erneut laufen. Für zwei Testzugänge getrennte Browserprofile verwenden. Einladungen im interaktiven Terminal erzeugen, wie in der [Installation](docs/installation.md) beschrieben.

## Orientierung im Code

| Pfad | Zuständigkeit |
| --- | --- |
| `src/domain.ts` | Einträge, Timer, Zeiträume und Summen |
| `src/main.tsx`, `editor.tsx`, `protocol.tsx` | Navigation, Erfassung, Korrekturen und Druck |
| `src/access.tsx`, `src/crypto.ts` | Anmeldung, Gerätefreigabe, Schlüssel und Datenhüllen |
| `src/store.ts`, `src/wire.ts` | Lokaler Bestand, Warteschlange, Synchronisation und Kodierung |
| `worker/index.ts`, `migrations/` | HTTP-API, Berechtigungen und D1-Schema |
| `public/`, `scripts/cache.mjs` | Manifest, Header, Symbole und Offline-Installation |
| `scripts/invite.mjs` | Einladung und bestätigter Widerruf eines Zugangs |
| `tests/` | Fachlogik, Anmeldung und Ablauf mit zwei Geräten |

## Reproduzierbare Tests

- Port 8788 muss frei sein. Playwright startet einen eigenen Worker über `scripts/test-server.mjs`. Ein vorhandener Server wird nicht mitbenutzt.
- Die Tests ändern und löschen Daten in `.wrangler/e2e`. Dort ausschließlich Testdaten verwenden. Die Entwicklung verwendet `.wrangler/state`. Bei einem Wrangler-Update den SQLite-Pfad in beiden Browser-Testdateien prüfen.
- Der Testlauf arbeitet mit virtuellen Passkeys. Bei fehlendem Chromium die Installation aus dem ersten Abschnitt wiederholen. Einzelnen Ablauf nach dem Build mit `npm run e2e -- --grep "Gewicht und Stilltimer"` starten.
- Erwartete Ablehnungen wie 401, 403 und 409 werden in Negativtests ausgegeben. Maßgeblich sind Testergebnis und Exit-Code.
- Screenshots und PDF-Ausgaben liegen in `test-results/`. Die drei Abbildungen unter `docs/ansichten/` stammen aus den Tests `auto-stop.png`, `weight-rows.png` und `night.png`. Vor einer Aktualisierung jedes Bild einzeln auf private Inhalte prüfen.

## Vor dem Commit

1. Für Änderungen an Zeitlogik, Offline-Verhalten oder Anmeldung einen reproduzierbaren Test ergänzen. Schemaänderungen als neue Migration anlegen.
2. `npm run verify` ausführen und bei Änderungen an der Oberfläche die betroffenen Mobil- und Druckansichten kontrollieren.
3. `git diff --cached --check` und `git diff --cached --stat` prüfen. Private Konfiguration, Datenbanken, echte QR-Codes, Sicherungen und Testausgaben bleiben lokal.
4. Bei sichtbaren Änderungen Handbuch und Prüfplan aktualisieren. Nur synthetische Beispiele in Fehlerberichten verwenden.

Eine Veröffentlichung ist ein eigener, manueller [Betriebsschritt](docs/betrieb.md#updates).
