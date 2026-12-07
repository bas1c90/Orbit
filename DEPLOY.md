# Installation auf Handy & Laptop

Die App läuft kostenlos auf **GitHub Pages**. Claude kann sie danach jederzeit über GitHub aktualisieren:
Jede Änderung auf `main` wird automatisch gebaut und veröffentlicht (`.github/workflows/deploy.yml`).

## 1. GitHub einrichten (einmalig, ca. 5 Minuten)
1. Kostenloses Konto auf https://github.com anlegen (falls noch nicht vorhanden).
2. Neues Repository anlegen, z. B. `command-center` (öffentlich – für GitHub Pages im Gratis-Tarif nötig;
   der Code enthält keine persönlichen Daten, die bleiben auf deinem Gerät).
3. GitHub mit Claude verbinden: https://claude.ai/connect-github – dabei die Claude GitHub App für dieses Repository erlauben.
4. Claude Bescheid geben – Claude lädt den Code hoch.
5. Im Repository: **Settings → Pages → Source: „GitHub Actions“** auswählen.

Nach 1–2 Minuten ist die App erreichbar unter `https://DEIN-NAME.github.io/command-center/`.

## 2. Auf dem iPhone installieren
1. Die Adresse in **Safari** öffnen.
2. Teilen-Symbol → **„Zum Home-Bildschirm“** → Hinzufügen.
3. Ab jetzt über das App-Symbol starten (Vollbild, funktioniert auch offline).

## 3. Auf dem Laptop installieren
- **Chrome / Edge:** Adresse öffnen → Installieren-Symbol rechts in der Adresszeile (oder Menü → „App installieren“).
- **Safari (Mac):** Ablage → „Zum Dock hinzufügen“.

## 4. News-Proxy (optional, für Nachrichten)
Viele Nachrichtenseiten erlauben den direkten Abruf aus dem Browser nicht. Ein eigener kleiner Proxy löst das:
1. Kostenloses Konto auf https://dash.cloudflare.com anlegen.
2. **Workers & Pages → Create → Worker** → Namen vergeben → Deploy → **Edit code**.
3. Inhalt von `worker/news-proxy.js` einfügen, in Zeile `ALLOWED_ORIGIN` deine Adresse eintragen
   (z. B. `https://DEIN-NAME.github.io`, ohne Pfad und ohne `/` am Ende) → **Deploy**.
4. In der App: **Einstellungen → News → Proxy**: `https://DEIN-WORKER.DEIN-KONTO.workers.dev/?url={url}`

## Updates
- Wünsche einfach Claude sagen. Claude ändert den Code und lädt ihn auf GitHub hoch – die App aktualisiert sich
  beim nächsten Öffnen automatisch (ggf. einmal schließen und neu öffnen).

## Wichtig: Deine Daten
- Alle Daten liegen **nur auf dem jeweiligen Gerät** (IndexedDB). Handy und Laptop synchronisieren sich (noch) nicht.
- Übertragen/sichern: **Einstellungen → Daten → Exportieren**, auf dem anderen Gerät **Importieren**.
- Auf dem iPhone: Die App regelmäßig benutzen oder ab und zu exportieren – iOS kann Daten von Web-Apps löschen,
  die lange nicht geöffnet wurden.
