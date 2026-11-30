# Haushaltsbuch und Einkaufszettel

Eigenständige Web-App (PWA) für Handy, Tablet und Computer:

- **Zettel**: Einkaufslisten je Geschäft, Kategorien, Mengen, Auswahlmodus, „Liste zurücksetzen“
- **Einkäufe**: manuell erfassen oder **Kassenbon scannen** (Texterkennung direkt auf dem Gerät mit Tesseract.js, Deutsch). Vor dem Speichern prüfbar. **Doppelte Bons werden erkannt und ignoriert** (gleiches Foto, gleiche Bon-Nummer, oder gleiches Datum + Uhrzeit + Summe; bei nur gleichem Geschäft + Datum + Summe kommt eine Rückfrage).
- **Wohnung, Haushalt, Auto**: Ausgaben und feste Monatskosten
- **Haushaltsbuch**: Jahresübersicht über alle Bereiche

## Daten

Alles wird zuerst auf dem Gerät gespeichert (IndexedDB) und funktioniert auch ohne Internet.
Nach der Anmeldung mit Google liegt eine Kopie in Google Drive im Ordner **„Haushaltsbuch“**
(Datei `haushaltsbuch-daten.json`). Geräte gleichen sich darüber ab; je Eintrag gewinnt die neueste Änderung.
Die App sieht in Google Drive nur ihre eigenen Dateien (Berechtigung `drive.file`).

## Einrichtung

In `config.js` die OAuth-Client-ID aus der Google Cloud Console eintragen
(Autorisierter JavaScript-Ursprung: die GitHub-Pages-Adresse, z. B. `https://NAME.github.io`).
Für gemeinsame Daten mehrerer Google-Konten zusätzlich `apiKey` und `appId` (Projektnummer) eintragen und die Google Picker API aktivieren.

## Technik

Reines HTML/JS ohne Build-Schritt. `index.html`, `app.js` (Oberfläche), `store.js` (Speicher und Drive-Abgleich),
`sw.js` (Offline), `vendor/` (Tesseract.js 6, Apache-2.0-Lizenz).
