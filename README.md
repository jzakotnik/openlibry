# OpenLibry

**Die einfache und freie Software für die Schulbibliothek**

[![GitHub](https://img.shields.io/github/stars/jzakotnik/openlibry?style=social)](https://github.com/jzakotnik/openlibry)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![E2E Tests](https://github.com/jzakotnik/openlibry/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/jzakotnik/openlibry/actions/workflows/e2e.yml)
[![Docker](https://img.shields.io/docker/pulls/jzakotnik/openlibry)](https://hub.docker.com/r/jzakotnik/openlibry)
[![Discord](https://img.shields.io/badge/Discord-Community%20beitreten-5865F2?logo=discord&logoColor=white)](https://discord.gg/z35fw3Kc6q)

OpenLibry ist eine moderne, benutzerfreundliche Open-Source-Lösung für kleine Bibliotheken, insbesondere in Schulen. Die Software wurde speziell für den hektischen Alltag entwickelt, in dem Kinder Bücher ausleihen, zurückgeben und verwalten.

> 💬 **Community & Support:** Tritt unserem [Discord-Server](https://discord.gg/z35fw3Kc6q) bei, um Fragen zu stellen, dich mit anderen Nutzenden auszutauschen und Neuigkeiten zu OpenLibry zu erfahren.


[![Intro Video](https://img.youtube.com/vi/2UIFdA6Lqaw/maxresdefault.jpg)](https://youtu.be/2UIFdA6Lqaw?si=5YP4eNZX5wCBMmBJ)

*▶️ Klicke auf das Bild für ein 12-minütiges Intro-Video*

---

## 🚀 Quickstart

Mit Docker kannst du OpenLibry in wenigen Sekunden ausprobieren:

```bash
docker run --rm -p 3000:3000 \
  --name openlibry \
  -e NEXTAUTH_SECRET=wunschpunsch \
  -e SECURITY_HEADERS=insecure \
  -e COVERIMAGE_FILESTORAGE_PATH=/app/database \
  jzakotnik/openlibry:release
```

Öffne [http://localhost:3000](http://localhost:3000) – fertig!

> ⚠️ **Hinweis**: Dies ist zum Ausprobieren gedacht. Die Daten werden nach Beendigung gelöscht. Für eine produktive Installation siehe die [Installationsanleitung](https://openlibry.de/site/installation/).

---

## ✨ Features

| Feature | Beschreibung |
|---------|--------------|
| **Plattformunabhängig** | Läuft auf Computer, Tablet und Smartphone |
| **Intelligente Suche** | Echtzeit-Suchergebnisse während du tippst |
| **Barcode-Support** | Optimiert für schnelle Ausleihe mit Scanner |
| **Cover-Bilder** | Automatischer Import von Buchcovern |
| **Flexible Installation** | Raspberry Pi, Docker oder Cloud |
| **Datenübernahme** | Import aus OpenBiblio und Excel |

---

## 📸 Screenshots

<table>
  <tr>
    <td><img src="./doc/titel1.png" alt="Start-Screen" width="400"/><br/><em>Start-Screen</em></td>
    <td><img src="./doc/screen1.png" alt="Ausleih-Screen" width="400"/><br/><em>Ausleih-Screen</em></td>
  </tr>
  <tr>
    <td><img src="./doc/buch1.png" alt="Bücherverwaltung" width="400"/><br/><em>Bücherverwaltung</em></td>
    <td><img src="./doc/buchedit1.png" alt="Buch bearbeiten" width="400"/><br/><em>Buch bearbeiten</em></td>
  </tr>
</table>

---

## 📖 Dokumentation

Die vollständige Dokumentation findest du unter **[openlibry.de/site](https://openlibry.de/site/)**

| Thema | Beschreibung |
|-------|--------------|
| [🔧 Installation](https://openlibry.de/site/installation/) | Raspberry Pi, Docker, nginx |
| [⚙️ Konfiguration](https://openlibry.de/site/configuration/) | Ausleihzeiten, Labels, Mahnungen |
| [📖 Benutzerhandbuch](https://openlibry.de/site/user-guide/) | Tägliche Arbeit mit OpenLibry |
| [🔄 Import/Export](https://openlibry.de/site/import/) | Daten migrieren und sichern |
| [🛠️ API & Entwicklung](https://openlibry.de/site/development/) | Für Entwickler |
| [🧪 Tests](https://openlibry.de/site/development/testing/) | End-to-End-Tests einrichten, ausführen und schreiben |

---

## 🤝 Mitmachen & Unterstützen

OpenLibry entstand aus dem Bedarf einer Grundschule und wird ehrenamtlich weiterentwickelt.

**Du möchtest helfen?**

- 🐛 [Issues melden](https://github.com/jzakotnik/openlibry/issues) – Bugs oder Feature-Wünsche
- 💻 [Pull Requests](https://github.com/jzakotnik/openlibry/pulls) – Code beitragen
- 💬 [Discord](https://discord.gg/z35fw3Kc6q) – Austausch mit der Community, Hilfe & Neuigkeiten
- 📧 [info@openlibry.de](mailto:info@openlibry.de) – Fragen & Hosting-Unterstützung
- ☕ [Ko-Fi](https://ko-fi.com/jzakotnik) – Projekt finanziell unterstützen

---

<p align="center">
  <strong>OpenLibry</strong> – Entwickelt mit ❤️ für Schulbibliotheken und ehrenamtliche Helfer
</p>
