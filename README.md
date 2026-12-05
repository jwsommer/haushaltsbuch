# Haushaltsbuch und Einkaufszettel

Eigenständige Web-App (PWA), gedacht für ein Android-Tablet:

- **Zettel**: Einkaufslisten je Geschäft, Kategorien, Mengen, Auswahlmodus, „Liste zurücksetzen“
- **Einkäufe**: von Hand erfassen (Betrag, Datum, Geschäft, Kategorie, Notiz)
- **Wohnung, Haushalt, Auto**: Ausgaben und feste Monatskosten
- **Haushaltsbuch**: Jahresübersicht über alle Bereiche, mit Liniendiagramm der aufsummierten Ausgaben (laufendes Jahr gegen Vorjahr)

## Daten

Alles wird auf dem Gerät gespeichert (IndexedDB) und funktioniert auch ohne Internet. Es gibt kein Konto und keinen Server.
**Sichern** öffnet auf Chrome (Android und Computer) einen Speicherdialog, in dem du z. B. Google Drive wählst. Sonst öffnet sich das Teilen-Menü oder die Datei wird heruntergeladen (`haushaltsbuch-JJJJ-MM-TT.json`).
**Laden** führt eine solche Datei mit den Daten auf dem Gerät zusammen (nur nötig nach Datenverlust oder bei einem neuen Gerät).

## Technik

Reines HTML/JS ohne Build-Schritt. `index.html`, `app.js` (Oberfläche), `store.js` (Speicher und Zusammenführen),
`sw.js` (Offline).

## Drive-Ordner laden (`drive/`)

Eigenes kleines Tool im Unterordner `drive/` (eigene App, eigenes Symbol, hat mit den Haushaltsbuch-Daten nichts zu tun):
lädt einen Google-Drive-Ordner mit allen Unterordnern auf das Tablet.

- Ordner durchsuchen (Meine Ablage, Für mich freigegeben, Geteilte Ablagen) oder Ordner-Link einfügen
- Speichert in Chrome direkt in einen gewählten Ordner auf dem Gerät (Unterordner bleiben erhalten), sonst als ZIP in „Downloads“
- Google-Dokumente/Tabellen/Präsentationen werden als Word/Excel/PowerPoint oder PDF gespeichert
- Abgebrochene Downloads lassen sich fortsetzen (vorhandene Dateien werden übersprungen)
- Nur Lesezugriff auf Drive (`drive.readonly`), die Anmeldung gilt nur im Browser, nichts geht an einen fremden Server

Einmalig nötig: eine eigene OAuth-Client-ID aus der Google Cloud Console (Typ „Webanwendung“, JavaScript-Quelle = Adresse der Seite).
Die Schritte stehen beim ersten Öffnen im Tool selbst.
