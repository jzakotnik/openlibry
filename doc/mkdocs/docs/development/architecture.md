# Architektur

Technischer Überblick über OpenLibry.

## Überblick

[![Architekturdiagramm von OpenLibry: Nutzung, Frontend, API, Fachlogik, Daten, Integrationen, Dokumente und Betrieb](../assets/architektur.svg)](../assets/architektur.svg)

*Ein Klick auf das Diagramm öffnet es in voller Größe.*

## Tech-Stack

| Schicht | Technologie |
|---------|-------------|
| **Frontend** | React 19, Shadcn/ui, Tailwind |
| **Backend** | Next.js 16 (Pages Router) |
| **Datenbank** | SQLite via Prisma ORM 7 |
| **PDF-Generierung** | @react-pdf/renderer |
| **Authentifizierung** | NextAuth.js |

## Projektstruktur

```
openlibry/
├── components/        # React-Komponenten
│   ├── book/         # Bücher-Komponenten
│   ├── user/         # Nutzer-Komponenten
│   ├── rental/       # Ausleihe-Komponenten
│   └── layout/       # Layout-Komponenten
├── hooks/            # Eigene React-Hooks
├── pages/            # Next.js Pages
│   ├── api/          # API-Routen
│   │   ├── book/     # Buch-Endpunkte
│   │   ├── user/     # Nutzer-Endpunkte
│   │   └── report/   # Report-Endpunkte
│   ├── book/         # Bücher-Seiten
│   ├── user/         # Nutzer-Seiten
│   ├── rental/       # Ausleihe-Seiten
│   └── reports/      # Report-Seiten
├── entities/         # Datenbank-Typen und Queries
├── lib/              # Fachlogik und Hilfsfunktionen
│   ├── isbn-services/ # ISBN-Suche
│   ├── labels/       # Etiketten
│   ├── spreadsheet/  # Excel- und ODS-Formate
│   └── utils/        # Hilfsfunktionen
├── prisma/           # Prisma Schema und Migrationen
├── public/           # Statische Dateien
├── tests/            # Unit- und API-Tests (Vitest)
├── cypress/          # E2E-Tests
├── database/         # SQLite-Datenbank und eigene Vorlagen
└── proxy.ts          # Login-Prüfung und Security-Header
```

## Datenfluss

```
Lesen beim Seitenaufruf:  Browser → getServerSideProps → entities/ → Prisma → SQLite
Aktionen im Browser:      Browser → proxy.ts → API-Route → entities/ → Prisma → SQLite
```

## Wichtige Konzepte

### Server-Side Rendering

Seiten werden serverseitig gerendert (`getServerSideProps`), was die initiale Ladezeit verbessert.

### API-Routes

Änderungen und Abfragen aus dem Browser laufen über `/api/*`-Endpunkte.

### Prisma ORM

Datenbank-Zugriff über typsicheres Prisma-Schema.

## Datenmodell

Hauptentitäten:

- **Book**: Bücher mit allen Metadaten
- **User**: Bibliotheksnutzer
- **Rental**: Ausleihen (als Status in Book)
- **LoginUser**: Konten für die Anmeldung
- **Audit**: Aktivitätsprotokoll

Siehe [Datenmodell](../reference/data-model.md) für Details.
