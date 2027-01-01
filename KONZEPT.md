# GRIP / PRESSURE – Two-Thumb Arm Wrestling (Konzept)

## 1. Kernidee & Vision
Ein schnelles, intuitives **1v1-Minigame** für Mobile (Touch) mit dem symbolischen Thema **Armdrücken**.
Spannung entsteht durch den **Split-Brain-Effekt**: Beide Daumen arbeiten gleichzeitig – links für den eigenen Angriff, rechts zum Verfolgen des Gegners. Niemand muss alles perfekt schaffen: Entscheidend ist die **Differenz** zwischen beiden Spielern.

- **Zielplattform:** Mobile-First Web-App (läuft direkt im Browser auf iPhone & Android, ohne App Store; zusätzlich am Desktop mit Maus + Tastatur testbar).
- **Match-Dauer:** ca. 20–60 Sekunden.
- **Visueller Stil:** Minimalistische **Liquid-Glass-Optik** – durchsichtige, leicht schwabbelnde Glas-Blobs, durch die man den leuchtend roten Punkt des Gegners sieht. Daumen-Offset sorgt dafür, dass die Fingerkuppe den Punkt nie verdeckt.

## 2. Kernmechanik
- **Zwei 2D-Felder:** Links eigener Angriff, rechts Verteidigung (roten Gegner-Punkt tracken).
- **Zähe Masse auf beiden Seiten:** Sowohl Angriff als auch Verteidigung bewegen sich mit spürbarer Viskosität/Trägheit. Verliert man den Anschluss, kippt der Arm schnell gegen einen.
- **Ausdauer (Stamina) & Aufhol-Boost:** Hektische Bewegungen und Spezial-Moves verbrauchen Ausdauer. Wer abgehängt wird, kann Ausdauer für einen kurzen Aufhol-Boost einsetzen.
- **Armwinkel (-90° bis +90°):** Kontinuierliches Tauziehen aus der Tracking-Differenz beider Spieler + Action-Events.

## 3. A/B-Test-Struktur im Prototyp
Die App enthält ein eingebautes **Versions-Menü**, um verschiedene Spielgefühl-Varianten direkt gegeneinander zu testen:

### Version A – „Bronko’s 3-Move Taktik“
- 2D-Liquid-Glass-Felder mit expliziten **3 Angreifer-Moves** (Kosten: Ausdauer):
  1. **Wegstoßen (Shock):** Schleudert den Verteidigungs-Blob des Gegners weg → großer Abstand.
  2. **Klebrig (Glue):** Macht die Masse des Gegners kurz extrem zäh → Zeit zum Ausdauer tanken.
  3. **Arm-Ruck (Snap):** Schneller, harter Stoß direkt auf den Armwinkel.
- **Konter-Fenster (QTE):** Startet der Gegner einen Move, schließt sich ein roter Warn-Ring. Rechtzeitiges Tippen auf **Kontern** (oder ins rechte Feld) blockt den Move und reißt den Arm zurück.
- **Aufhol-Boost-Button** auf der Verteidigungsseite + regenerierender Sweet-Spot im Zentrum.

### Version B – „Antigravity’s Pure Flow (Zero-Button)“
- **Null Buttons während des Matches** – beide Daumen bleiben zu 100 % auf dem Glas.
- **Ergonomische Daumen-Zonen** mit ruhigem **Atem-Kern** (Mitte = Ausdauer regenerieren) und leuchtendem **Druck-Rand** (außen = stärkerer Druck).
- **Gesten statt Knöpfe:**
  - **Angriff (Links):** Schneller **Flick** an den Rand zündet einen **Druck-Stoß (Surge)** mit Schockwelle.
  - **Verteidigung (Rechts):** Schneller **Flick** zündet automatisch den elastischen **Aufhol-Dash** (kostet Ausdauer).
  - **Magnet-Grip:** Wer eng auf dem roten Punkt bleibt, baut **Grip-Hitze** auf und drückt den Arm immer stärker.
  - **Perfekt-Konter (Parry):** Kommt ein Gegner-Stoß, schließt sich ein goldener/roter Impuls-Ring – im Blink-Moment kurz **zentriert bleiben oder kurz doppeltippen / rucken** → Hitstop (kurzer Impact-Freeze) + Funken + starker Gegen-Ruck!

## 4. Roadmap
- **Phase 1 (aktuell):** Solo-Prototyp gegen KI (Leicht / Mittel / Hart) mit A/B-Versions-Menü, Live-Tuning-Reglern und Web-Audio-Soundeffekten.
- **Phase 2:** Lokales 1v1 (2 Spieler auf einem Gerät, Split-Screen oben/unten).
- **Phase 3:** Online-1v1 (WebSockets + Client-Side-Prediction durch die zähe Masse) & Feinschliff.
