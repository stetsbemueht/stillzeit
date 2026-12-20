# Stillzeit auf beiden Handys

[Übersicht](../README.md) · [Installation](installation.md) · [Sicherung und Gerätewechsel](betrieb.md)

Für die erste Einrichtung braucht ihr beide Handys, eine Internetverbindung und die Adresse eurer App. Wer die Instanz betreibt, erzeugt die [Einladungen](installation.md#6-elternteile-einladen) direkt vor der Registrierung. Danach können beide Elternteile gleichberechtigt Einträge lesen und ändern.

## Welchen Code brauche ich?

| Was sehe ich? | Was verwende ich? | Woher kommt es? |
| --- | --- | --- |
| „Zugang einrichten“ | Einmaliger Zugangscode für A oder B, 15 Minuten gültig | Privates Terminal der betreibenden Person |
| „Mit Passkey anmelden“ | Eigener Passkey | Passkey-Verwaltung des Geräts |
| „Freigabe erforderlich“ | Einmalige Gerätefreigabe, höchstens zwei Minuten gültig | Anderes entsperrtes Handy |
| „Wiederherstellen“ | Notfallschlüssel der angezeigten Generation | Separat gesicherter Notfallzettel |
| „Geschützt“ | „Lokal entsperren“ | Lokaler Geräteschutz |

**Die beiden QR-Codes haben verschiedene Aufgaben.** Der Zugangscode erlaubt das Erstellen eines Passkeys. Die Gerätefreigabe überträgt den Zugang zu den verschlüsselten Inhalten. Beide Codes nur direkt scannen oder eintippen. Keine Fotos, keine Weiterleitung per Messenger.

## App installieren

1. Eigene HTTPS-Adresse öffnen. Auf Android in Chrome im Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Auf dem iPhone in Safari über „Teilen“ zum Home-Bildschirm hinzufügen. Die Bezeichnung kann je nach Gerät abweichen.
2. App vom Startbildschirm öffnen und dort die Einrichtung abschließen. Browser und installierte App können getrennten Speicher verwenden.
3. Nur ein Stillzeit-Fenster je Browserprofil offen halten. „Privates Gerät“ nur auf einem eigenen, geschützten Gerät wählen. Die automatische lokale Sperre funktioniert unabhängig von der Dauer der Anmeldung.

## Handy A einrichten

1. **Zugang einrichten → QR-Code scannen** wählen. Den Zugangscode für A scannen oder manuell eingeben. Den persönlichen Passkey erstellen und die anschließende Anmeldung bestätigen.
2. Beim ersten Start legt A das gemeinsame Protokoll an. Den **vollständigen Notfallzettel einschließlich Schlüsselgeneration** offline sichern. Zur Kontrolle nur die ersten zwei Gruppen eingeben und „Gesichert und bestätigen“ wählen.
3. Den lokalen Schutz auswählen. Die Optionen sind unten erklärt.

## Handy B verbinden

1. Auf B die App öffnen. Mit der eigenen Einladung für B einen Passkey erstellen und anmelden. Bei „Warten auf Elternteil A“ nach der Einrichtung von A auf „Erneut prüfen“ tippen.
2. Auf A **Mehr → Datenschutz und Sicherung → Handy verbinden** öffnen, den angemeldeten Zielzugang B wählen und „QR-Code anzeigen“ mit dem Passkey bestätigen.
3. Auf B **Freigabe scannen** antippen. Alternativ den vollständigen Freigabecode eingeben und „Freigabecode prüfen“ wählen. Wenn der Code abläuft, auf A eine neue Freigabe erstellen.
4. Auch auf B den lokalen Schutz einrichten. Für eine erste Probe auf A einen Testeintrag anlegen. Sobald „Abgeglichen“ erscheint, auf B denselben Tag prüfen. Anschließend den Testeintrag löschen und beide Geräte abgleichen.

## Lokalen Schutz wählen

| Option | Verhalten |
| --- | --- |
| **Passkey mit PRF testen** | Falls der Passkey die benötigte Funktion unterstützt, zweimal bestätigen. Danach das Entsperren auch nach einem Neustart im Flugmodus ausprobieren. |
| **Diesem Gerät vertrauen** | Komfortmodus mit schwächerem Schutz. Bei Zugriff auf das entsperrte Gerät oder ein kompromittiertes Browserprofil kann der lokale Schlüssel verwendet werden. |
| **Nur vorübergehend entsperren** | Nach dem Sperren wird eine neue Freigabe oder der Notfallschlüssel benötigt. |

Über das Schloss lässt sich die App sofort sperren. Unter „Im Hintergrund sperren nach“ kann jedes Handy eine eigene Frist wählen. Offene Formularfelder vor dem Sperren speichern.

## Im Alltag

### Stillen und nachtragen

„Jetzt“ startet mit einem Tipp eine Seite. Der Timer beendet und speichert die Mahlzeit automatisch nach **zehn aktiven Minuten**. „Wechseln“ legt einen weiteren Abschnitt derselben Mahlzeit an. Beide Seiten zählen zusammen. Pausen zählen nicht mit. Bei vier Minuten links und sechs Minuten rechts ist die Zehn-Minuten-Grenze erreicht. Ein pausierter Timer unterhalb der Grenze wartet auf „Fortsetzen“ oder „Beenden“.

Der Start ist bereits verschlüsselt gespeichert. Wenn beide Geräte gesperrt oder geschlossen sind, holt die App den Abschluss beim nächsten Entsperren mit dem berechneten Endzeitpunkt nach. Offline wird die Änderung beim nächsten Abgleich übertragen. Beide Systemuhren automatisch stellen.

Bei kürzerer Dauer sofort „Beenden“ wählen. Beim Beenden in Pause bleibt das letzte Trinkende erhalten. Zum nachträglichen Korrigieren einen gespeicherten Eintrag antippen, das Ende des betroffenen Abschnitts ändern und speichern. Auch eine längere tatsächliche Dauer kann eingetragen werden. Die Automatik verändert abgeschlossene Mahlzeiten nicht.

„Eintrag“ bietet „Jetzt“, „Vor 5 Min.“ und „Vor 10 Min.“ mit der jeweiligen Uhrzeit an. Die Zeiten addieren sich beim Tippen nicht. Nach manueller Zeitwahl gelten die Abzüge für die gewählte Zeit, bei einer Korrektur für die ursprünglich gespeicherte Zeit. „Original“ stellt den bisherigen Zeitpunkt wieder her. Beim Timer ändert eine Startkorrektur die aktive Dauer des ersten Abschnitts.

„Eintrag“ kombiniert nur ausdrücklich gemeinsam erfasste Merkmale. Ein Fragezeichen im Bogen steht für eine unbekannte Seite oder Menge. Eine spätere Zufütterung kann nach Eingabe der Menge mit einer abgeschlossenen Mahlzeit verbunden werden. „Mehr“ enthält unter anderem Gewichte und die optionale Pumpfunktion. Änderungen der Bezugszeit gruppieren die Einträge in den 24-Stunden-Bögen neu.

### Tag, Woche und Gewicht

Das Protokoll öffnet mit dem heutigen „Kalendertag“ in der gemeinsamen Zeitzone. Die Pfeile blättern tageweise. Erneutes Tippen auf „Protokoll“ führt wieder zum heutigen Tag. Unter „Letzte 7 Tage“ umfassen die Summen den gewählten Tag und die sechs vorherigen Kalendertage. Hier blättern die Pfeile wochenweise. „Aktuell“ kehrt zum aktuellen Zeitraum der gewählten Ansicht zurück. „Letzte 24 Stunden“ und bei eingestellter Bezugszeit „Bogen“ bleiben auswählbar.

Die blaue Gewichtskarte zeigt die letzte Messung im gewählten Zeitraum. Der Unterschied in Gramm bezieht sich auf die unmittelbar vorherige Messung, auch wenn sie vor dem Zeitraum liegt. Jede Messung steht mit Uhrzeit in der Tabelle. Zum Korrigieren auf die Karte oder die entsprechende Zeile tippen. Im Ausdruck haben Bögen mit Gewichtsmessungen eine eigene Gewichtsspalte.

Der Stilltimer über den Summen zeigt unabhängig vom gewählten Zeitraum den aktuellen Stand. Ein Tipp darauf öffnet die Steuerung unter „Jetzt“. Die aktive Zeit zählt während einer Pause nicht weiter. In der Tabelle bleibt der Timer seinem Startzeitpunkt zugeordnet. „Eintrag ergänzen“ steht beim Scrollen oben neben „Aktuell“.

Unter **Mehr → Bezugszeit und Optionen** lassen sich Zeitzone, Geburtsgewicht und eine Startzeit eintragen. Mit einer Bezugszeit von 14:30 Uhr beginnt der erste 24-Stunden-Bogen um 14:30 Uhr. Der Kalendertag bleibt die Standardansicht. Ohne Bezugszeit erscheint oben nur das eingetragene Geburtsgewicht.

### Offline und Konflikte

Bei „Offline“ können freigegebene Geräte weiter erfassen. Vor einem Gerätewechsel die App online öffnen, auf „Abgeglichen“ warten und prüfen, dass keine Änderungen mehr offen sind. Bei „Konflikt prüfen“ die Angaben unter „Hier“ und „Gemeinsam“ vergleichen. „Gemeinsamen Stand behalten“ verwirft die lokale Fassung dieser Änderung. „Lokale Fassung übernehmen“ überträgt die ausgewählte lokale Fassung. Weitere Konflikte einzeln bearbeiten.

### Drucken und aktualisieren

Über das Drucksymbol einen oder vier Bögen wählen. In der Wochenansicht endet die Druckauswahl am ausgewählten Datum. „Ganze Woche“ druckt sieben einzelne Tagesbögen. A4 hochkant, 100 %, Browser-Kopf- und Fußzeilen ausschalten. PDF lokal im Druckdialog auswählen. Ab der 16. Zeile folgt eine Fortsetzung. Notizen erscheinen auf Wunsch im Anhang. Ausdruck und PDF sind lesbarer Klartext.

Eine vollständig geprüfte neue App-Version steht beim nächsten Laden bereit. Bei geöffneter App unter „Jetzt“ oder „Protokoll“ auf „Neue Version laden“ tippen. Vorher Eingaben abschließen. Bleibt die alte Version aktiv, Stillzeit online öffnen, alle Stillzeit-Fenster und Tabs schließen und die App erneut starten. Die Website-Daten auf dem Gerät behalten.

## Wenn etwas hakt

| Anzeige | Nächster Schritt |
| --- | --- |
| „Passkey erstellt“, danach Abbruch | „Mit Passkey anmelden“ wählen. Der Zugangscode ist schon verbraucht. |
| „Unknown error“ oder keine Passkey-Auswahl | „Passkey auf diesem Gerät verwenden“ probieren. Bei mehreren Einträgen den zuletzt für diesen Zugang erstellten Passkey wählen. Auf Android auch das Konto im Passwortmanager prüfen. |
| „Freigabe erforderlich“ trotz erfolgreicher Anmeldung | Auf einem entsperrten Handy die Gerätefreigabe starten oder den Notfallschlüssel der richtigen Generation verwenden. |
| Eintrag fehlt | Gewählten Kalendertag und Zeitzone prüfen. Beide Handys online öffnen und auf den Abgleich warten. Bei einem nächtlichen Timer den Starttag prüfen. |
| „Anderer Schlüsselstand“ | Offene Änderungen vor dem erneuten Verbinden sichern. [Hinweise zum Schlüsselwechsel](betrieb.md#schlüsselwechsel) beachten. |

Bei Problemen die Website-Daten aufbewahren. Darin können lokal gespeicherte Schlüssel und noch nicht übertragene Einträge liegen.
