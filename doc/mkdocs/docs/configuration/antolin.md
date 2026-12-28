# Antolin-Integration

Verbinde OpenLibry mit der Antolin-Datenbank für Leseförderung.

## Was ist Antolin?

[Antolin](https://antolin.westermann.de/) ist ein Leseförderungsprogramm des Westermann Verlags. Schüler können zu gelesenen Büchern Quizfragen beantworten und Punkte sammeln.

## So funktioniert die Integration

OpenLibry kann Bücher mit Antolin-Informationen anreichern:

- Auf der Buchseite siehst du, ob das Buch bei Antolin gelistet ist
- Passende Antolin-Klassenstufen werden angezeigt
- Du kannst Schlagworte automatisch ergänzen

## Einrichtung

### 1. Antolin-Daten besorgen

Der Westermann Verlag stellt die Gesamtliste auf der Seite
[Titel-Listen](https://antolin.westermann.de/all/info/titel-listen.jsp) bereit.
Lade dort die Datei `antolingesamt-utf8.csv` herunter und speichere sie unter
dem Namen `antolingesamt.csv` (siehe unten). Die Datei ohne `-utf8`
funktioniert auch, enthielt aber im Dezember 2026 weniger Titel.

### 2. Datei einbinden

1. Erstelle den Ordner `database/custom/antolin/`
2. Speichere die Datei als `antolingesamt.csv`

```bash
mkdir -p database/custom/antolin
cp downloaded_file.csv database/custom/antolin/antolingesamt.csv
```

Ein Neustart ist nicht nötig, auch nicht nach dem Austausch der Datei. Der
bisherige Ort `public/antolin/` wird weiterhin gelesen.

## Verwendung

Öffne ein Buch. Steht seine ISBN in der Antolin-Liste, erscheint oben rechts auf
dem Cover ein Antolin-Zeichen. Fährst du mit der Maus darüber, siehst du die
Klassenstufe (sofern in der Liste angegeben). Gibt es zu einer ISBN mehrere
Quiz, zählt die Klassenstufe des meistgelesenen.

## Matching

Verglichen wird ausschließlich die ISBN. ISBN-10 und ISBN-13 sowie
Schreibweisen mit und ohne Bindestriche gelten als gleich.

!!! info "Ohne ISBN kein Treffer"
    Bücher ohne gespeicherte ISBN werden nicht geprüft. Eine andere Ausgabe
    desselben Titels hat eine andere ISBN und wird nur erkannt, wenn auch sie in
    der Liste steht.

## Schlagworte hinzufügen

Du kannst Antolin-Klassenstufen als Schlagworte hinzufügen:

- `Antolin-1` für 1. Klasse
- `Antolin-2` für 2. Klasse
- etc.

So können Kinder (oder Helfer) leicht nach passenden Büchern filtern.

## Ohne Antolin-Abo?

Du kannst die Integration trotzdem nutzen, um zu sehen, welche Bücher bei Antolin verfügbar sind – auch ohne selbst ein Antolin-Abo zu haben.

## Tipps

### Regelmäßig aktualisieren

Westermann aktualisiert die Antolin-Datenbank regelmäßig. Lade etwa einmal im Jahr eine neue CSV herunter.

### Kennzeichnung in der Bibliothek

Viele Schulen kleben einen Antolin-Aufkleber auf Bücher, die in Antolin verfügbar sind.

## Nächste Schritte

- [Bücherverwaltung](../user-guide/book-management.md) – Bücher bearbeiten
- [Schlagworte](../user-guide/book-management.md#schlagworte) – Bücher organisieren
