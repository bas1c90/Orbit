# Orbit

Dein Tag im Blick: Ziele, Planung, Routinen, Notizen und News.

Persönliche Kommandozentrale als **Progressive Web App**: Ziele, Aufgaben, Deadlines, Kalender, Routinen, News und Insights – im iOS-Stil, Mobile First, vollständig lokal.

## Start

```bash
npm install
npm run dev        # Entwicklung: http://localhost:5173
npm run build      # Produktions-Build nach dist/ (inkl. Service Worker)
npm run preview    # Build lokal testen: http://localhost:4173
```

`dist/` ist eine rein statische Seite (relative Pfade, Hash-Routing) und läuft auf jedem Static Host
(GitHub Pages, Netlify, Cloudflare Pages, eigener Webserver). Für die Installation als App ist **HTTPS** nötig.

**Installation:** iPhone → Safari → Teilen → „Zum Home-Bildschirm“. Android/Chrome, Windows/macOS (Chrome, Edge) → Installieren-Symbol in der Adressleiste.

## Funktionsumfang

| Bereich | Inhalt |
|---|---|
| **Home** | Begrüßung, Datum, Tagesfortschritt, Tagesübersicht, Top-Aufgaben, Deadlines, Termine, Ziele, Meilensteine, Routinen, News, Mitteilungen, Schnellzugriffe. Widgets ein-/ausblenden, sortieren (Pfeile bzw. Drag & Drop am Desktop), Breite wählen. |
| **Ziele** | Kurz-/langfristig (Tag, Woche, Monat, Wochen, Jahr, mehrjährig), Kategorien, Priorität, Status, Start/Deadline, Fortschritt (manuell oder automatisch aus Meilensteinen, Zwischenzielen, Aufgaben), Meilensteine, Zwischenziele, Verknüpfungen, Notizen, Historie mit Verlaufsdiagramm, Überfällig-Erkennung, Archivieren, Duplizieren, Zielerreichung dokumentieren. |
| **Planung → Aufgaben** | Ansichten Heute, Woche, Alle, Überfällig, Kanban (Drag & Drop/Statusmenü), Kalender, Erledigt. Priorität, Kategorie, Deadline + Uhrzeit, geplant für, Wiederholung, Erinnerung, Checklisten, Zeitaufwand, Zielverknüpfung, Suche & Filter, Rückgängig. |
| **Planung → Kalender** | Tag/Woche/Monat im Apple-Kalender-Stil, wiederkehrende Termine (inkl. einzelne Vorkommen löschen), mehrtägige/ganztägige Termine, Deadlines und Meilensteine integriert, Kategorienfilter. |
| **Planung → Routinen** | Feste Wochentage oder x-mal pro Woche, abhaken (auch rückwirkend), Streaks, Rekord, Quote, Heatmap, Erinnerungszeit, pausieren/archivieren. |
| **News** | Daily (Top 5), Weekly (Rückblick, Themenblöcke, Ausblick), Alle, Gemerkt. Themenfilter, Sortierung, gelesen/gespeichert/Favorit, Duplikat- und Ereigniserkennung über Quellen hinweg, Relevanzbewertung, Veröffentlichungs- vs. Ereignis- vs. Abrufdatum, Originalquelle & Link, weitere Artikel zum Thema. |
| **Insights** | KPIs, Aufgaben pro Woche, Produktivität über 12 Monate, Routinen-Entwicklung, Zeitaufwand pro Kategorie, Zielerreichung nach Kategorie, langfristige Ziele; jeweils auch als Tabelle. |
| **Mitteilungen** | Deadline naht, überfällig, Tagesziel, Wochenziel verfehlt, neuer News-Überblick, Meilenstein, Termin (auch neu angelegt), Erinnerungen, Routinen. Einzeln konfigurierbar, optional als Browser-Mitteilung. |
| **Einstellungen** | Hell/Dunkel/Automatisch, Akzentfarbe, Textgröße, Bewegung/Transparenz reduzieren, Widgets, Standardansichten, Interessen (Schlüsselwörter, Gewichtung, eigene Themen), News-Proxy, Auto-Aktualisierung, Export/Import (zusammenführen/ersetzen), tägliche lokale Schnappschüsse, Speicherinfo, dauerhaften Speicher anfragen, alles löschen. |

## News – wichtig

Es werden **keine Nachrichten erzeugt oder simuliert**. Inhalte stammen ausschließlich aus RSS/Atom/JSON-Quellen, die du
selbst hinzufügst (Vorschläge sind hinterlegt). Die „Zusammenfassung“ ist der Teaser der Quelle und wird als solcher gekennzeichnet.

Viele Nachrichtenseiten erlauben **keinen direkten Abruf aus dem Browser (CORS)**. Dann zeigt die Quelle einen Fehler. Lösung:
einen eigenen kleinen Proxy/Server betreiben und unter *Einstellungen → News-Quellen & Abruf* eintragen
(`https://dein-server/feed?url=` oder mit Platzhalter `{url}`). Beispiel als Cloudflare Worker:

```js
export default {
  async fetch(req) {
    const url = new URL(req.url).searchParams.get('url');
    if (!url || !/^https?:\/\//.test(url)) return new Response('bad request', { status: 400 });
    const r = await fetch(url, { headers: { 'User-Agent': 'PersonalCommandCenter/1.0' } });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/xml', 'Access-Control-Allow-Origin': '*' } });
  },
};
```

(Am besten den Worker auf deine eigene Origin beschränken.) Ein Server-Endpunkt, der JSON im Format `{ items: [...] }` oder
`{ articles: [...] }` liefert, wird ebenfalls verstanden – damit lassen sich später News-APIs oder KI-Zusammenfassungen anbinden.

## Architektur

```
src/
  types.ts                 Domänenmodell (alle Entitäten mit id/createdAt/updatedAt → sync-fähig)
  db/db.ts                 IndexedDB (Dexie), versioniertes Schema
  db/repo.ts               Repository: alle Schreibzugriffe, Fortschrittsberechnung, Aktivitäts-Log
  lib/settings.ts          Kleine Einstellungen (LocalStorage, useSyncExternalStore)
  lib/recurrence.ts        Wiederholungsregeln (täglich/wöchentlich mit Wochentagen/monatlich/jährlich)
  lib/routines.ts          Streaks, Quoten
  lib/notifications.ts     Deterministische Ableitung von Mitteilungen + Browser-Notifications
  lib/news/                Parser (RSS/Atom/RDF/JSON), Relevanz, Clustering, Abrufdienst, Quellen-Vorschläge
  lib/backup.ts            Export/Import/Schnappschüsse/Reset
  components/ui|layout     Designsystem (Listen, Sheets, Toggles, Segmented Control, Ringe …), Tab-Bar/Sidebar, Large-Title-Seiten
  features/*               Home, Ziele, Aufgaben, Kalender, Routinen, News, Insights, Mitteilungen, Einstellungen, Editoren
```

**Erweiterungspunkte**
- *Benutzerkonten & Cloud-Sync*: alle Schreibvorgänge laufen über `db/repo.ts` → dort eine Outbox/Sync-Queue ergänzen; `updatedAt` erlaubt Last-Write-Wins.
- *Google/Apple Kalender*: `CalendarEvent.source` / `externalId` sind vorgesehen; ein Adapter (Google Calendar API bzw. CalDAV/ICS) schreibt in `db.events`.
- *Automatische News & Push*: Server-Endpunkt liefert JSON (s. o.) bzw. Web Push (VAPID); der Service Worker ist bereits registriert.
- *KI-Zielplanung*: Ziele besitzen Meilensteine und Zwischenziele – ein KI-Dienst kann diese Struktur direkt befüllen.

## Datenschutz

Keine Server, kein Konto, kein Tracking. Daten liegen in IndexedDB/LocalStorage dieses Browsers. Externe Anfragen nur an selbst
gewählte News-Quellen (bzw. deinen Proxy). Export, Import und vollständige Löschung jederzeit in den Einstellungen.
Hinweis: Auf iOS kann Safari Website-Daten nach längerer Nichtnutzung entfernen – als installierte Home-Bildschirm-App ist das
deutlich robuster; regelmäßige Exporte werden trotzdem empfohlen.
