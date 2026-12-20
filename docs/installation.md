# Installation

[Übersicht](../README.md) · [Handys einrichten](handbuch.md) · [Bestehende Instanz aktualisieren](betrieb.md#updates)

Für die Bedienung auf dem Handy genügt die Adresse der eingerichteten App. Diese Anleitung richtet sich an die Person, die Stillzeit betreibt. Ein GitHub-Repository allein führt den Worker und die Datenbank nicht aus.

## 1. Projekt vorbereiten

Du brauchst Git, Node.js mit npm und ein privates Terminal. Die folgenden Beispiele verwenden PowerShell, Node.js 26.13.1 und npm 11. Die Werkzeuge Wrangler und Playwright werden aus dem Projekt installiert. Unter macOS oder Linux `npm` und `npx` anstelle von `npm.cmd` und `npx.cmd` verwenden.

```powershell
git clone https://github.com/stetsbemueht/stillzeit.git
Set-Location stillzeit
npm.cmd ci
npx.cmd playwright install chromium --only-shell
npm.cmd run verify
```

Der Testlauf benötigt einen freien Port 8788. Er verwendet synthetische Daten, virtuelle Passkeys und eine separate Testdatenbank. Der enthaltene Dry-Run veröffentlicht nichts. [Details zu Tests und Fehlern](../CONTRIBUTING.md).

## 2. Betriebsart wählen

| Zweck | Konfiguration | Adresse | Datenbank |
| --- | --- | --- | --- |
| Lokaler Versuch | `local.jsonc` | `http://localhost:8787` | `.wrangler/state` |
| Automatisierte Tests | `local.jsonc` mit eigener Testadresse | `http://localhost:8788` | `.wrangler/e2e`, wird zurückgesetzt |
| Eigene Installation | `wrangler.production.jsonc` | `https://stillzeit.<subdomain>.workers.dev` | eigene Cloudflare D1 |

### Lokaler Versuch

```powershell
npm.cmd run migrate
npm.cmd run dev
```

[http://localhost:8787](http://localhost:8787) öffnen. Genau diesen Host verwenden, da die App den Ursprung der Anmeldung prüft. In einem zweiten Terminal im Projektordner eine Einladung erzeugen.

```powershell
npm.cmd run invite -- --slot A --local
```

[Elternteil A einrichten](handbuch.md). Für B den Befehl mit `--slot B` in einem privaten Terminal ausführen und ein zweites Browserprofil verwenden. Nur Beispieldaten verwenden. Beim Wechsel zur produktiven Installation werden lokale Daten und Passkeys nicht übertragen.

### Eigene Installation für zwei Handys

> [!WARNING]
> Nur für eine neue Instanz durchführen. Für eine bereits eingerichtete App die bisherige Datenbank, Adresse und lokale Konfiguration behalten. Bei einem neuen Checkout die vorhandene Konfiguration außerhalb von Git wiederherstellen und mit [Updates](betrieb.md#updates) fortfahren.

Du brauchst ein Cloudflare-Konto, eine eingerichtete workers.dev-Subdomain und die Berechtigung, Worker, statische Dateien und D1 zu verwalten. Sichere den Zugang zum Betreiberkonto und dessen Wiederherstellungswege. Prüfe vorab die [Worker-Limits](https://developers.cloudflare.com/workers/platform/limits/) und [D1-Kosten](https://developers.cloudflare.com/d1/platform/pricing/).

## 3. Konto auswählen und Datenbank anlegen

```powershell
npx.cmd wrangler login
npx.cmd wrangler whoami
```

Prüfe das Zielkonto. Bei mehreren Konten die passende Konto-ID für alle weiteren Befehle in der aktuellen Sitzung festlegen.

```powershell
$env:CLOUDFLARE_ACCOUNT_ID = "DEINE_KONTO_ID"
```

Erst nach Prüfung des Kontos die Datenbank erstellen. Die [EU-Jurisdiktion](https://developers.cloudflare.com/d1/configuration/data-location/) bezieht sich auf D1. Daraus folgt keine Zusage über den Verarbeitungsort aller Worker-Anfragen.

```powershell
npx.cmd wrangler d1 create stillzeit --jurisdiction=eu
```

Die zurückgegebene Datenbank-ID aufbewahren. Falls Wrangler anbietet, die Projektkonfiguration automatisch zu ändern, die manuelle Einrichtung wählen. Die versionierte Vorlage bleibt frei von echten Kennungen.

## 4. Produktionskonfiguration erstellen

```powershell
if (Test-Path -LiteralPath wrangler.production.jsonc) {
  throw "Vorhandene Konfiguration prüfen und beibehalten."
}
Copy-Item -LiteralPath wrangler.jsonc -Destination wrangler.production.jsonc
```

Unter macOS oder Linux genügt `cp -n wrangler.jsonc wrangler.production.jsonc`. Ändere ausschließlich die Kopie. Die Datei trotz ihrer Endung als gültiges JSON ohne Kommentare speichern, damit auch die Live-Prüfung sie lesen kann.

| Feld | Wert oder Beispiel |
| --- | --- |
| `name` | `stillzeit` beibehalten |
| `vars.ORIGIN` | `https://stillzeit.beispiel.workers.dev` ohne abschließenden Schrägstrich |
| `vars.RP` | `stillzeit.beispiel.workers.dev` ohne Protokoll und Pfad |
| `vars.DAYS` | `"30"` für die Sitzungsdauer auf bestätigten Privatgeräten, zulässig sind 1 bis 30 Tage |
| `d1_databases[0].database_id` | Die UUID aus Schritt 3 anstelle der Platzhalter-ID |
| `d1_databases[0].binding` und `database_name` | `DB` und `stillzeit` beibehalten |

Ersetze beide Vorkommen von `CHANGE_ME` durch die Subdomain des Kontos. Der Worker prüft die Adressform in `worker/index.ts`. Eigene Domains und andere Worker-Namen erfordern Änderungen im Quellcode. Die Datei ist von Git ausgeschlossen. Eine private Kopie für den nächsten Rechner aufbewahren.

## 5. Migration prüfen und veröffentlichen

```powershell
npx.cmd wrangler d1 migrations apply stillzeit --remote -c wrangler.production.jsonc
npm.cmd run build
npx.cmd wrangler deploy --dry-run -c wrangler.production.jsonc
```

Kontrolliere Datenbankbindung, Worker-Name, ORIGIN und RP. Falls im Konto schon ein Worker namens `stillzeit` besteht, zuerst seine Zuordnung klären. Der folgende Befehl veröffentlicht auf dem angegebenen Ziel.

```powershell
npx.cmd wrangler deploy -c wrangler.production.jsonc
npm.cmd run check:live
```

Die Live-Prüfung ruft die öffentliche Anmeldeseite auf, prüft die Zugriffssperre ohne Sitzung, startet eine Anmeldeanfrage und testet den Offline-Start. Sie registriert keinen Passkey. Bei einem Fehler App-Adresse und Konfiguration vergleichen. Automatische Änderungen an ausgeliefertem HTML oder JavaScript können die Dateiprüfung des Service Workers verhindern.

## 6. Elternteile einladen

Die folgenden Befehle einzeln im privaten, interaktiven Terminal starten. Die Codes sind 15 Minuten gültig. Zuerst A vollständig einrichten.

```powershell
npm.cmd run invite -- --slot A --remote
```

Für den zweiten Zugang erst dann eine Einladung ausstellen, wenn das zweite Handy bereit ist.

```powershell
npm.cmd run invite -- --slot B --remote
```

Die Ausgabe enthält einen QR-Code und die gleichen Daten als Text. Terminal nach Verwendung schließen. Codes weder in Dateien umleiten noch teilen. Jede Neuausgabe entwertet den vorherigen ungenutzten Code dieses Zugangs. Bei einem bereits registrierten Zugang zuerst die [Hinweise zum Gerätewechsel](betrieb.md) lesen.

**Weiter mit [Einrichtung auf beiden Handys](handbuch.md).** Anschließend den [Prüfplan](../ABNAHME.md) für die verwendeten Geräte durchgehen.
