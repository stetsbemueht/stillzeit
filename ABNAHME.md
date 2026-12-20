# Prüfplan

**Lokal** – [`npm run verify`](CONTRIBUTING.md) prüft unter anderem Tageswechsel, Auto-Stopp, Passkeys, Verschlüsselung, Offline-Konflikte, Wiederherstellung und A4-Druck. Bilder und PDFs liegen in `test-results/`.

**Nach Veröffentlichung** – `npm run check:live` prüft Anmeldeseite, Zugriffsschutz, Passkey-Optionen und Offline-Start ohne Registrierung.

## Auf beiden Handys testen

Für Widerruf, Import und Schlüsselwechsel eine separate Testinstanz mit erfundenen Daten verwenden.

- [ ] App installieren, A und B registrieren, Freigabe per QR und alternativ per Text testen.
- [ ] Flugmodus einschalten, App schließen und lokal entsperren. Nachtmodus und große Schrift prüfen.
- [ ] Auf A starten, auf B wechseln und pausieren. Währenddessen eine Windel erfassen.
- [ ] Nach zehn aktiven Minuten beide Handys entsperren. Genau eine Mahlzeit muss erscheinen.
- [ ] Offline auf beiden Geräten denselben Eintrag ändern. Online den Konflikt lösen und beide Ansichten vergleichen.
- [ ] Gewichte und Stillzeiten in Tagesansicht, Woche und A4-Ausdruck prüfen. Ab Zeile 16 die Fortsetzung kontrollieren.
- [ ] B widerrufen und erneut verbinden. Danach Schlüssel wechseln und die alte Sicherung mit ihrem damaligen Schlüssel in ein leeres Ziel importieren.

Bei Abweichungen Gerät, Browser und Schritte notieren. Keine echten Einträge oder Codes fotografieren.
