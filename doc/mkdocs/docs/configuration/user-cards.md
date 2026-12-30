# Benutzerausweise konfigurieren

Erstelle Bibliotheksausweise mit Barcode für deine Nutzer. Gedruckt wird auf normalem A4-Papier oder Karton,
Etikettenbögen brauchst du nicht.

## Ausweise erstellen

Gehe zu **Reports** → **Ausweise erstellen**. Alles passiert auf einer Seite, rechts siehst du, wie ein Blatt aussieht.

1. **Wer bekommt einen Ausweis?** Alle, eine Klasse, die zuletzt angelegten oder einzelne Personen (Suche nach Name
   oder Ausweisnummer). Der Druck-Knopf in der Nutzerliste öffnet die Seite mit dieser Person.
2. **Was steht auf dem Ausweis?** Überschrift mit Farbe (leer = `SCHOOL_NAME`), dazu Häkchen für Name, Klasse,
   Ausweisnummer, Lehrkraft, E-Mail, Foto, Barcode und Hintergrundbild. Die Anordnung ist fest.
3. **Wie viele pro Blatt?** 10 (Scheckkartenformat), 8 oder 6. Weniger pro Blatt heißt größere Ausweise.

Klicke **PDF erstellen**, drucke mit 100 % Skalierung, schneide an den gestrichelten Linien aus und laminiere.

Die Auswahl wird nicht gespeichert, beim nächsten Mal beginnst du wieder mit Name, Klasse, Foto und Barcode.

## Hintergrundbild

Das Bild wird auf die ganze Karte gelegt und bei abweichendem Seitenverhältnis beschnitten.
Am besten passt ein Bild im Format der gewählten Größe (z. B. 1011 × 638 px bei 10 pro Blatt).

1. Lege das Bild als `userlabeltemplate.jpg` in `data/custom/` ab
2. Für einen anderen Namen oder PNG: setze `USERID_LABEL_IMAGE=dein_bild.png` in der `.env` und starte OpenLibry neu
3. Setze beim Erstellen den Haken bei **Hintergrundbild**

## Barcode und Scanner

Der Barcode enthält die Ausweisnummer (Code 128), mit führenden Nullen bis `BARCODE_MINCODELENGTH` (Standard 4).
Manche Scanner-Setups brauchen Steuerzeichen davor oder danach:

```env
# Beispiele: Escape \x1B, Enter \x0D, Tabulator \x09
USERLABEL_BARCODE_PREFIX=""
USERLABEL_BARCODE_SUFFIX=""
```

## Foto

Im Bearbeiten-Bildschirm eines Nutzers kann ein Foto hochgeladen werden. Es wird unter
`userimages/<Ausweisnummer>.jpg` im [Datenordner](../installation/data-folder.md) gespeichert, auf 300 × 400 px
zugeschnitten und beim Löschen des Nutzers mitgelöscht.

Nutzer ohne Foto erhalten die lesende Maus. Ein eigenes Ersatzbild (JPG, Hochformat 3:4, z. B. 300 × 400 px)
legst du als `data/custom/userimage-default.jpg` ab.

## Umstieg von älteren Versionen

Die früheren Layout-Variablen (`USERLABEL_LINE_*`, `USERLABEL_BARCODE`, `USERLABEL_WIDTH`,
`USERLABEL_PER_PAGE`, `USERLABEL_USERIMAGE`, `USERLABEL_SEPARATE_COLORBAR`) werden nicht mehr gelesen.
Wähle den Inhalt stattdessen beim Erstellen der Ausweise und entferne die Zeilen aus der `.env`.
Die Barcodes ändern sich nicht, bereits gedruckte Ausweise bleiben gültig.

## Nächste Schritte

- [Reports](../user-guide/reports.md)
- [Bücherlabels](book-labels.md)
