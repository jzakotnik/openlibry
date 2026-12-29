# Container-Installation (Docker)

Diese Anleitung führt dich durch die Installation von OpenLibry mit Docker. Am Ende läuft OpenLibry unter `http://localhost:3000` oder auf dem entsprechenden host wie `http://raspberrypi:3000`. 

**Willst du HTTPS mit eigener Domain?** In dem Fall ist es sinnvoll einen Reverse Proxy zu nutzen, der die SSL Verbindung aufbaut und sie an den OpenLibry Server weiterleitet. Folge erst dieser Anleitung, und danach [nginx & SSL](nginx-ssl.md).

## Voraussetzungen

- Linux-Server oder Desktop (Ubuntu, Debian, Raspberry Pi OS)
- Mindestens 2 GB RAM
- 2 GB freier Speicherplatz

## Schritt 1: Docker installieren

Falls Docker noch nicht installiert ist:

```bash
# System aktualisieren
sudo apt-get update
sudo apt-get upgrade -y

# Docker-Repository einrichten
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu jammy stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Docker installieren
sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin -y

# Benutzer zur Docker-Gruppe hinzufügen
sudo usermod -aG docker ${USER}
```

**Wichtig**: Nach der Installation einmal abmelden und neu anmelden, damit die Gruppenänderung aktiv wird.

Prüfen, ob Docker läuft:

```bash
docker --version
sudo systemctl is-active docker
```

## Schritt 2: OpenLibry vorbereiten und konfigurieren

Im Unterschied zur temporären Installation bleibt hier alles in einem Ordner auf dem Server, auch wenn der Container gelöscht oder aktualisiert wird: Datenbank, Cover, Fotos und eigene Vorlagen liegen in `data/` (siehe [Datenordner](data-folder.md)). Er muss für den Container schreibbar sein. Falls etwas nicht funktioniert, ist es in 90% der Fälle ein Permission-Problem.

!!! note "Version"
    Diese Anleitung gilt ab der ersten Version nach 1.13.

```bash
# Verzeichnis erstellen
mkdir -p ~/openlibry
cd ~/openlibry

# Datenordner anlegen, node user ist typischerweise uid 1000, nicht root!
mkdir -p data
sudo chown -R 1000:1000 data
```

Erstelle eine `.env` Datei im openlibry folder, entweder über diesen [Link](https://github.com/jzakotnik/openlibry/blob/main/.env_example)
```sh
wget -O .env https://raw.githubusercontent.com/jzakotnik/openlibry/main/.env_example
``` 

In der `.env` Datei ist die Konfiguration gespeichert, z.B. welche Domain, wie die Anmeldung aussieht oder wie die Schule heisst. Du kannst diese jederzeit anpassen und den Container danach neu starten. Falls Du Authentifizierung mit Login verwendest musst Du die entsprechende Domain hier einsetzen:
```
NEXTAUTH_URL=http://<domain>:3000
```
damit die URL nach dem Login korrekt aufgerufen wird.


Erstelle eine `docker-compose.yml`:
```yaml
services:
  openlibry:
    image: jzakotnik/openlibry:release
    container_name: openlibry
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/data
    env_file:
      - .env
```

Starten:

```bash
docker compose up -d
```

OpenLibry läuft jetzt unter `http://<domain>:3000` und startet automatisch nach einem Neustart.

## Schritt 3: Ersten Benutzer anlegen

1. Öffne `http://<domain>:3000/auth/register`
2. Erstelle einen Admin-Benutzer
3. Bearbeite die `.env` und setze `AUTH_ENABLED=true`
4. Container neu starten: `docker compose up -d` (`docker compose restart` liest die geänderte `.env` nicht neu ein)

## Eigene Vorlagen anpassen

Lege eigene Dateien (Mahnschreiben, Ausweis-Hintergrund, Login-Bild, Antolin-Liste, …) unter `~/openlibry/data/custom/` ab. Die Namen stehen auf der Seite [Datenordner](data-folder.md). Ein Neustart ist dafür nicht nötig.

```bash
cp /pfad/zu/meine_mahnung.docx ~/openlibry/data/custom/mahnung-template.docx

# Nach Änderungen an der .env dagegen:
docker compose up -d
```

## Nützliche Befehle

```bash
# Status anzeigen
docker compose ps

# Logs anzeigen
docker compose logs -f

# Stoppen
docker compose stop

# Stoppen und Container entfernen
docker compose down

# Update auf neue Version
docker compose pull
docker compose up -d
```

## Speicherplatz aufräumen

Bei vielen Experimenten können alte Images Speicherplatz belegen:

```bash
# Ungenutzte Images löschen
docker image prune -a

# Builder-Cache leeren
docker builder prune
```

## Berechtigungsprobleme?

Falls der database-Ordner nicht erstellt werden kann:

```bash
# Benutzer-ID im Container herausfinden
docker run --rm --entrypoint sh jzakotnik/openlibry:latest -c 'id -u'

# Ordner mit korrekten Rechten erstellen
mkdir -p database
sudo chown -R 1000:1000 database
```

## Nächste Schritte

- [nginx & SSL einrichten](nginx-ssl.md) – Für HTTPS und eigene Domain
- [Konfiguration](../configuration/index.md) – Labels, Mahnungen, etc.
- [Upgrading](upgrading.md) – Auf neue Versionen aktualisieren