# Nutzerverwaltung

Hier verwaltest du alle Ausleiher: Schüler, Lehrer und andere Bibliotheksnutzer.

## Nutzer anzeigen

Klicke auf **Nutzer** in der Navigation. Du siehst alle Nutzer mit:

- Name (Nachname, Vorname)
- Klasse
- Anzahl ausgeliehener Bücher
- Status (aktiv/inaktiv)

### Suchen

Das Suchfeld durchsucht:

- Vorname
- Nachname
- Klasse
- Ausweisnummer

## Nutzer anlegen

1. Klicke auf **Neuer Nutzer**
2. Fülle aus:
   - **Vorname** (Pflicht)
   - **Nachname** (Pflicht)
   - **Klasse** (z.B. "3a")
   - Optional: Lehrkraft, E-Mail
3. Klicke **Speichern**

!!! tip "E-Mail"
    Die E-Mail wird für automatische Mahnungen verwendet. Meist ist das die E-Mail der Eltern.

## Nutzer bearbeiten

1. Klicke auf einen Nutzer
2. Ändere die gewünschten Felder
3. Klicke **Speichern**

### Foto für den Ausweis

Im Bearbeiten-Bildschirm kannst du mit **Foto ändern** ein Bild hochladen (JPG, PNG oder WebP, maximal 10 MB).
Es wird automatisch auf ein Hochformat zugeschnitten und klein in der Benutzerliste angezeigt. **Foto entfernen** löscht es wieder.
Das Foto erscheint auf dem gedruckten Ausweis, wenn beim Erstellen Kästchen auf **Foto** stehen
(siehe [Benutzerausweise konfigurieren](../configuration/user-cards.md)). Nutzer ohne Foto erhalten eine neutrale Platzhalter-Silhouette.

## Nutzer löschen

1. Öffne den Nutzer
2. Klicke auf **Löschen**
3. Bestätige

Ein vorhandenes Foto des Nutzers wird dabei ebenfalls gelöscht, auch beim Löschen mehrerer Nutzer.
Beim Excel-Import mit „alle Nutzer löschen“ bleibt ein Foto nur erhalten, wenn die Datei denselben
Nutzer (gleiche Nummer, Vor- und Nachname) wieder enthält.

!!! warning "Ausgeliehene Bücher"
    Ein Nutzer mit ausgeliehenen Büchern kann nicht gelöscht werden. Erst alle Bücher zurückgeben!

## Mehrere Nutzer auswählen

Über der Liste stehen die Suche, die Klasse und **Nur mit überfälligen Büchern**.

1. Grenze die Liste bei Bedarf mit Suche oder Filter ein
2. Hake das Kästchen über der Liste an, um alle Treffer auszuwählen, oder einzelne Nutzer links
3. Wähle die Aktion in der Zeile über der Liste

Nutzer, die die Suche oder der Filter ausblendet, sind nie ausgewählt.

### Gruppenaktionen

- **Klasse erhöhen**: Klassenstufe der ausgewählten Nutzer erhöhen
- **Nutzer löschen**: Ausgewählte Nutzer nach einer Rückfrage löschen. Ihre ausgeliehenen Bücher werden als verloren markiert.

## Klassenerhöhung

Am Schuljahresende müssen die Klassen aktualisiert werden:

1. Wähle bei **Klasse** die gewünschte Klasse, oder lass **Alle Klassen** stehen
2. Hake das Kästchen über der Liste an
3. Klicke auf **Klasse erhöhen**
4. Aus "3a" wird "4a", aus "3b" wird "4b", etc.

!!! info "So funktioniert's"
    OpenLibry erhöht nur den Zahlenanteil. "3a" → "4a", "Klasse 2" → "Klasse 3"

### Was ist mit Abgängern?

Nutzer der höchsten Klasse (z.B. 4. Klasse in der Grundschule):

1. Alle ausstehenden Bücher zurückfordern
2. Nutzer löschen oder als inaktiv markieren

## Benutzerausweise

Du kannst Ausweise mit Barcodes drucken:

1. Gehe zu **Reports**
2. Wähle **Ausweise**
3. Wähle die Nutzer (Klasse oder alle)
4. Klicke **Erzeuge PDF**
5. Drucke und schneide aus

Mehr Details: [Benutzerausweise konfigurieren](../configuration/user-cards.md)

## Wichtige Felder

| Feld | Beschreibung |
|------|--------------|
| **Vorname** | Pflichtfeld |
| **Nachname** | Pflichtfeld |
| **Klasse** | z.B. "3a", "Klasse 2", "Vorschule" |
| **Lehrkraft** | Name der Klassenlehrerin |
| **E-Mail** | Für Mahnungen (meist Eltern-E-Mail) |
| **Aktiv** | Inaktive Nutzer können nichts ausleihen |

## Ausweisnummern

Jeder Nutzer bekommt automatisch eine **Ausweisnummer** (ID). Diese:

- Wird für den Barcode verwendet
- Ist nicht änderbar
- Kann beim Import vorgegeben werden

## Massenimport

Für viele Nutzer auf einmal:

1. Erstelle eine Excel-Datei mit Nutzerdaten
2. Gehe zu **Reports** → **Excel Import**
3. Lade die Datei hoch

Mehr Details: [Excel-Import](../import/excel-generic.md)

!!! tip "Schülerlisten"
    Frag im Sekretariat nach der Schülerliste als Excel. Die lässt sich meist direkt importieren.

## Nächste Schritte

- [Benutzerausweise konfigurieren](../configuration/user-cards.md)
- [Excel-Import](../import/excel-generic.md)
- [Mahnschreiben](../configuration/reminders.md)
