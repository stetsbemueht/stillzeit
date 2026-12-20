# Prüfplan für Stillzeit

## Automatisierte Prüfungen

Im Projektordner nach der [Testeinrichtung](CONTRIBUTING.md) `npm run verify` ausführen. Der Browserlauf verwendet einen isolierten Wrangler mit synthetischen Testdaten, Chromium und virtuelle CTAP2-Authentifikatoren.

| Bereich | Lokale Kontrolle |
| --- | --- |
| Fachlogik | Gemeinsame Zeile, 2 Mahlzeiten, 20 ml, 1× Stuhl, 2× Urin, 2 Windeln, unbekannte Menge gegenüber null, getrenntes Abpumpen |
| Zeit | 12 Minuten links und 7 rechts bei 3 Minuten Pause, Ende während Pause, 07:29/07:30, Sommer- und Winterwechsel, anteilige Minuten |
| Auto-Stopp | Vier Minuten links, zwei Minuten rechts, sechs Minuten Pause und vier weitere Minuten rechts. Wechsel in die Protokollansicht, paralleler Abschluss nach Offline-Neustart, nur ein gespeicherter Eintrag, manuelle Endkorrektur auf elf Minuten |
| Zeitauswahl | Wiederholtes Tippen, Wechsel von 5 auf 10 Minuten um 00:03, Vortag, manuell gewählter Zeitpunkt und Rückkehr zur Originalzeit |
| Neuer Anmeldeversuch | Simulierter WebAuthn-Gerätefehler und abgelehnte Testkennung, getrennte Hinweise, erneute Anmeldung mit frischer Challenge in Chromium |
| Verschlüsselung | Falsche Schlüssel, beschädigter Ciphertext, vertauschte Objekt-ID, Revision, Zweck und Generation. Unterschiedliche QR-Formate und Zielzugänge |
| Anmeldung | Fehlende Konfiguration, abweichender Origin, 401 ohne Sitzung, abgelaufene Einladung, zwei konkurrierende Registrierungen, Challenge-Verbrauch und Ablauf, fehlende Nutzerverifikation, unbekannte Credential-ID, Sitzungscookie, gezielter Widerruf |
| Zwei Profile | Neustart mit offenem Timer, Freigabe per Texteingabe, falscher Empfänger und doppelter Abruf, fehlende PRF-Unterstützung auf A, lokales PRF-Entsperren auf B, Windel und Beenden auf B, sichtbares Ende auf A |
| Abgleich | Offline-Kaltstart, Nachtrag, abgelaufene Sitzung, erneute Anmeldung, wiederholte Übertragung, Konflikt bei Änderung gegen Löschung und konkurrierenden Starts |
| Datenschutz | Stichproben auf synthetischen Notiztext und Schlüssel in Request-Bodies, Browserkonsole, D1-Objekten, IndexedDB und Sicherung. Prüfung der Cache-URLs. Offline-Abmeldung mit nachgeholtem Widerruf |
| Wiederherstellung | Abbruch vor Rotation, erfolgreicher Wechsel, alte Generation gesperrt, Wiederherstellung in frischem Profil, Dateimanipulation ohne Import, alte Datei in leeres neues Ziel, unveränderte Zugangskennungen |
| Tagesansicht | Heutiger Kalendertag nach Öffnen und Neuladen, Vortag über Zurückblättern, manuelle Wochenansicht und Rückkehr zum aktuellen Tag |
| Messungen und Timer | Zwei Messungen und Gewichtsdifferenz, Geburtsgewicht mit und ohne Bezugszeit, laufender und pausierter Timer, Druck mit Gewichtsspalte |
| Darstellung | 360 × 740 Pixel bei Tag und Nacht, Protokollbreite, A4-Vierfachraster mit 17 Zeilen im ersten Zeitraum und zwei Seiten einschließlich Fortsetzung |

Nach dem Test stehen die lokalen Bilder `day.png`, `night.png`, `protocol.png`, `paper.png` und die PDF `bogen.pdf` in `test-results/`. Die Prüfungen sind keine unabhängige Sicherheitsbegutachtung. Sie decken konkrete Abläufe ab. Systemweite Logs, Backups des Betriebssystems und sämtliche Browser-/Authenticator-Kombinationen sind damit nicht erfasst.

## Kontrolle der eigenen Cloudflare-Instanz

Nach der [Installation](docs/installation.md) die D1-Zuordnung und angewendeten Migrationen im Zielkonto kontrollieren. `npm run check:live` prüft die öffentliche Anmeldeseite, CSP, HTTP 401 für geschützte Aufrufe ohne Sitzung, Cache-Control, RP-ID, Challenge, Nutzerverifikation und den erneuten Start der Anmeldeseite ohne Netz. Dabei wird kein Passkey angelegt. Die Prüfung deckt keine angemeldeten Geräte ab.

## Manuell auf realen Geräten und im Betreiberkonto prüfen

Für Widerruf, Rotation, Neuinstallation und Wiederherstellung eine separate Testinstanz mit synthetischen Daten verwenden. Für jeden Lauf Betriebssystem, Browser, Passkey-Anbieter, Installationsart, Ergebnis und Abweichungen notieren. Keine Screenshots von Codes, privaten Einträgen oder Passkey-Dialogen speichern.

- [ ] Ressourcengrenzen überprüfen. Bei falscher RP-ID darf keine Anmeldung gelingen. Den Negativtest nur in einer isolierten Testumgebung durchführen.
- [ ] Auf Android Chrome und iOS Safari installieren. Im Standalone-Fenster starten. Direkten Start im Nachtmodus, Systemwechsel, größere Schrift, Screenreader, Tastatur und sichere Bildschirmränder bei 360 px testen.
- [ ] A per QR-Code registrieren. Auf B Kamerazugriff verweigern und den Textcode verwenden. Vorherigen Code nach Neuausgabe ablehnen. Passkey-Dialog abbrechen, mit neuer Challenge wiederholen. Keine E-Mail-Abfrage.
- [ ] Kamera beendet sich bei Erfolg und Abbruch. Freigabe abbrechen, zwei Minuten abwarten, alten Code zurückweisen. Neue Freigabe per Kamera und alternativ per Text testen. Beide QR-Arten absichtlich vertauschen.
- [ ] PRF je Gerät mit echtem Authentifikator einrichten. Flugmodus aktivieren, App vollständig schließen und wieder starten. Lokale Entsperrung mit Timer testen. Bei fehlender Unterstützung Komfortmodus ablehnen, temporär entsperren und nach dem Sperren erneute Freigabe verlangen.
- [ ] Auf A links beginnen. Auf B Sichtbarkeit binnen etwa 15 Sekunden prüfen. Display sperren, Hintergrundfrist abwarten, entsperren, wechseln und pausieren. Währenddessen auf B Windel erfassen. Serveranmeldung während des Timers erneuern. Auf B beenden, auf A Ende und Dauer vergleichen.
- [ ] Auf beiden echten Telefonen den Bildschirm bis nach der Zehn-Minuten-Grenze sperren. Danach entsperren und abgleichen. Nur eine Mahlzeit mit zehn aktiven Minuten darf erscheinen. Auch mit einem Seitenwechsel und einer Pause vor dem Sperren wiederholen.
- [ ] Bei offenen Änderungen WLAN und Mobilfunk trennen. Beide Geräte neu starten. Bewusste Konfliktauflösung und Abgleich nach Rückkehr prüfen. Netzwerk zwischen Serverannahme und Bestätigung unterbrechen. Sicherstellen, dass keine Duplikate entstehen.
- [ ] Probeweise nur B sperren und neu registrieren. A bleibt angemeldet. B erhält erst nach erneuter Schlüsselfreigabe Zugriff. Denselben Versuch mit frischen Profilen für beide Zugänge und separat verwahrtem Notfallschlüssel wiederholen.
- [ ] Rotation während der Übertragung abbrechen. Gleichzeitige und verspätete Änderungen von B prüfen. Nach erfolgreicher Rotation müssen alte Schlüssel abgelehnt werden. Alten Datei-Export auf einem leeren Testziel wiederherstellen.
- [ ] Je einen und vier A4-Bögen mit mehreren Fortsetzungen, langen Notizen und vielen Gewichten drucken. Vollständige Kopf- und Summenfelder, Schwarz-Weiß-Druck und PDF prüfen. App-Update bei offenem Timer und ausstehender Übertragung testen.
- [ ] Vor sensiblen Echtdaten die Rechte des Deployment-Kontos, Wiederherstellbarkeit, Vertraulichkeit von Produktionslogs und die Implementierung unabhängig prüfen lassen.
