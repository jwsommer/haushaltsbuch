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
