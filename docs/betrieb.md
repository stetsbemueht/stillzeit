# Betrieb und Wiederherstellung

[Übersicht](../README.md) · [Installation](installation.md) · [Handbuch](handbuch.md) · [Technische Grenzen](../TECHNIK.md)

## Welche Maßnahme passt?

| Situation | Vorgehen |
| --- | --- |
| App auf einem neuen Handy, Passkey noch vorhanden | Anmelden, dann von einem entsperrten Gerät freigeben lassen. |
| Passkey verloren, anderer Zugang funktioniert | Nur den betroffenen Zugang widerrufen, neu registrieren und erneut freigeben. |
| Beide Handys verloren, Datenbank vorhanden | Beide Zugänge wiederherstellen und mit dem aktuellen Notfallschlüssel auf dem ersten Gerät entschlüsseln. |
| Vollständiger Datenverlust auf dem Server | Eine vorhandene Sicherung mit dem dazugehörigen Notfallschlüssel in eine leere Instanz importieren. |
| Notfallzettel fehlt, ein Gerät ist noch entsperrbar | Vor dem Abmelden abgleichen, Schlüsselwechsel durchführen, neuen Notfallzettel sichern und eine neue Sicherung erstellen. |
| Kein entsperrbares Gerät und kein passender Notfallschlüssel | Ein Zurücksetzen der Zugänge kann die Inhalte nicht entschlüsseln. Vorhandene Daten und Sicherungen aufbewahren. |

## Sicherung erstellen

1. Beide Handys online öffnen. Den Abgleich abwarten und Konflikte lösen. Auf dem exportierenden Gerät unter **Mehr → Datenschutz und Sicherung** die Zahl offener Änderungen kontrollieren.
2. **Verschlüsselte Sicherung erstellen** antippen. Die Datei endet auf `.stillzeit`. Der Dateiname nennt die Schlüsselgeneration. Der Zusatz `-offen` weist auf ausstehende Änderungen hin. Änderungen, die ausschließlich auf dem anderen Gerät liegen, fehlen in dieser Datei.
3. Datei und zugehörigen Notfallzettel getrennt aufbewahren. Den passenden Schlüssel für jede aufbewahrte Generation behalten. Nach jedem Schlüsselwechsel erneut sichern.
4. Eine Wiederherstellung mit Testdaten auf einem isolierten, leeren Ziel erproben. Ein Ausdruck oder PDF ersetzt keine importierbare Sicherung.

## Aus einer Datei wiederherstellen

Für den Import ein **neues, leeres Protokoll** mit eigener Notfallkopie einrichten. Vor dem Import weder Einträge anlegen noch Einstellungen speichern. Zugang und Schlüssel des Ziels bleiben erhalten.

1. Im Datenschutzbereich **Sicherung in leeres Protokoll einlesen** öffnen.
2. Die Datei auswählen und den **damaligen Notfallschlüssel der Datei** eingeben.
3. „Lokal prüfen“ wählen. Generation, Anzahl der Datensätze und offene Änderungen prüfen.
4. „Import bestätigen“ wählen und den Passkey bestätigen. Der Import verschlüsselt die Inhalte unter dem Zielschlüssel. Alte Passkeys und Sitzungen werden nicht übertragen.
5. Die übernommenen Tage, Summen und Messwerte mit dem erwarteten Stand vergleichen. Das zweite Gerät verbinden und anschließend eine neue Sicherung erstellen.

## Gerätewechsel und Widerruf

Ein neues Handy mit synchronisiertem Passkey kann sich direkt anmelden. Zum Lesen ist zusätzlich die Freigabe vom verbliebenen entsperrten Gerät oder der aktuelle Notfallschlüssel nötig. Ein Wechsel des Hosts erfordert neue Passkeys, eine neue lokale Freigabe und vorab eine unabhängige Sicherung.

**Bei Verlust des Geräts oder Passkeys** den betroffenen Zugang im privaten Terminal zurücksetzen. Vorher mit `npx.cmd wrangler whoami` das Konto und in `wrangler.production.jsonc` die Zielinstanz prüfen. Beispiel für Elternteil B.

```powershell
npm.cmd run reset -- --slot B --remote
```

Der Befehl fordert die Eingabe `RESET B`. Er widerruft den bisherigen Passkey, Sitzungen und Gerätefreigaben von B und gibt eine neue 15-Minuten-Einladung aus. A behält seinen Passkey und seine Sitzungen. Noch laufende Anmeldeversuche müssen gegebenenfalls neu gestartet werden. Einträge bleiben erhalten. Für A jeweils A statt B verwenden. Für eine lokale Probe `--local` statt `--remote` einsetzen.

Nach der Registrierung [das Gerät erneut freigeben](handbuch.md#handy-b-verbinden). Sind beide Geräte verloren, beide Zugänge einzeln erneuern. Auf dem ersten Ersatzgerät den aktuellen Notfallschlüssel unter „Freigabe erforderlich“ eingeben und „Wiederherstellen“ wählen. Anschließend das zweite Gerät verbinden.

„Abmelden“ entfernt lokale Schlüssel und private Daten und widerruft die aktuelle Sitzung. Offene Änderungen vorher abgleichen oder sichern. Offline bleibt der Widerruf markiert. Nach Netzrückkehr die App erneut öffnen und den Widerruf abschließen. „Dieses Gerät zurücksetzen“ entfernt zusätzlich die lokalen Darstellungseinstellungen. Beide Aktionen lassen das gemeinsame Protokoll bestehen.

## Schlüsselwechsel

Bei einem verlorenen Gerät den verbliebenen Bestand abgleichen, Konflikte lösen und eine Sicherung anlegen. Unter Datenschutz „Schlüssel wechseln“ auswählen. Neuen Notfallschlüssel separat sichern und den Wechsel mit Passkey bestätigen. Der Bestand wird lokal neu verschlüsselt. Bei konkurrierenden Serveränderungen erneut abgleichen und neu beginnen. Die übrigen Geräte benötigen die neue Generation. Vor einer erneuten Freigabe auf einem alten Gerät offene Änderungen unter dem bisherigen Schlüssel sichern. Die App führt unterschiedliche Generationen nicht automatisch zusammen. Bei Bedarf die alte Sicherung separat in einem leeren Ziel öffnen und einzelne fehlende Werte bewusst nachtragen. Bereits kopierte Daten und Schlüssel lassen sich nicht fernlöschen.

## Updates

Ein Push zu GitHub ändert die laufende App nicht. Die folgenden Schritte sind für die Person mit Cloudflare-Zugriff bestimmt. Vor Änderungen eine aktuelle Sicherung erstellen. Lokale Änderungen am Quellcode zuerst prüfen und die zuletzt funktionierende Worker-Version notieren.

```powershell
git status --short
git pull --ff-only
npm.cmd ci
npx.cmd playwright install chromium --only-shell
npm.cmd run verify
npx.cmd wrangler whoami
npx.cmd wrangler d1 migrations list stillzeit --remote -c wrangler.production.jsonc
```

Nur bei ausstehenden Migrationen deren Inhalt und die Kompatibilität zum bisherigen Worker prüfen. Erforderliche Migrationen anschließend mit `npx.cmd wrangler d1 migrations apply stillzeit --remote -c wrangler.production.jsonc` ausführen. Die vorhandene Konfiguration beibehalten.

```powershell
npx.cmd wrangler deploy --dry-run -c wrangler.production.jsonc
npx.cmd wrangler deploy -c wrangler.production.jsonc
npm.cmd run check:live
```

Jeden Schritt nur nach erfolgreichem Abschluss des vorherigen ausführen. Nach dem Update auf beiden Handys die neue Version laden und den Abgleich prüfen. Bei einem Fehler zunächst Worker-Version und Datenbankschema vergleichen. Eine Rückkehr zur vorherigen Anwendungsversion setzt die Datenbank nicht zurück.

## Sonderfall einer D1-Zeitwiederherstellung

> [!CAUTION]
> Nur für eine bereits aus einem früheren Stand wiederhergestellte, gesperrte Datenbank. Die folgende Bereinigung widerruft **alle** Zugänge und Sitzungen. Sie gehört weder zur Installation noch zu einem normalen Gerätewechsel.

Vor einer D1-Zeitwiederherstellung den Workerzugriff vollständig sperren und aktive Geräte offline halten. Die Datenbank kann alte Berechtigungen zurückbringen. Nach Wiederherstellung noch während der Sperre folgenden Befehl im richtigen Konto ausführen.

```powershell
npx.cmd wrangler d1 execute stillzeit --remote -c wrangler.production.jsonc --command "DELETE FROM sessions; DELETE FROM challenges; DELETE FROM transfers; DELETE FROM stage; UPDATE slots SET invite=NULL,until=NULL,cred=NULL,pub=NULL,counter=0;"
```

Slot-IDs, Protokoll-ID, Generation, Cursor, letzten bestätigten Stand und aktuelle Berechtigung beider Eltern separat prüfen. Bei unklarer Generation oder Rückschritt nicht einfach die alten Geräte synchronisieren. Eine geprüfte Sicherung in ein frisches Ziel übernehmen. Erst nach Prüfung neue Zugänge ausgeben und den Abgleich wieder freigeben. Ein Widerruf macht schon heruntergeladene Kopien nicht unlesbar.
