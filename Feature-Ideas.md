# Feature-Ideen — AoE4 Strategyzer

Ideenlandkarte für den weiteren Ausbau, gegliedert nach Ausbaustufe.
(Treffen aus der Diskussion vom 14.11., ohne Anspruch auf Vollständigkeit.)

## Schnelle Gewinne (klein, direkt umsetzbar)

- **BO-Checkliste im Live-Modus** — die Zeitspalte der Build Orders als
  Ablauf-Modus: Schritt anzeigen, Countdown aus der Zeit-Spalte,
  Auto-Weiterschalten. Ideal als Nebendisplay neben dem Spiel.
- **Duplikat-Funktion für Build Orders** — bestehende BO als Vorlage
  kopieren statt neu tippen (Datenmodell existiert bereits, UI-Button fehlt).
- **Globale Suche** — ein Suchfeld über alle Build Orders, Civ-Notizen
  und Matchup-Profile hinweg.
- **Shortcut-Übersicht** — ein `?`-Overlay, das die existierenden
  Tastenkürzel (Tab-Karten-Navigation, Esc für Modals) sichtbar macht.

## Mittlere Reichweite

- **Match-Historie** — gespielte Matches (Map, Gegner-Civ, Ergebnis)
  loggen und auswerten: Gewinnrate pro Civ/Map/eigenem BO. Verwandelt die
  App vom Nachschlagewerk in ein Trainingswerkzeug.
- **Matchup-Matrix** — Raster-Ansicht Civ × Civ, jede Zelle zeigt den
  eigenen besten BO gegen diese Kombination (visuelles Gegenstück zu den
  Matchup-Notes).
- **Ressourcen-Visualisierung für BOs** — aus den Steps (Nahrung/Holz/Gold/
  Stein-Zahlen) einen Zeitverlauf-Graph zeichnen; zeigt auf einen Blick,
  ob eine BO rush-lastig oder boom-lastig ist.
- **Automatischer Update-Check** — App fragt `releases/latest` ab und
  bietet an, zum neuen Release zu springen.
- **i18n** — Deutsch als zweite UI-Sprache (Oberfläche ist aktuell rein
  englisch); Strings-Layer anlegen.

## Größere Bauvorhaben

- **Cloud-Sync/Backup** — vollständiger ZIP-Export/Import der Nutzerdaten
  liegt teilweise vor; daraus echtes Backup mit Rotation oder Sync über
  GitHub Gist bauen.
- **BO-Validator** — automatische Konsistenzprüfung beim Speichern
  (leere Zeit-Spalte, unplausible Villager-Zahlen, doppelte IDs).
- **Importer für Community-Formate** — Build Orders von externen Quellen
  (z. B. aoe4guides) als JSON einlesen statt manuell abzutippen.

## Bewusst nicht geplant

- **In-Game-Overlay** (always-on-top über dem Spiel) — technisch unter
  Tauri auf Windows hart и aus Anti-Cheat-Sicht ein Graubereich; für
  später aufgespart.
