# Umgebungsvariablen

Vollständige Referenz aller Einstellungen in der `.env`-Datei.

## Datenbank

| Variable                      | Beschreibung              | Standard                 |
| ----------------------------- | ------------------------- | ------------------------ |
| `DATABASE_URL`                | Pfad zur SQLite-Datenbank | `file:./database/dev.db` |
| `COVERIMAGE_FILESTORAGE_PATH` | Pfad zu Cover Images (Benutzerfotos liegen im Unterordner `userimages`) | `/app/images`            |

```env
DATABASE_URL=file:./database/dev.db
```

## Authentifizierung und Sicherheit

| Variable           | Beschreibung                     | Standard                |
| ------------------ | -------------------------------- | ----------------------- |
| `AUTH_ENABLED`     | Login erforderlich?              | `true`                  |
| `NEXTAUTH_SECRET`  | Geheimer Seed für Session-Tokens | _(muss gesetzt werden)_ |
| `SECURITY_HEADERS` | CSRP headers für HTTP calls      | `insecure`              |
| `LOGIN_IMAGE`      | Hintergrundbild der Login-Seite  | _(leer, eingebautes Standardbild)_ |
| `LOGIN_STYLE`      | Darstellung neben dem Login: `book` (animiertes Skizzenbuch, in dem sich drehende Kreise „openlibry“ schreiben) oder `image` (statisches Bild) | `book` (bzw. `image`, wenn `LOGIN_IMAGE` gesetzt ist) |
| `OPENLIBRY_ROOT_ROUTE` | Seite, die unter `/` geöffnet wird. `/catalog` macht den öffentlichen Katalog zur Startseite (der interne Bereich bleibt unter `/manage` geschützt). Ungültige Werte fallen auf `/manage` zurück. | `/manage` |

```env
AUTH_ENABLED=true
NEXTAUTH_SECRET=einLangesZufälligesGeheimnis123!
LOGIN_IMAGE=schule_login.jpg
```

`LOGIN_IMAGE` erwartet den Dateinamen eines Bildes im `/public`-Verzeichnis der App. Bleibt die Variable leer, wird das mitgelieferte Standardbild verwendet.

Ohne weitere Einstellung zeigt die Login-Seite ein animiertes Buch. Mit `LOGIN_STYLE=image` wird stattdessen das statische Bild angezeigt. Ist `LOGIN_IMAGE` gesetzt und `LOGIN_STYLE` leer, bleibt das eigene Bild erhalten; mit `LOGIN_STYLE=book` wird `LOGIN_IMAGE` ignoriert.

!!! warning "AUTH_SECRET"
Verwende einen langen, zufälligen String. Ändere ihn nicht nachträglich, sonst werden alle Nutzer ausgeloggt.

## Ausleihzeiten

| Variable                  | Beschreibung            | Standard |
| ------------------------- | ----------------------- | -------- |
| `RENTAL_DURATION_DAYS`    | Leihfrist in Tagen      | `21`     |
| `EXTENSION_DURATION_DAYS` | Verlängerung in Tagen   | `14`     |
| `MAX_EXTENSIONS`          | Maximale Verlängerungen | `2`      |

```env
RENTAL_DURATION_DAYS=21
EXTENSION_DURATION_DAYS=14
MAX_EXTENSIONS=2
```

## Benutzerausweise

| Variable                      | Beschreibung         | Standard                              |
| ----------------------------- | -------------------- | ------------------------------------- |
| `USERID_LABEL_IMAGE`          | Hintergrundbild      | `ausweis_hintergrund.png`             |
| `USERLABEL_WIDTH`             | Breite des Ausweises | `42vw`                                |
| `USERLABEL_PER_PAGE`          | Ausweise pro Seite   | `6`                                   |
| `USERLABEL_SEPARATE_COLORBAR` | Farbbalken-Höhe (px) | `0`                                   |
| `USERLABEL_BARCODE`           | Barcode-Position     | `["10%","60%","30%","15%","code128"]` |
| `USERLABEL_USERIMAGE`         | Position des Benutzerfotos `[top,left,Breite,Höhe]`; leer = kein Foto | nicht gesetzt |

### Datenzeilen

| Variable           | Format                                                                |
| ------------------ | --------------------------------------------------------------------- |
| `USERLABEL_LINE_1` | `["User.firstName User.lastName","75%","3%","35vw","2pt","black",14]` |
| `USERLABEL_LINE_2` | `["User.schoolGrade","80%","3%","35vw","2pt","black",12]`             |

**Format**: `["Inhalt", Top, Left, Breite, Padding, Farbe, Schriftgröße]`

Mehr Details: [Benutzerausweise konfigurieren](user-cards.md)

## Mahnschreiben

| Variable            | Beschreibung   | Standard                |
| ------------------- | -------------- | ----------------------- |
| `REMINDER_TEMPLATE_DOC` | Template-Datei | `mahnung-template.docx` |
| `SCHOOL_NAME`       | Schulname      | `"Meine Schule"`        |

Mehr Details: [Mahnschreiben konfigurieren](reminders.md)

## Sonstiges

| Variable               | Beschreibung                                                    | Standard    |
| ---------------------- | --------------------------------------------------------------- | ----------- |
| `OPENLIBRY_LOCALE`, `NEXT_PUBLIC_OPENLIBRY_LOCALE`     | Sprache der Applikation                                         | `de`      |
| `PORT`                 | Server-Port                                                     | `3000`      |
| `LOG_LEVEL`            | Detailgrad der Logs (`debug`, `info`, `warn`, `error`)          | `info`      |
| `LABEL_CONFIG_DIR`     | Ordner mit den Etiketten-Bögen und -Vorlagen                    | `./database/custom/labels` |
| `RENTAL_SORT_BOOKS`    | Sortierung in Leihe                                             | `title_asc` |
| `GOOGLE_BOOKS_API_KEY` | Google Books API key für die Google Schnittstelle für Buchinfos | ` `         |
| `ANTHROPIC_API_KEY`    | Optional: Schlagwörter im Buchformular mit KI vorschlagen. Buchdaten und vorhandene Schlagwörter gehen an Anthropic | ` `         |
| `AI_TAGGING_MODEL`     | Anthropic-Modell für die KI-Schlagwörter                        | `claude-haiku-5-5` |
| `AI_TAGGING_PROMPT`    | Eigene Anweisung an das Modell, Vorlage steht in `.env_example` | eingebaut |
| `RENTAL_SORT_BOOKS`    | Sortierung in Leihe                                             | `title_asc` |

# Prefix und Suffix für den Barcode am Büchereiausweis.

| Variable                   | Beschreibung                                                      | Standard |
| -------------------------- | ----------------------------------------------------------------- | -------- |
| `USERLABEL_BARCODE_PREFIX` | Optionales Steuerzeichen vor Eingabe der Ausweisnummer (z.B. ESC) | ``       |
| `USERLABEL_BARCODE_SUFFIX` | Suffix für den Barcode (z.B. um mit einem Zeilenumbruch zu enden) | ``       |

Beispiele: Escape: \x1B | Enter: \x0D | Tabulator: \x09 | Backspace: \x08 | Line Feed: \x0A | Home (Pos 1): \x01

Weitere HEX Codes für Steuerzeichen:
https://www.ionos.at/digitalguide/server/knowhow/ascii-tabelle/
sieheAbschnitt Steuerzeichen, den Code aus Spalte "HEX" nach dem \x anhängen

## Nach Änderungen

Nach jeder Änderung an der `.env`-Datei:

```bash
# Bare Metal
pm2 restart openlibry

# Docker
docker restart openlibry
```
