# Haushaltsbuch und Einkaufszettel

Eigenständige Web-App (PWA) für Handy, Tablet und Computer:

- **Zettel**: Einkaufslisten je Geschäft, Kategorien, Mengen, Auswahlmodus, „Liste zurücksetzen“
- **Einkäufe**: manuell erfassen oder **Kassenbon scannen** (Texterkennung direkt auf dem Gerät mit Tesseract.js, Deutsch). Vor dem Speichern prüfbar. **Doppelte Bons werden erkannt und ignoriert** (gleiches Foto, gleiche Bon-Nummer, oder gleiches Datum + Uhrzeit + Summe; bei nur gleichem Geschäft + Datum + Summe kommt eine Rückfrage).
- **Wohnung, Haushalt, Auto**: Ausgaben und feste Monatskosten
- **Haushaltsbuch**: Jahresübersicht über alle Bereiche

## Daten

Alles wird auf dem Gerät gespeichert (IndexedDB) und funktioniert auch ohne Internet. Es gibt kein Konto und keinen Server.
Abgleich zwischen Geräten von Hand: **Sichern** legt eine Datei `haushaltsbuch-JJJJ-MM-TT.json` ab (auf dem Handy über das Teilen-Menü, z. B. direkt in Google Drive).
**Laden** führt eine solche Datei mit den Daten auf dem Gerät zusammen. Je Eintrag gewinnt die neuere Änderung, Löschungen werden übernommen.

## Technik

Reines HTML/JS ohne Build-Schritt. `index.html`, `app.js` (Oberfläche), `store.js` (Speicher und Zusammenführen),
`sw.js` (Offline), `vendor/` (Tesseract.js 6, Apache-2.0-Lizenz).
