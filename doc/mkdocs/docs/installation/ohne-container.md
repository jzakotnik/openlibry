# Installation ohne Container (Node.js)

Diese Anleitung führt dich durch die Installation von OpenLibry direkt auf dem System – ideal für Raspberry Pi oder wenn du volle Kontrolle brauchst.

**Willst du HTTPS mit eigener Domain?** Folge erst dieser Anleitung, dann [nginx & SSL](nginx-ssl.md).

## Voraussetzungen

- Linux-System (Ubuntu, Debian, Raspberry Pi OS)
- Mindestens 1 GB RAM (2 GB empfohlen)
- 2 GB freier Speicherplatz

## Schritt 1: System vorbereiten

```bash
# System aktualisieren
sudo apt-get update
sudo apt-get upgrade -y

# Benötigte Pakete installieren
sudo apt install curl git -y
```

## Schritt 2: Node.js installieren

Wir empfehlen **Node.js 24 (LTS)**. Node.js 22 (ab 22.12) funktioniert auch noch, `npm install` zeigt dabei eine `EBADENGINE`-Warnung für die Webcam-Bibliothek. Wir installieren Node.js über das NodeSource-Repository:

```bash
# NodeSource Repository hinzufügen (Node 24 LTS)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -

# Node.js installieren
sudo apt-get install -y nodejs

# Prüfen
node --version
npm --version
```

Node sollte Version 24.x anzeigen.

!!! warning "Raspberry Pi mit 32-Bit"
    Node.js 24 gibt es nicht mehr für 32-Bit-ARM. Zeigt `uname -m` den Wert `armv7l`, installiere Raspberry Pi OS (64-bit) oder nimm Node.js 22 (`setup_22.x`).

## Schritt 3: OpenLibry herunterladen

```bash
# Repository klonen
git clone https://github.com/jzakotnik/openlibry.git
cd openlibry

# Environment-Datei erstellen
cp .env_example .env
```

## Schritt 4: Environment konfigurieren

Bearbeite die `.env`-Datei:

```bash
nano .env
```

Wichtige Einstellungen die Du einstellen solltest:

```env
AUTH_ENABLED=false
NEXTAUTH_SECRET=dein-geheimer-schluessel-hier
NEXTAUTH_URL=http://localhost:3000
DATABASE_URL=file:./database/dev.db
# Ordner wo die Bilder der Cover gespeichtert werden sollten:
COVERIMAGE_FILESTORAGE_PATH=./database
```

**Hinweise:**

- Generiere einen sicheren `NEXTAUTH_SECRET` mit `openssl rand -base64 32`
- Falls du OpenLibry über eine andere Adresse erreichst (z.B. IP-Adresse im Netzwerk oder Domain), passe `NEXTAUTH_URL` entsprechend an:
  ```env
  NEXTAUTH_URL=http://192.168.1.100:3000
  # oder mit Domain:
  NEXTAUTH_URL=https://bibliothek.meine-schule.de
  ```

## Schritt 5: Abhängigkeiten installieren

```bash
npm install
```

Auf einem Raspberry Pi kann das einige Minuten dauern.

## Schritt 6: Datenbank einrichten

```bash
# Prisma Client generieren
npx prisma generate

# Datenbank-Schema anwenden
npx prisma db push
```

## Schritt 7: OpenLibry starten

### Zum Testen (Entwicklungsmodus)

```bash
npm run dev
```

Öffne `http://localhost:3000` im Browser. Mit `Strg+C` beenden.

### Für Produktion

Für den Dauerbetrieb nutzen wir pm2 als Prozess-Manager:

```bash
# pm2 global installieren
sudo npm install -g pm2

# Produktions-Build erstellen
npm run build

# Mit pm2 starten
pm2 start npm --name "openlibry" -- start

# Autostart nach Neustart aktivieren
pm2 startup
pm2 save
```

## Schritt 8: Ersten Benutzer anlegen

1. Öffne `http://localhost:3000/auth/register`
2. Erstelle einen Admin-Benutzer
3. Bearbeite die `.env` und setze `AUTH_ENABLED=true`
4. Neu starten: `pm2 restart openlibry`

## pm2-Befehle

```bash
# Status anzeigen
pm2 status

# Logs anzeigen
pm2 logs openlibry

# Neu starten
pm2 restart openlibry

# Stoppen
pm2 stop openlibry

# Aus pm2 entfernen
pm2 delete openlibry
```

## Port-Freigabe

Falls eine Firewall installiert ist, muss Port 3000 freigegeben sein:

```bash
# Mit ufw (Ubuntu)
sudo ufw allow 3000

# Prüfen
sudo ufw status
```

Dann erreichbar unter `http://<IP-ADRESSE>:3000`.

## Raspberry Pi: Performance-Tipps

Auf einem Raspberry Pi kann OpenLibry etwas langsamer sein. Einige Tipps:

1. **Swap erhöhen** (bei wenig RAM):
   ```bash
   sudo nano /etc/dphys-swapfile
   # CONF_SWAPSIZE=1024 setzen
   sudo systemctl restart dphys-swapfile
   ```

2. **Build auf schnellerem Rechner**: Du kannst den Build auf einem schnelleren Computer erstellen und dann nur die fertigen Dateien auf den Pi kopieren.

3. **Caching**: Nach dem ersten Laden sind die meisten Seiten schneller, da Next.js cacht.

## Updates installieren

Zum Umstieg von einer älteren Node-Version siehe [Auf Node.js 24 umsteigen](upgrading.md#auf-nodejs-24-umsteigen).

```bash
cd ~/openlibry

# Neueste Version holen
git pull

# Abhängigkeiten aktualisieren
npm install

# Prisma Client neu generieren und Datenbank-Schema aktualisieren
npx prisma generate
npx prisma db push

# Neu bauen und starten
npm run build
pm2 restart openlibry
```

## Nächste Schritte

- [nginx & SSL einrichten](nginx-ssl.md) – Für HTTPS und eigene Domain
- [Konfiguration](../configuration/index.md) – Labels, Mahnungen, etc.
- [Upgrading](upgrading.md) – Auf neue Versionen aktualisieren