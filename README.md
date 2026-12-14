# Russisch-Express

Lern-App für Deutschsprachige: Russisch **lesen, schreiben und hören verstehen** – als Spiel auf einer Reise mit der Transsibirischen Eisenbahn von Moskau nach Wladiwostok. Installierbare Web-App (PWA), nach dem ersten Laden komplett offline, ohne Konto und ohne Server.

**Stand: Etappe 1** – Station Moskau (Buchstaben-Gruppen 1 und 2, 7 Lektionen), Audio mit Stumm-Modus, XP/Level/Ränge, Combo, Tages-Streak mit Freeze, Revanche, Sicherung/Import.

## Entwickeln

```powershell
npm install
npm run dev        # lokal auf http://localhost:5173/
npm test           # Unit-Tests (XP, Streak, Wiederholung, Inhalte, Sicherung)
npm run build      # Produktions-Build nach dist/
```

Weitere Skripte:

- `node scripts/make-icons.mjs` – erzeugt die PNG-Icons aus `public/favicon.svg`.
- `node scripts/offline-check.mjs <url>` – prüft im installierten Edge: Service Worker, Flugmodus, Runde spielen, Fortschritt bleibt.
- `node scripts/shots.mjs <url> <ordner>` – Screenshots in iPhone-Größe, hell und dunkel.

## Inhalte

Alle Lerninhalte liegen als JSON in `src/content/`:

| Datei | Inhalt |
| --- | --- |
| `letters.json` | Buchstaben mit Laut und Merksatz |
| `words.json` | Wörter mit Betonung (U+0301), Lautschrift, Übersetzung, Prüfstatus |
| `stations.json` | Stationen und Lektionen |
| `bear-lines.json` | Sprüche des Bären |

`npm test` prüft u. a., dass jedes Wort nur Buchstaben enthält, die bis zu seiner Lektion eingeführt sind, und dass mehrsilbige Wörter ein Betonungszeichen haben. Unsichere Einträge bekommen `"geprueft": false`.

## Veröffentlichen mit GitHub Pages

Die Seite wird bei jedem Push auf `main` automatisch gebaut und veröffentlicht (`.github/workflows/deploy.yml`). Der Unterpfad folgt dem Repo-Namen, die Adresse lautet `https://<benutzer>.github.io/<repo>/`.

**Öffentlich sichtbar** sind Code, Lerninhalte, Commit-Verlauf, Benutzername und Repo-Name. **Nicht** öffentlich ist dein Lernfortschritt: Er liegt nur im Browser deines Geräts.

## Fortschritt und Updates

- Fortschritt liegt in IndexedDB (Dexie). Das Schema ist versioniert (`src/db/db.ts`): Bestehende Versionen werden nie geändert, neue kommen als `version(n+1)` dazu.
- Ein App-Update tauscht nur Dateien aus, die Datenbank bleibt unangetastet. Neue Versionen werden angeboten („Aktualisieren"), nie mitten in einer Runde eingespielt.
- Unter *Mehr → Sicherung* lässt sich der Fortschritt als JSON exportieren und wieder einspielen.
