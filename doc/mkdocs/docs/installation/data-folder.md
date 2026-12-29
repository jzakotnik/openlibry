# Der Datenordner

Alles, was du ändern kannst, liegt in **einem** Ordner: `data/` im OpenLibry-Verzeichnis.
In Docker ist das `/data` im Container (`./data:/data`).

!!! note "Ab welcher Version?"
    Der Datenordner gilt ab der ersten Version **nach 1.13**. Ältere Images und Stände
    nutzen die früheren Ordner (siehe [unten](#installationen-aus-alteren-versionen)).

```
data/
├── openlibry.db     Datenbank
├── covers/          Buchcover
├── userimages/      Benutzerfotos (personenbezogen!)
├── labels/          eigene Etikettenbögen (sheets/) und Vorlagen (templates/)
└── custom/          eigene Dateien, siehe unten
```

OpenLibry legt die Unterordner beim Start selbst an. Ein **Backup** besteht aus `data/`
und der Datei `.env`.

## Eigene Dateien in `data/custom/`

Eine Datei mit diesem Namen ersetzt die mitgelieferte. Die Liste steht auch in
`data/custom/README.txt`.

| Datei | Wofür |
|-------|-------|
| `mahnung-template.docx` | Mahnschreiben |
| `userlabeltemplate.jpg` | Hintergrund der Benutzerausweise |
| `userimage-default.jpg` | Benutzer ohne Foto |
| `default-cover.jpg` | Buch ohne Cover |
| `login.jpg` | Bild auf der Anmeldeseite (bei `LOGIN_STYLE=book` nicht sichtbar) |
| `splash.jpg` | Banner auf der Startseite |
| `antolin/antolingesamt.csv` | [Antolin-Liste](../configuration/antolin.md) |

Ein Neustart ist nicht nötig. Nur ein **neues** `login.jpg` wird bei gesetztem
`LOGIN_STYLE=book` nicht angezeigt.

Eigene Etikettendateien in `data/labels/` ergänzen die mitgelieferten. Bei gleichem
Dateinamen gewinnt deine Datei.

Der Ort des Ordners lässt sich mit `OPENLIBRY_DATA_DIR` ändern.

## Rechte unter Docker

Der Ordner muss für die uid 1000 schreibbar sein. Lege ihn vor dem ersten Start selbst an:

```bash
mkdir -p data
sudo chown -R 1000:1000 data
```

Fehlt er, legt Docker ihn als `root` an, und OpenLibry kann nicht schreiben.

## Installationen aus älteren Versionen

Du musst nichts tun. Gibt es einen Ordner `database/` und noch keine `data/openlibry.db`,
nutzt OpenLibry weiter die bisherigen Orte: `database/dev.db`, `images/`,
`database/custom/`. Auch die Variablen `DATABASE_URL`, `COVERIMAGE_FILESTORAGE_PATH` und
`LABEL_CONFIG_DIR` gelten weiter.

!!! warning "Behalte deine `docker-compose.yml`"
    Die neue `docker-compose.yml` bindet nur `./data` ein. Ersetzt du damit deine alte
    Datei (auch durch `git pull`), ohne vorher umzuziehen, startet OpenLibry **leer**.
    Deine Daten liegen dann weiterhin in `database/` und `images/`.

## Umziehen (freiwillig)

1. OpenLibry stoppen (`docker compose down` oder `pm2 stop openlibry`) und `database/`,
   `images/` und `.env` sichern.
2. Dateien verschieben. Lagen die Cover bei dir woanders (`COVERIMAGE_FILESTORAGE_PATH`,
   z.B. `./database`), verschiebe sie von dort.

    ```bash
    mkdir -p data/covers data/custom data/labels
    mv database/dev.db data/openlibry.db
    mv images/userimages data/userimages      # falls vorhanden
    mv images/*.jpg data/covers/
    cp -r database/custom/. data/custom/
    ```

3. Nur **eigene** oder geänderte Etikettendateien aus `data/custom/labels/` nach
   `data/labels/` verschieben, dann `data/custom/labels/` löschen. Die Standarddateien
   bringt OpenLibry selbst mit.
4. `DATABASE_URL`, `COVERIMAGE_FILESTORAGE_PATH` und `LABEL_CONFIG_DIR` aus der `.env`
   entfernen. Eigene Dateinamen (`REMINDER_TEMPLATE_DOC`, `USERID_LABEL_IMAGE`) kannst du
   behalten.
5. Mit Docker: in `docker-compose.yml` die beiden Volumes durch `./data:/data` ersetzen,
   dann `sudo chown -R 1000:1000 data`.
6. Starten und prüfen, ob Bücher, Cover und Fotos da sind. Danach kann `database/` weg.
