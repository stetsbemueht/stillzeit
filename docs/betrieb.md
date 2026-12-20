# Sicherung und Gerätewechsel

## Sicherung

1. Beide Handys abgleichen und Konflikte lösen.
2. **Mehr → Datenschutz und Sicherung → Verschlüsselte Sicherung erstellen**.
3. Die `.stillzeit`-Datei und den Notfallzettel derselben Schlüsselgeneration getrennt aufbewahren. Nach jedem Schlüsselwechsel erneut sichern.

Ein PDF enthält lesbare Daten und lässt sich nicht importieren. Der Dateizusatz `-offen` kennzeichnet noch ausstehende Änderungen.

## Wiederherstellung

| Situation | Vorgehen |
| --- | --- |
| Neues Handy, Passkey vorhanden | Anmelden und vom entsperrten Handy [freigeben](handbuch.md#handy-b). |
| Beide Handys verloren, Datenbank vorhanden | Zugänge einzeln erneuern. Auf dem ersten Handy den aktuellen Notfallschlüssel eingeben, „Wiederherstellen“ wählen und das zweite Handy verbinden. |
| Datenbank verloren | In einem neuen **leeren** Protokoll vor dem ersten Eintrag oder Speichern von Einstellungen „Sicherung in leeres Protokoll einlesen“ wählen. Datei und damaligen Schlüssel lokal prüfen, dann Import bestätigen. |
| Notfallzettel verloren | Solange ein Handy entsperrbar ist, Schlüssel wechseln und neu sichern. Ohne entsperrbares Gerät oder passenden Schlüssel sind die Inhalte nicht wiederherstellbar. |

## Zugang widerrufen

Nur bei Verlust oder nötiger Neuregistrierung. Zielkonto prüfen. Beispiel für B im privaten Terminal.

```sh
npm run reset -- --slot B --remote
```

**`RESET B` widerruft den Passkey und alle Sitzungen von B.** Der Befehl erzeugt eine neue Einladung. A und die gemeinsamen Einträge bleiben erhalten. Vorhandene Offline-Kopien lassen sich nicht fernlöschen.

## Schlüsselwechsel

Verlorenen Zugang zuerst sperren. Verbliebene Geräte abgleichen und sichern. Unter „Datenschutz und Sicherung“ den Schlüssel wechseln, neuen Notfallzettel sichern und andere Geräte erneut verbinden. Alte Sicherungen benötigen ihren damaligen Schlüssel.

## Updates

Ein GitHub-Push aktualisiert die App nicht automatisch. Vorher sichern und die bestehende Produktionskonfiguration behalten.

```sh
git pull --ff-only
npm ci
npx playwright install chromium --only-shell
npm run verify
npx wrangler whoami
npx wrangler d1 migrations list stillzeit --remote -c wrangler.production.jsonc
```

Ausstehende Migrationen vorab prüfen und bei Bedarf [anwenden](installation.md#veröffentlichen). Danach veröffentlichen.

```sh
npx wrangler deploy -c wrangler.production.jsonc
npm run check:live
```

<details>
<summary>Sonderfall einer D1-Zeitwiederherstellung</summary>

**Nur nach Wiederherstellung einer gesperrten D1-Datenbank.** Der Befehl widerruft beide Zugänge und alle Sitzungen.

Vor einer D1-Zeitwiederherstellung den Workerzugriff vollständig sperren und aktive Geräte offline halten. Die Datenbank kann alte Berechtigungen zurückbringen. Nach Wiederherstellung noch während der Sperre folgenden Befehl im richtigen Konto ausführen.

```powershell
npx.cmd wrangler d1 execute stillzeit --remote -c wrangler.production.jsonc --command "DELETE FROM sessions; DELETE FROM challenges; DELETE FROM transfers; DELETE FROM stage; UPDATE slots SET invite=NULL,until=NULL,cred=NULL,pub=NULL,counter=0;"
```

Slot-IDs, Protokoll-ID, Generation, Cursor, letzten bestätigten Stand und aktuelle Berechtigung beider Eltern separat prüfen. Bei unklarer Generation oder Rückschritt nicht einfach die alten Geräte synchronisieren. Eine geprüfte Sicherung in ein frisches Ziel übernehmen. Erst nach Prüfung neue Zugänge ausgeben und den Abgleich wieder freigeben. Ein Widerruf macht schon heruntergeladene Kopien nicht unlesbar.
</details>
