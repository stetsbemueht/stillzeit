# Technik

Stillzeit nutzt React und TypeScript im Browser sowie einen Cloudflare Worker mit D1. Auf jedem Handy liegen verschlüsselte Daten in IndexedDB. Der Service Worker speichert nur geprüfte App-Dateien.

| Vorgang | Verhalten |
| --- | --- |
| Anmeldung | WebAuthn prüft den Passkey für A oder B. Den Schlüssel für die Inhalte erhält das Gerät separat. |
| Speichern | Das Handy verschlüsselt jede Änderung lokal und stellt sie in eine Warteschlange. |
| Abgleich | Die App fragt im Vordergrund etwa alle zehn Sekunden Änderungen ab. Abweichende Revisionen können einen Konflikt auslösen. |
| Timer | Beide Geräte berechnen das Ende aus den aktiven Abschnitten. Eine gemeinsame Ziel-ID verhindert doppelte automatische Abschlüsse. |
| Update | Eine geprüfte Version wird beim Neuladen sichtbar. Offene Formularfelder vorher speichern. |

[Schutzgrenzen](SECURITY.md) · [Entwicklung](CONTRIBUTING.md)

<details>
<summary>Bibliotheken und Lizenzen</summary>

| Direkte Pakete | Aufgabe | Lizenz laut npm |
| --- | --- | --- |
| react, react-dom | Oberfläche | MIT |
| @simplewebauthn/browser, @simplewebauthn/server | Passkeys | MIT |
| idb-keyval | Lokaler Speicher | Apache-2.0 |
| jsqr, qrcode | QR-Codes lesen und erzeugen | Apache-2.0, MIT |
| lucide-react | Symbole | ISC, für übernommene Feather-Symbole zusätzlich MIT |
| luxon, zod | Zeiten und Eingabeprüfung | MIT |

Die [Release-Dateien](https://github.com/stetsbemueht/stillzeit/releases) enthalten alle Paketversionen und ihre Lizenzangaben aus der Lockdatei. Die Lizenztexte liegen in den jeweiligen Paketen.

</details>

<details>
<summary>Anmeldung und sichtbare Metadaten</summary>

Passkeys berechtigen einen Zugang zum Abruf verschlüsselter Pakete. Nur der zusätzlich freigegebene Schlüssel öffnet Inhalte. Der Betreiber kann Zugänge sperren und neu einrichten. Er verfügt über keinen eingebauten Entschlüsselungsschlüssel. D1 enthält zwei vorab erzeugte, zufällige Benutzerkennungen. Pro Slot ist ein auffindbares Credential aktiv. Zur Authentifizierung dienen [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/server) und WebAuthn mit erforderlicher Nutzerverifikation, festem Origin und RP-ID.

Die öffentliche Anwendung enthält keine Fachdaten. `/api` und `/api/*` gehen [vor den statischen Assets an den Worker](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). Die API akzeptiert nur gleichursprüngliche JSON-POSTs bis 128000 Byte. Einladungen und Sitzungstoken werden serverseitig als SHA-256-Hash geführt. Eine Challenge verfällt nach zwei Minuten. Das kurzlebige HttpOnly-Cookie für den Browser-Vorgang ist von der Sitzung getrennt. Höchstens 64 offene Challenges und 24 Starts pro IP-Minute. Für diese Drosselung wird ein minutenbezogener Hash verwendet. Aufräumen erfolgt bei neuen Anmeldevorgängen, bei Übergaben zusätzlich per Statusabfrage und Abbruch. Abgelaufene Datensätze gewähren keinen Zugriff.

Der Server sieht die Zugangsslots, öffentlichen Passkey-Daten, technische Objekt- und Revisionskennungen, Versionsbezüge, Änderungsreihenfolge, Generation, Paketgrößen und -zeiten sowie die Zielzuordnung von Gerätefreigaben. Der Netzbetreiber sieht Verbindungsmetadaten. Häufigkeit und Muster können Rückschlüsse ermöglichen. Keine fachlichen Typ- oder Zeitindizes. Wiederkehrende Objektkennungen können korrelieren. Nutztexte bleiben reine Textknoten.

</details>

<details>
<summary>Datenformat und Verschlüsselung der Version 1</summary>

- Binärwerte in Base64url ohne Padding. Zeiten im Fachmodell sind UTC-Epoch-Millisekunden. Lokale Darstellung mit Luxon und gemeinsamer Zone. In der Kalenderansicht kann ein Tag 23 oder 25 Stunden lang sein.
- Protokoll-ID, Protokollschlüssel, Notfallschlüssel, Übergabeschlüssel, Paket-ID, Timer- und Einstellungs-ID sind unabhängige 32-Byte-Zufallswerte aus Web Crypto. Die zwei festen Objektkennungen stehen nur im verschlüsselten Prüfwert. Rotationen erhalten sie.
- Jede Hülle enthält `salt`, `iv` und `data`. Bei zufälligem Rohschlüssel leitet [HKDF-SHA-256](https://www.rfc-editor.org/rfc/rfc5869) mit frischem 32-Byte-Salt und UTF-8-Info `stillzeit/v1/<Zweck>` einen 256-Bit-Schlüssel ab. [AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) mit zufälligem 12-Byte-IV und 128-Bit-Tag. Der Tag steht am Ende von data. Klartext ist UTF-8 von JSON. Zusatzdaten sind UTF-8 von JSON.stringify des geordneten Arrays `["Stillzeit",1,pid,gen,Zweck,Objekt,Revision,...Zusatz]`. Übertragungswiederholungen verwenden unverändert die vorhandene Hülle. Fehler bei der Authentifizierung verhindern die Übernahme.
- `record` bindet Objekt-ID und zufällige Revision. Löschung ist verschlüsseltes null. Für `verify` und `recovery` sind Objekt und Revision pid und "1". Der Prüfwert enthält die Kennung Stillzeit und die beiden festen IDs. Die Recovery-Hülle enthält den Protokollschlüssel. Der Notfallzettel zeigt 64 hexadezimale Großbuchstaben bzw. Ziffern in Vierergruppen, gefolgt von den ersten zwei Bytes SHA-256 über die ungruppierte Hex-Zeichenfolge als Prüfsumme. Die Prüfsumme dient der Erkennung von Tippfehlern.
- Nur der **Zugangscode** mit 32 Hexzeichen geht als Geheimnis im POST an den Worker. `SZ1.pid.gen.Ziel.PaketID.Schlüssel` ist die davon getrennte Gerätefreigabe. Der Empfänger sendet zum Abruf die Paket-ID und öffentliche Protokollkennung und Generation. `transfer` authentifiziert Paket-ID, Zielslot und Ablauf. Die verschlüsselte Hülle wird einmalig über DELETE RETURNING entnommen. QR und vollständiger Text verschwinden bei Abbruch, Verbrauch, Hintergrundwechsel oder Ablauf. Die Abruffrist entwertet keine bereits kopierten Pakete und Schlüssel.
- `device` bindet die Credential-ID und einen zufälligen lokalen Salt. Der [PRF-Aufruf](https://www.w3.org/TR/webauthn-3/#prf-extension) erfolgt separat vom Serverlogin, mit lokal erzeugter Challenge. Keine PRF-Ausgabe wird serialisiert. Extension-Ergebnisse werden aus den an den Worker gesendeten Antworten entfernt. Im ausdrücklich gewählten Komfortmodus schützt ein direkt erzeugter nicht exportierbarer AES-GCM-Schlüssel die Gerätehülle. Ein kompromittiertes Browserprofil kann diesen Schlüssel verwenden. Beim temporären Modus gibt es keine Gerätehülle.
- `backup` bindet pid und "1" sowie den gesamten Dateikopf als Zusatzdaten. Die Datei enthält `format: Stillzeit/1`, Meta mit Prüfung und Recovery-Hülle sowie eine einzelne Hülle über den vollständigen Bestand und die Zahl offener Änderungen. Das Entfernen oder Ändern einzelner verschlüsselter Einträge bricht die Authentifizierung. Der Import verarbeitet nur validierte Fachobjekte und ordnet die festen IDs des Ziels zu. Alte Authentifikatoren, Sitzungen und Einladungen werden weder gesichert noch eingespielt.

</details>

<details>
<summary>Abgleich, Konflikte und automatischer Abschluss</summary>

`src/store.ts` hält bestätigte Pakete, bekannte Revisionen, lokale Änderungen und Konflikte in einem IndexedDB-Datensatz. Geänderte Fassungen werden zuerst verschlüsselt, dann mit Warteschlange atomar gespeichert und erst danach angezeigt. Nicht gespeicherte Formularfelder leben nur im Arbeitsspeicher. Sperren oder Neuladen verwirft offene Formulare. Die Anwendung fordert eine exklusive Web-Lock pro Browserprofil an. Das gesamte lokale Abbild wird bei Änderungen neu geschrieben. Bei sehr großen Beständen beeinflusst das Laufzeit und Speicherverbrauch.

Ein Timer belegt genau einen verschlüsselten Zustand. Abschließen schreibt den fertigen Eintrag und die Freigabe gemeinsam. Für jede Operation prüft die erste Anweisung in einem [D1-Batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) alle erwarteten Revisionen und erzeugt bei Erfolg einen eindeutigen Beleg. Eine nur für diesen Aufruf erzeugte Nonce beschränkt die folgenden Änderungen auf den ersten erfolgreichen Versuch. Bei Wiederholung müssen ID, Generation und Digest übereinstimmen. Änderungen erhalten einen fortlaufenden Cursor. Pro Objekt bleibt die jüngste Fassung einschließlich Löschungen abrufbar. D1 liefert bis zu 100 Änderungen je Abruf. Der Client schreibt erst nach Prüfung fort. Konflikte bleiben lokal verschlüsselt, bis der Nutzer eine Fassung auswählt. Nach dem Auflösen einer zusammengehörigen Änderung weitere offene Konflikte in der Reihenfolge des Auftretens prüfen.

Rotation und Import schreiben geprüfte verschlüsselte Pakete zunächst in einen befristeten Zwischenbestand. Ein zweiter Passkey-Nachweis autorisiert die Umschaltung. Die Transaktion prüft Generation, bestätigten Cursor, Paketanzahl und bei Rotation die Abdeckung aller bisherigen IDs. Bei Import muss der Cursor des Ziels null sein. Ein konkurrierender Schreibvorgang verhindert die Übernahme. Bei verlorener Bestätigung den Serverstand mit dem passenden Notfallschlüssel prüfen. Das Gerät lehnt abweichende Generationen, bekannte ältere Revisionen und zurückgesetzte Cursor ab.

Der automatische Abschluss berechnet lokal den Zeitpunkt der zehnten aktiven Minute aus den gespeicherten Abschnitten. Für die gemeinsame Ziel-ID verwenden beide Geräte HKDF-SHA-256 über den Protokollschlüssel mit der zufälligen Ausgangsrevision als Salt und dem Kontext `stillzeit/v1/automatic-completion-id`. Die 32 Byte Ausgabe sind ausschließlich eine Objektkennung. Revisionen und Verschlüsselung der beiden Pakete bleiben unabhängig zufällig. Nur ein Abschluss kann die erwartete Timerrevision freigeben. Bei einer vom Server bereits übernommenen Pause, Korrektur oder Beendigung verwirft der Client den überholten automatischen Abschluss erst nach Abruf des neuen Standes. Manuelle Konflikte bleiben zur Prüfung erhalten.

</details>

<details>
<summary>Grenzen, Updates und Cloudflare-Kosten</summary>

Ein manipuliertes App-Update, Schadcode im entsperrten Profil, kompromittierte Geräte und ein übernommenes Deployment können Klartext auslesen. Ein böswilliger Server kann Daten zurückhalten, Reihenfolgen beeinflussen oder gültige alte Stände ausliefern. Es gibt kein externes Transparenzprotokoll. Nach Löschen des lokalen Speichers fehlen frühere Vergleichswerte. Ein Serverwiderruf löscht keine vorhandenen Offline-Kopien. Browser können Speicher bei Platzmangel verwerfen. Ein Notfallschlüssel allein rekonstruiert keine verlorenen Daten. Datei und Schlüssel getrennt sichern.

Der Service Worker prüft die SHA-256-Werte der statischen Build-Dateien vor dem Cachen. API, URL-Parameter, Exporte und private Daten sind davon ausgenommen. Nach vollständiger Dateiprüfung aktiviert sich der neue Service Worker. Bereits geöffnete Seiten behalten ihren laufenden Code bis zum Neuladen. Für nachgeladene JavaScript-Module bleibt der vorherige App-Cache zusätzlich verfügbar. Die Hashes schützen nicht gegen einen ausgetauschten Service Worker. Kosten und Grenzen der Free-Tarife vor dem produktiven Einsatz und bei größeren Beständen anhand der [D1-Limits](https://developers.cloudflare.com/d1/platform/limits/) und [Preise](https://developers.cloudflare.com/d1/platform/pricing/) kontrollieren. Auf einem sichtbaren Gerät erfolgt nominell alle zehn Sekunden ein Abruf, ohne laufende serverseitige Messung.

</details>
