# Stillzeit

Ein gemeinsames Stillprotokoll für zwei Elternteile. Auf einem Handy starten, auf dem anderen fortsetzen. Die App speichert nach **zehn aktiven Minuten** automatisch und gleicht Offline-Einträge verschlüsselt ab.

**[Auf beiden Handys einrichten](docs/handbuch.md)** · **[Selbst auf Cloudflare installieren](docs/installation.md)**

<p align="center">
  <img src="docs/ansichten/stilltimer.png" width="30%" alt="Stilltimer mit Seitenwechsel, Pause und aktiver Dauer">
  <img src="docs/ansichten/protokoll.png" width="30%" alt="Protokoll mit zwei Gewichtsmessungen und laufendem Timer">
  <img src="docs/ansichten/nachtmodus.png" width="30%" alt="Startseite im Nachtmodus">
</p>

*Stilltimer, Gewicht und Nachtmodus mit Beispieldaten.*

Das Tagesprotokoll erfasst auch Windeln, Zufütterung und Pumpmengen. Wochenansicht und A4-Druck sind verfügbar.

> **Notfallzettel aufbewahren.** Ohne entsperrbares Handy oder passenden Schlüssel können die Daten dauerhaft verloren sein.

## Technologien

| Bereich | Werkzeuge |
| --- | --- |
| Oberfläche | React, TypeScript, Vite, Lucide |
| Server und Datenbank | Cloudflare Workers und D1 |
| Anmeldung und Verschlüsselung | SimpleWebAuthn, Web Crypto mit AES-GCM und HKDF |
| Offline und Eingaben | IndexedDB, Service Worker, Luxon, Zod, jsQR, qrcode |
| Tests | Vitest, Playwright, GitHub Actions |

[SBOM und Lizenzen je Release](https://github.com/stetsbemueht/stillzeit/releases) · [Änderungen](CHANGELOG.md)

[Sicherung und Gerätewechsel](docs/betrieb.md) · [Datenschutz](SECURITY.md) · [Entwicklung](CONTRIBUTING.md) · [Technik](TECHNIK.md)
