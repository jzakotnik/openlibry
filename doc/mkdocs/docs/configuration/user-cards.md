# Benutzerausweise konfigurieren

Erstelle Bibliotheksausweise mit Barcode für deine Nutzer. Gedruckt wird auf normalem A4-Papier oder Karton,
Etikettenbögen brauchst du nicht.

## Ausweise erstellen

1. Gehe zu **Reports** und wähle in der Karte für die Ausweise die Nutzer aus: alle, nach Klasse, ID-Bereich oder
   einzeln. Für einen einzelnen Nutzer geht auch der Druck-Knopf in der Nutzerliste oder beim Bearbeiten.
2. Klicke **Ausweise erstellen**
3. Fülle den Ausweis aus (siehe unten) und klicke **PDF erstellen**
4. Drucke mit 100 % Skalierung, schneide an den gestrichelten Linien aus und laminiere

Die Auswahl wird nicht gespeichert: Beim nächsten Mal beginnst du wieder mit der Standardbelegung
(Schulname, Foto, Name, Klasse, Barcode).

Der Ausweis ist ein Raster mit 3 Spalten und 5 Zeilen. Für jedes Kästchen wählst du einen Wert:
Name, Vorname, Nachname, Klasse, Lehrkraft, E-Mail, Ausweisnummer, Barcode, Foto, Schulname (`SCHOOL_NAME`),
freien Text oder leer.

**Größere Felder:** Kästchen mit demselben Wert, die neben- oder untereinander liegen, werden zu einem Feld.
Vier Kästchen **Foto** untereinander ergeben zum Beispiel ein hohes Foto. Zusammen müssen sie ein Rechteck bilden,
und jeder Wert kann nur einmal auf dem Ausweis stehen.

Außerdem stellst du ein:

| Einstellung        | Auswahl                                                          |
| ------------------ | ---------------------------------------------------------------- |
| Größe              | Scheckkarte 85,6 × 54 mm (10 pro Seite) oder 90 × 90 mm (6 pro Seite) |
| Farbige Kopfzeile  | An oder aus, mit Farbwahl. Färbt die oberste Zeile.              |
| Hintergrundbild    | An oder aus                                                      |

Die Vorschau zeigt den Ausweis mit einem Beispielnutzer.

## Hintergrundbild

Das Bild wird auf die ganze Karte gelegt und bei abweichendem Seitenverhältnis beschnitten.
Am besten passt ein Bild im Format der gewählten Größe (z. B. 1011 × 638 px für die Scheckkarte).

1. Lege das Bild (PNG oder JPG) in `database/custom/` ab, ohne Docker geht auch `public/`
2. Setze `USERID_LABEL_IMAGE=dein_bild.png` in der `.env` und starte OpenLibry neu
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
`userimages/<Ausweisnummer>.jpg` im Ordner `COVERIMAGE_FILESTORAGE_PATH` gespeichert, auf 300 × 400 px
zugeschnitten und beim Löschen des Nutzers mitgelöscht. Nutzer ohne Foto erhalten eine neutrale Silhouette.

## Umstieg von älteren Versionen

Die früheren Layout-Variablen (`USERLABEL_LINE_*`, `USERLABEL_BARCODE`, `USERLABEL_WIDTH`,
`USERLABEL_PER_PAGE`, `USERLABEL_USERIMAGE`, `USERLABEL_SEPARATE_COLORBAR`) werden nicht mehr gelesen.
Belege die Kästchen stattdessen beim Erstellen der Ausweise und entferne die Zeilen aus der `.env`.
Die Barcodes ändern sich nicht, bereits gedruckte Ausweise bleiben gültig.

## Nächste Schritte

- [Reports](../user-guide/reports.md)
- [Bücherlabels](book-labels.md)
