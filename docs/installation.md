# Stillzeit installieren

**App schon eingerichtet?** Direkt zu [Handys verbinden](handbuch.md) oder [Updates](betrieb.md#updates). Die vorhandene Datenbank und Konfiguration behalten.

## Vorbereitung

Git, Node.js 26 und npm 11 installieren. In PowerShell bei Bedarf `npm.cmd` und `npx.cmd` verwenden.

```sh
git clone https://github.com/stetsbemueht/stillzeit.git
cd stillzeit
npm ci
npx playwright install chromium --only-shell
npm run verify
```

[Lokaler Test ohne Cloudflare](../CONTRIBUTING.md) · Für zwei Handys mit dem nächsten Schritt fortfahren.

## Cloudflare einrichten

Im Konto eine workers.dev-Subdomain einrichten. Zielkonto prüfen und für die **Neuinstallation** eine D1-Datenbank erstellen.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 create stillzeit --jurisdiction=eu
```

`wrangler.jsonc` als `wrangler.production.jsonc` kopieren. Nur die Kopie ändern und privat aufbewahren. Gültiges JSON ohne Kommentare verwenden.

| Feld | Eintragen |
| --- | --- |
| `d1_databases[0].database_id` | UUID der neuen Datenbank |
| `vars.ORIGIN` | `https://stillzeit.beispiel.workers.dev` |
| `vars.RP` | `stillzeit.beispiel.workers.dev` |

`beispiel` durch die eigene Subdomain ersetzen. Worker-Name `stillzeit` und Bindung `DB` beibehalten. Bei mehreren Konten die passende Konto-ID über `CLOUDFLARE_ACCOUNT_ID` setzen.

## Veröffentlichen

```sh
npx wrangler d1 migrations apply stillzeit --remote -c wrangler.production.jsonc
npx wrangler deploy --dry-run -c wrangler.production.jsonc
```

Zielkonto und Datenbank prüfen. Ein bestehender gleichnamiger Worker würde aktualisiert.

```sh
npx wrangler deploy -c wrangler.production.jsonc
npm run check:live
```

## Einladungen

In einem privaten Terminal **zuerst A einrichten**, danach den zweiten Befehl für B ausführen.

```sh
npm run invite -- --slot A --remote
npm run invite -- --slot B --remote
```

Jeder Code gilt einmal für 15 Minuten. Ein neuer Code ersetzt den vorherigen ungenutzten Code desselben Zugangs. Terminal danach schließen.

**[Weiter zur Einrichtung beider Handys](handbuch.md)**
