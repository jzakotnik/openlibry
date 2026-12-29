# OpenLibry aktualisieren

Diese Anleitung zeigt, wie du OpenLibry auf eine neue Version aktualisierst.

## Vor dem Update

1. **Backup erstellen!** Sichere die Datenbank:
   ```bash
   cp data/openlibry.db data/openlibry.db.backup-$(date +%Y%m%d)
   ```
   Ältere Installationen haben die Datei unter `database/dev.db`. Sie nutzen ihre Ordner auch nach dem Update weiter, siehe [Datenordner](data-folder.md#installationen-aus-alteren-versionen). Die Befehle auf dieser Seite gehen von diesen Installationen aus.

2. [Release Notes](https://github.com/jzakotnik/openlibry/releases) lesen – gibt es Breaking Changes?

## Einmalig beim Update auf den Datenordner (ohne Docker)

Bricht `git pull` mit `Your local changes ... would be overwritten` ab und nennt Dateien unter
`database/custom/labels/`, hast du eine mitgelieferte Etikettendatei geändert (z.B. im Editor
gespeichert). Es ist dabei noch nichts verändert. Sichere deine Fassung und lege sie nach dem
Update zurück:

```bash
cp -r database/custom/labels ../labels-sicherung
git checkout -- database/custom/labels
git pull
mkdir -p database/custom/labels
cp -r ../labels-sicherung/. database/custom/labels/
```

## Container-Installation

```bash
cd ~/openlibry

# Neues Image holen
docker compose pull

# Container mit neuem Image starten
docker compose up -d

# Alte Images aufräumen (optional)
docker image prune
```

Das war's. Die Datenbank wird automatisch migriert.

## Installation ohne Container

```bash
cd ~/openlibry

# Änderungen sichern (falls vorhanden)
git stash

# Neueste Version holen
git pull

# Gesicherte Änderungen wieder anwenden
git stash pop

# Abhängigkeiten aktualisieren
npm install

# Datenbank-Schema aktualisieren
npx prisma db push

# Neu bauen
npm run build

# Neu starten
pm2 restart openlibry
```

## Auf Node.js 24 umsteigen

Der Umstieg ist empfohlen, aber noch nicht Pflicht. Er betrifft nur Installationen ohne Container, das Docker-Image bringt Node.js selbst mit.

!!! warning "32-Bit-ARM"
    Node.js 24 gibt es nicht für 32-Bit-ARM. Zeigt `uname -m` den Wert `armv7l`, brauchst du zuerst ein 64-Bit-Betriebssystem.

### Mit nvm und pm2

pm2 merkt sich für jeden Prozess den vollen Pfad zu der Node-Version, mit der er gestartet wurde. `nvm alias default` und `pm2 restart` ändern daran nichts. Jeder Prozess muss einmal gelöscht und neu gestartet werden.

**1. Prüfen, was womit läuft**

```bash
pm2 jlist | node -e 'for (const p of JSON.parse(require("fs").readFileSync(0))) console.log(p.pm2_env.node_version, p.name, p.pm2_env.pm_cwd)'
```

Wo schon `24.x` steht, ist nichts zu tun.

**2. Einmal pro Server: Prozessliste sichern, Node 24 und pm2**

```bash
pm2 save
cp ~/.pm2/dump.pm2 ~/pm2-dump.backup
PM2_VERSION=$(pm2 -v)            # Version des laufenden pm2
nvm install 24
nvm alias default 24
nvm use 24
npm install -g pm2@$PM2_VERSION
```

`pm2 update` ist für den Umstieg nicht nötig. Es beendet den pm2-Dienst mit allen Apps und startet ihn neu; dabei kann die Prozessliste leer bleiben.

!!! tip "Alle Apps aus `pm2 list` verschwunden?"
    Führe dann **kein** `pm2 save` aus, sondern stelle die Liste wieder her:

    ```bash
    cp ~/pm2-dump.backup ~/.pm2/dump.pm2
    pm2 resurrect
    ```

**3. Pro Installation**

Notiere vorher, wie der Prozess gestartet wurde. `pm2 delete` vergisst diese Angaben.

```bash
pm2 show openlibry                          # "script path" und "script args"
pm2 env <id> | grep -E "^(PORT|HOST)"       # <id> steht in pm2 list
```

Dann umstellen. Die App ist vom Stoppen bis zum Neustart nicht erreichbar.

```bash
cd /pfad/zur/installation                   # "exec cwd" aus pm2 show
nvm use 24
pm2 stop openlibry
cp database/dev.db database/dev.db.backup-$(date +%Y%m%d)
git pull
npm ci                                      # baut native Module für Node 24 neu
npx prisma generate
npx prisma db push
npm run build
pm2 delete openlibry
pm2 start node_modules/.bin/next --name openlibry -- start
pm2 save
```

Hatte der Prozess einen eigenen Port, setze ihn beim Start davor: `PORT=3020 pm2 start ...`. Wurde er mit `pm2 start npm --name openlibry -- start` angelegt, verwende wieder diesen Befehl.

`npm ci` darf nicht ausgelassen werden: Module wie `better-sqlite3` sind für eine bestimmte Node-Version übersetzt. Sonst steht im Log `NODE_MODULE_VERSION`.

**4. Autostart erneuern**

Auch der Autostart von pm2 zeigt noch auf die alte Node-Version. Schreibe ihn neu:

```bash
pm2 save
pm2 startup       # gibt einen sudo-Befehl aus, diesen ausführen
```

Führe dafür kein `pm2 unstartup` aus: Es stoppt den pm2-Dienst und damit alle Apps.

Entferne die alte Node-Version erst, wenn in Schritt 1 keine App mehr damit läuft.

### Mit NodeSource (apt)

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs

cd ~/openlibry
pm2 stop openlibry
git pull
npm ci
npx prisma generate
npx prisma db push
npm run build
pm2 restart openlibry
```

## Nach dem Update

1. Anwendung im Browser testen
2. Einloggen prüfen
3. Eine Test-Ausleihe durchführen

## Rollback bei Problemen

### Container

```bash
# Vorherige Version starten
docker compose down
docker run -p 3000:3000 ... jzakotnik/openlibry:1.2.3  # alte Version

# Datenbank-Backup zurückspielen
cp database/dev.db.backup-DATUM database/dev.db
```

### Ohne Container

```bash
# Auf vorherigen Commit zurück
git log --oneline -10  # Commit-ID finden
git checkout <commit-id>

# Oder auf ein Tag
git checkout v1.2.3

# Datenbank-Backup zurückspielen
cp database/dev.db.backup-DATUM database/dev.db

# Neu bauen und starten
npm install
npm run build
pm2 restart openlibry
```

## Automatische Updates (optional)

Für Mutige: Ein Cronjob, der wöchentlich prüft und aktualisiert.

**Warnung**: Nur für unkritische Installationen. Besser manuell prüfen!

```bash
# Beispiel-Skript für Container
#!/bin/bash
cd ~/openlibry
docker compose pull
docker compose up -d
```
