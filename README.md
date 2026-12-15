# Russisch-Express

Lern-App für Deutschsprachige: Russisch **lesen, schreiben und hören verstehen** – als Spiel auf einer Reise mit der Transsibirischen Eisenbahn von Moskau nach Wladiwostok. Installierbare Web-App (PWA), nach dem ersten Laden komplett offline, ohne Konto und ohne Server.

**Stand: Etappe 1–4** – Moskau bis Jekaterinburg (5 Stationen, 31 Lektionen, alle 33 Buchstaben, 162 Wörter, 43 Sätze/Mini-Dialoge). Lesen, Schreiben (Wörter bauen, Tippen mit eingebauter Tastatur, Diktat) und Hören, Wiederholung nach FSRS, kleine Grammatik-Häppchen, Spickzettel. Spiel-Schicht: XP/Level/Ränge, Combo, Streak mit Freeze, Revanche, Tages- und Wochenaufgaben, Rubel, Laden (Kleidung, Farben, Wagen), Truhen (nur als Belohnung), Bosse je Station mit Postkarten-Album, Erfolge. Omsk bis Wladiwostok sind als gesperrte Stationen angedeutet und folgen später.

## Entwickeln

```powershell
npm install
npm run dev        # lokal auf http://localhost:5173/
npm test           # Unit-Tests (XP, Streak, Wiederholung, Inhalte, Lehrplan, Aufgaben, Laden, Truhen, Boss, Sicherung)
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
| `letters.json` | Buchstaben mit Laut, Merksatz und Hörwörtern (`hear`) samt Verwechslungen (`conf`) |
| `words.json` | Wörter mit Betonung (U+0301), Lautschrift, Übersetzung, Prüfstatus |
| `phrases.json` | Sätze und Mini-Dialoge (Fahrkartenschalter, Durchsagen) |
| `stations.json` | Stationen, Lektionen, Grammatik-Häppchen, Bosse |
| `postcards.json` | Postkarten fürs Album (eine je Boss) |
| `shop.json` | Laden: Kleidung, Farben, Wagen mit Preisen |
| `bear-lines.json` | Sprüche des Bären |

`npm test` prüft u. a., dass jedes Wort nur Buchstaben enthält, die bis zu seiner Lektion eingeführt sind, und dass mehrsilbige Wörter ein Betonungszeichen haben. Außerdem: rein kyrillische Schreibweise (keine lateinischen Doppelgänger wie ó), Hörübungen mit gültigen Verwechslungen, Bosse und Postkarten für jede freigeschaltete Station. Unsichere Einträge bekommen `"geprueft": false` (in der App mit ⚠️). **Alle neuen Wörter und Sätze wurden von der KI erstellt – bitte stichprobenartig in einem Wörterbuch gegenprüfen.**

## Schreiben

Geschrieben wird mit Wörtern und Sätzen: Wörter aus Buchstaben-Kacheln bauen, Sätze aus Wort-Kacheln, später mit der eingebauten Tastatur tippen (Raster oder echtes Russisch-Layout) und als Diktat. Ein Nachspuren von Buchstaben mit dem Finger gab es kurz, es wurde nach dem ersten Test auf dem iPhone wieder entfernt (brachte nichts). Schreibschrift siehst du weiter bei den Buchstaben und im Spickzettel, um Handschrift lesen zu können. Alte Schreibkarten einzelner Buchstaben bleiben in der Datenbank, werden aber nicht mehr abgefragt oder gezählt.

## Veröffentlichen mit GitHub Pages

Die Seite wird bei jedem Push auf `main` automatisch gebaut und veröffentlicht (`.github/workflows/deploy.yml`). Der Unterpfad folgt dem Repo-Namen, die Adresse lautet `https://<benutzer>.github.io/<repo>/`.

**Öffentlich sichtbar** sind Code, Lerninhalte, Commit-Verlauf, Benutzername und Repo-Name. **Nicht** öffentlich ist dein Lernfortschritt: Er liegt nur im Browser deines Geräts.

## Fortschritt und Updates

- Fortschritt liegt in IndexedDB (Dexie). Das Schema ist versioniert (`src/db/db.ts`): Bestehende Versionen werden nie geändert, neue kommen als `version(n+1)` dazu.
- Ein App-Update tauscht nur Dateien aus, die Datenbank bleibt unangetastet. Neue Versionen werden angeboten („Aktualisieren"), nie mitten in einer Runde eingespielt.
- Unter *Mehr → Sicherung* lässt sich der Fortschritt als JSON exportieren und wieder einspielen.
