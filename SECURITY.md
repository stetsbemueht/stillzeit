# Sicherheit und Datenschutz

Stillzeit speichert persönliche Beobachtungen. Die App ist für eine selbst betriebene Instanz mit zwei Zugängen konzipiert. Automatisierte Tests ersetzen keine unabhängige Sicherheitsprüfung.

## Was geschützt wird

- Ein Passkey authentifiziert einen Elternteil. Der Protokollschlüssel wird separat freigegeben. Ein neuer Passkey allein entschlüsselt keine Einträge.
- Einträge, Einstellungen und Timer werden auf den Geräten verschlüsselt. Der Server sieht technische Metadaten wie Kennungen, Zugriffszeiten und Paketgrößen. Eine genaue Beschreibung enthält das [Vertrauensmodell](TECHNIK.md).
- Ein kompromittiertes Gerät oder manipulierte ausgelieferte App-Dateien können Klartext offenlegen. Wer den Worker aktualisieren kann, kontrolliert auch den ausgelieferten Client. Deployment-Rechte entsprechend begrenzen.
- Ein Widerruf beendet den Serverzugriff. Bereits gespeicherte Offline-Kopien auf einem verlorenen Gerät bleiben bestehen.

## Was privat bleibt

Produktionskonfiguration, Zugangscodes, Freigaben, Notfallzettel, Sitzungen, Schlüssel, Sicherungen und echte Protokolldaten gehören weder in Git noch in Issues, Terminalmitschnitte oder Testberichte. Auch Ausdrucke und PDFs enthalten lesbare Daten. Ein privates Repository ist kein Sicherungsspeicher für diese Inhalte.

Bei Geräteverlust den [betroffenen Zugang widerrufen](docs/betrieb.md#gerätewechsel-und-widerruf) und den [Schlüsselwechsel](docs/betrieb.md#schlüsselwechsel) auf einem verbliebenen Gerät prüfen. Vor lokalen Löschungen offene Änderungen sichern. Bei Verdacht auf einen kompromittierten Betreiberzugang zuerst die Kontrolle über das Konto und die ausgelieferte Version klären.

## Ein Problem melden

Über einen privaten Kontaktweg an die für die Instanz oder das Repository verantwortliche Person melden. Bitte die betroffene Version, Browser und Betriebssystem, erwartetes und beobachtetes Verhalten sowie einen Ablauf mit erfundenen Daten angeben. Keine vollständigen Anfragen, Passkey-Dialoge, Diagnoseexporte oder Datenbankauszüge mitsenden. Sicherheitsrelevante Details vertraulich behandeln.
