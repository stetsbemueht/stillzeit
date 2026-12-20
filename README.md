# Stillzeit

Ein gemeinsames Stillprotokoll für zwei Elternteile und ein Baby. Auf einem Handy den Timer starten, auf dem anderen die Seite wechseln oder eine Windel eintragen. Beide sehen nach dem Abgleich dasselbe Protokoll.

Stillzeit läuft als installierbare Web-App auf einer eigenen Cloudflare-Instanz. Die Oberfläche ist deutschsprachig. Die App dokumentiert Beobachtungen und gibt keine medizinischen Empfehlungen.

<p align="center">
  <img src="docs/ansichten/stilltimer.png" width="30%" alt="Stilltimer mit Seitenwechsel, Pause und aktiver Dauer">
  <img src="docs/ansichten/protokoll.png" width="30%" alt="Protokoll mit zwei Gewichtsmessungen und laufendem Timer">
  <img src="docs/ansichten/nachtmodus.png" width="30%" alt="Startseite im Nachtmodus">
</p>

*Die Abbildungen zeigen ausschließlich synthetische Testdaten.*

## Wo anfangen?

| Ich möchte … | Anleitung |
| --- | --- |
| eine eigene Instanz aufsetzen | [Installation und Cloudflare](docs/installation.md) |
| die App auf beiden Handys einrichten | [Passkeys, Notfallzettel und Freigabe](docs/handbuch.md) |
| Einträge nachtragen, korrigieren oder drucken | [Im Alltag](docs/handbuch.md#im-alltag) |
| ein Handy ersetzen oder eine Sicherung einspielen | [Betrieb und Wiederherstellung](docs/betrieb.md) |
| die App weiterentwickeln oder testen | [Entwicklung](CONTRIBUTING.md) · [Prüfplan](ABNAHME.md) |
| wissen, was der Server sieht | [Schutzgrenzen](TECHNIK.md) · [Sicherheitshinweise](SECURITY.md) |

## Was die App kann

- **Jetzt** zeigt die letzte Stillseite und den laufenden Timer. Seitenwechsel und Pausen gehören zu einer Mahlzeit. Nach **zehn aktiven Minuten** speichert die App automatisch. Die Dauer lässt sich nachträglich korrigieren.
- **Protokoll** öffnet den heutigen Kalendertag. Die letzten sieben Tage, die letzten 24 Stunden und bei festgelegter Bezugszeit fortlaufende Tagesbögen sind auswählbar. Gewichte, Zufütterung, Windeln, Pumpmengen und Notizen ergänzen die Stillzeiten.
- **Unterwegs** speichert ein freigegebenes Gerät Änderungen lokal verschlüsselt. Nach der Rückkehr ins Netz gleicht die App beide Handys ab. Bei widersprüchlichen Änderungen kann man die Fassungen prüfen.
- **Druck und Sicherung** haben unterschiedliche Zwecke. Der A4-Ausdruck ist lesbar. Die verschlüsselte `.stillzeit`-Datei dient zusammen mit dem passenden Notfallschlüssel der Wiederherstellung.

> [!IMPORTANT]
> Die beiden Elternteile benötigen je einen eigenen Passkey. Für die Inhalte braucht das Gerät zusätzlich den Protokollschlüssel. Den Notfallzettel bei der ersten Einrichtung sichern und getrennt von der Sicherungsdatei aufbewahren. Ohne entsperrbares Gerät oder passenden Notfallschlüssel können verschlüsselte Daten dauerhaft verloren sein.

## Lokal ausprobieren

Getestet mit Node.js 26.13.1 und npm 11. Die Befehle laufen im Projektordner. In PowerShell bei Bedarf `npm.cmd` und `npx.cmd` verwenden.

```sh
git clone https://github.com/stetsbemueht/stillzeit.git
cd stillzeit
npm ci
npm run migrate
npm run dev
```

[localhost:8787](http://localhost:8787) öffnen. Für den ersten Passkey in einem zweiten, privaten Terminal im Projektordner ausführen und den Code in der App unter **Zugang einrichten** verwenden.

```sh
npm run invite -- --slot A --local
```

Die lokale Testinstanz benötigt kein Cloudflare-Konto. Für zwei echte Handys die [eigene HTTPS-Instanz einrichten](docs/installation.md). Ein GitHub-Checkout enthält weder Produktionskonfiguration noch Zugänge oder bestehende Einträge.

## Technischer Überblick

| Bereich | Umsetzung |
| --- | --- |
| Oberfläche | React, TypeScript, Vite, installierbare PWA |
| Lokaler Speicher | IndexedDB für verschlüsselte Änderungen, Service Worker für geprüfte App-Dateien |
| Anmeldung | WebAuthn-Passkeys mit zwei festen Zugängen A und B |
| Datenabgleich | Cloudflare Worker und D1, clientseitig verschlüsselte Datensätze |
| Tests | Vitest und Playwright mit zwei Browserprofilen und virtuellen Passkeys |

Die Installation ist für ein einzelnes Elternpaar ausgelegt. Jede weitere Familie benötigt eine getrennte Instanz. Das Repository stellt den Quellcode bereit. Es gibt keine automatische Veröffentlichung auf Cloudflare.
