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

`verify` prüft Typen, Lint, Unit-Tests, Build, Worker-Paketierung und Browserabläufe. Port 8788 freihalten. Die Tests setzen nur `.wrangler/e2e` zurück. Entwicklungsdaten liegen in `.wrangler/state`.

| Aufgabe | Dateien |
| --- | --- |
| Zeiten und Summen | `src/domain.ts` |
| Ansichten, Eingaben und Druck | `src/main.tsx`, `src/editor.tsx`, `src/protocol.tsx` |
| Anmeldung, Schlüssel und Abgleich | `src/access.tsx`, `src/crypto.ts`, `src/store.ts` |
| API und Datenbank | `worker/index.ts`, `migrations/` |

Nur synthetische Testdaten verwenden. [Prüfplan](ABNAHME.md) · [Veröffentlichung](docs/betrieb.md#updates)
