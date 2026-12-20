# Lokal entwickeln

Mit Node.js 26 und npm 11 im Projektordner starten.

```sh
npm ci
npm run migrate
npm run dev
```

[localhost:8787](http://localhost:8787) öffnen. In einem zweiten privaten Terminal die Einladung erzeugen und unter „Zugang einrichten“ verwenden.

```sh
npm run invite -- --slot A --local
```

Für B ein zweites Browserprofil und `--slot B` verwenden. Nach Frontend-Änderungen den Server neu starten.

## Vor dem Commit

```sh
npx playwright install chromium --only-shell
npm run verify
git diff --cached --check
```

`verify` prüft Typen, Lint, Unit-Tests, Build, Worker-Paketierung, SBOM und Browserabläufe. Port 8788 freihalten. Die Tests setzen nur `.wrangler/e2e` zurück. Entwicklungsdaten liegen in `.wrangler/state`.

| Aufgabe | Dateien |
| --- | --- |
| Zeiten und Summen | `src/domain.ts` |
| Ansichten, Eingaben und Druck | `src/main.tsx`, `src/editor.tsx`, `src/protocol.tsx` |
| Anmeldung, Schlüssel und Abgleich | `src/access.tsx`, `src/crypto.ts`, `src/store.ts` |
| API und Datenbank | `worker/index.ts`, `migrations/` |

Nur synthetische Testdaten verwenden. [Prüfplan](ABNAHME.md) · [Veröffentlichung](docs/betrieb.md#updates)

## GitHub und Releases

GitHub Actions prüft Pull Requests und Änderungen auf `main`. Dependabot schlägt wöchentlich Updates für npm und GitHub Actions vor. Sicherheitsupdates werden separat vorgeschlagen.

1. Version mit `npm version patch --no-git-tag-version` erhöhen und [Changelog](CHANGELOG.md) ergänzen.
2. Änderungen auf `main` übernehmen und die Tests abwarten.
3. Ein GitHub-Release mit passendem Tag wie `v0.1.0` veröffentlichen. Die Aktion hängt die CycloneDX-SBOM und die Lizenzübersicht an.

`npm run sbom` erzeugt beide Dateien lokal in `release/`. Grundlage ist die vollständige npm-Lockdatei inklusive Testwerkzeugen und optionalen Paketen. Ein GitHub-Release ändert die Cloudflare-Installation nicht.
