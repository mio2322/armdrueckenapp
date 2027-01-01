# DESIGN.md – Visuelle Richtung, Charaktere & 16:9-HUD (`armdrückenapp`)

*Stand: 01.01.2027 · Gemeinsame Design-Referenz für Design-, Logik- und Bau-Chat.*

---

## 1. Zielgruppe & Positionierung
- **Kern-Zielgruppe:** **15–26 Jahre** (Ausläufer 13–35), weltweit über **Google Play & Apple App Store** (und Web-Prototyp).
- **Nutzungssituation:** Schnelle 20–60-Sekunden-1v1-Ego-Duelle (Pause, Bahn, Couch, Online-1v1) + organische Reichweite über 3-Sekunden-Clips (TikTok / Reels / Shorts).
- **Einstieg auf mehreren Ebenen:**
  - **Ebene 1 (Anfänger / Start):** Reines 2-Daumen-Duell (Verfolgen + Ausdauer + Armwinkel), **ohne Move-Buttons**, gestartet mit dem ausgewogenen **Normalo**.
  - **Ebene 2 (Fortgeschritten):** Aktive Techniken (*The Hit, Toproll, Hook*) & Konter-Fenster kommen als schwebende Liquid-Glass-Buttons hinzu.
  - **Ebene 3 (Später optional):** Leichte Charakter-Unterschiede passend zu den 5 Rollen (zum Start sind alle Charaktere rein visuell / 100 % fair identisch).

---

## 2. Art Direction & Ästhetik
- **Stil-Formel:** **„Expressiver Action-Manga mit trockenem Humor“**
  - Grundlook: Farbkräftiger, klar konturierter Comic-/Anime-Stil (Linie: *One-Punch Man* / *Street Fighter 6* / 90er-Sport-Anime wie *Hajime no Ippo*) — weder kindlicher Cartoon noch humorloses Düster-Manga.
  - **Impact-Kontrast:** Bei harten Spielmomenten (*The Hit*, *Konter*, *Finish*) schaltet die Inszenierung kurz (ca. 0,15–0,25 s) auf **brachialen Kampf-Manga** (harte schwarze Tusche-Speedlines, Schweiß-Spritzer, Adern, kurzes Hitstop-Einfrieren).
- **Zwei-Ebenen-Prinzip (wie *League of Legends: Wild Rift*):**
  1. **Welt-Ebene (darunter):** Vollflächige, lebendige 16:9-Manga-Szene mit den beiden Charakteren am landestypischen Tisch + Hand-Close-Up.
  2. **Bedien-Ebene (darüber):** Durchsichtiges, leicht milchiges **Liquid Glass** für die beiden Daumen-Felder und (ab Ebene 2) schwebende Action-Buttons.
- **Kontrast-Regel (Pflicht für Spielbarkeit):** Der untere Bereich hinter den beiden Liquid-Glass-Feldern bleibt visuell ruhig/dunkel (dunkler Tisch-Vordergrund / Vignette / abgedunkeltes Milchglas), damit der **leuchtend rote Gegner-Punkt** durch den Glas-Blob jederzeit 100 % Kontrast hat.

---

## 3. 16:9 Querformat-Layout & Street-Fighter-HUD

Das Spiel läuft verbindlich im **16:9 Querformat (Landscape)**. Der eigene Spieler sitzt immer **links** (wie Spieler 1 in *Street Fighter*) und drückt zum Sieg nach **rechts (`+90°`)**.

```text
+-----------------------------------------------------------------------+
| [Flagge + Name] [====== AUSDAUER ======]  [  HAND-CLOSE-UP  ]  [====== AUSDAUER ======] [Name + Flagge] |
|                                           [ (Winkel + Griff)]                                           |
|                                                                                                         |
|         SPIELER 1 (LINKS)                     VERSCHRÄNKTE                      GEGNER (RECHTS)         |
|      Mimik · Schweiß · Adern                     HÄNDE                       Mimik · Schweiß · Adern    |
|                                                                                                         |
|     (o) (o) (o)  <- Ebene 2: 3 Move-Pills      [ DUNKEL-RUHIGER             (o) <- Ebene 2: Boost/      |
|    /           \    im Wild-Rift-Bogen           TISCH-BASIS ]                     Konter-Pill          |
|   (  LIQUID     )                                                          (  LIQUID GLASS BLOB   )     |
|   (  ANGRIFF    )                                                          (   über ROTEM PUNKT   )     |
+-----------------------------------------------------------------------+
```

- **Oben links & rechts (Street-Fighter-HUD):** Schräge Arcade-Ausdauerbalken mit Charakter-Mini-Portrait, Landesflagge und Name (glüht grün im Atem-Kern, blinkt orange bei Erschöpfung).
- **Oben mittig (Hand-Close-Up-Panel):** Kleiner dynamischer Manga-Kasten in **Stirn-/Ich-Perspektive** (Blick entlang der Ellbogen-Achse direkt auf die zwei **rechten** verschränkten Hände) + schmaler Winkel-Bogen am Rahmen (rot links ↔ grün rechts). Nur aus dieser Perspektive kippen die Arme physikalisch echt nach links (`-90°`) und rechts (`+90°`)!
- **Hauptbühne (Anatomie- & Kamera-Regel):** **Beide Kämpfer drücken mit dem rechten Arm.** Statt einer komplett flachen 90°-Seitenansicht (bei der sonst ein Arm falsch wirkt und das Kippen in die Tiefe verschwindet) nutzt die Hauptszene eine **leicht gedrehte 3/4-Perspektive** — so sind beide Gesichter, beide rechten Arme und die Tisch-Polster gleichzeitig sauber sichtbar.
- **Unten links & rechts (Liquid Glass):** Zwei halbtransparente Daumen-Arenen. **Keine feste Bottom-Bar** (spart die knappe Querformat-Höhe); ab Ebene 2 schweben die 3 Move-Buttons im ergonomischen **Wild-Rift-Bogen** rund um den linken Daumenkreis.
- **Rechte Button-Option (Symmetrie für 3 Konter):** Auf der rechten Seite schweben nach innen gespiegelt entweder **1 universeller Konter-/Boost-Button** (einfacher) oder **3 spezifische Konter-Buttons im Bogen** (passend zu den 3 Angriffs-Moves — als Stein-Schere-Papier-Reaktionstest für Ebene 2/3, noch im Logik-Chat / Handy-Test zu balancen).

---

## 4. Funktionale Comic-Signale (Diegetic UI)
Jedes grafische Element zeigt aktiv Spielzustand an:

| Spiel-Zustand / Technik | Großes Bild (Charaktere am Tisch) | Kleines Panel (Hand-Close-Up) |
| :--- | :--- | :--- |
| **Armwinkel (`-90°` bis `+90°`)** | Körper lehnen sich mit; Verlierer wird nach außen gedrückt | Hände & Unterarme neigen sich exakt im Winkel + zittern |
| **Ausdauer / Erschöpfung** | Schweißperlen, hochroter Kopf, keuchender Mund + HUD-Balken oben | Pochende Adern am Unterarm |
| **Abstand / Griff-Verlust** | Siegesgrinsen vs. Schock-Blick | Finger öffnen sich leicht / Hand kippt weg |
| **The Hit (Ruck)** | Plötzliche Manga-Speedlines + kurzer S/W-Impact-Frame | Explosiver Bewegungsstrich + Schockwelle |
| **Toproll (Hand aufdrehen)** | Gegner reißt erschrocken die Augen auf | Handgelenk des Gegners knickt sichtbar auf |
| **Hook (Klebrig / Einhaken)** | Beide pressen Stirn an Stirn, schwerer Druck-Schatten | Handgelenke haken tief ineinander + Spannungs-Linien |
| **Press / King’s Move** | Schulter komplett reinlehnen (Press) / tief unterm Tisch einrasten (King’s Move) | Arm rastet knapp über dem Tisch-Polster ein + Funken |
| **Konter-Fenster (QTE)** | Blitz im Auge / Manga-Ausrufezeichen | Schließender gold-roter Impuls-Ring direkt um die Hände |

---

## 5. Charakter-Welt: 5 Grund-Rollen × 7 Länder

**Kernprinzip:** Nicht die Länder werden verspottet, sondern **5 universelle Comic-Rollen**, die es in jedem Land gibt — jede Figur ist respektvoll überzeichnet und am Tisch ein ernstzunehmender Boss. Weibliche und männliche Figuren sind selbstverständlich über die Rollen verteilt.

### Die 5 universellen Rollen (feste Grund-Prompts & Silhouetten)
| # | Rolle | Silhouette & Humor | Späterer Spielstil (optional, Ebene 3) |
| :--- | :--- | :--- | :--- |
| **0** | **Der Normalo** *(Start-Charakter)* | Normale Statur, Alltagskleidung, maximal ehrliche Reaktionen (*„Was mache ich hier?!“*) | **Allrounder (50/50)** – Null-Linie für Anfänger |
| **1** | **Der Panzer** | Riesige Schultern, massiver Arm, „mehr Bizeps als Hirn“, Panik bei Tricks | **Wand / Kraft** (*Hook & Press*) |
| **2** | **Die unscheinbare Legende** | Klein/schmal/älter – jahrzehntelange Alltagsarbeit → Stahlsehnen (*One-Punch-Man*-Effekt) | **Ausdauer-Monster** (*King’s Move*) |
| **3** | **Der überdrehte Turbo** | Vorwärts gelehnt, wilde Haare, 6 Kaffee / 200 Puls, japst nach 15 Sek. | **Sprinter** (*The Hit* / Blitzstart) |
| **4** | **Der Schlitzohr-Techniker** | Drahtig, lässig zurückgelehnt, Sonnenbrille/Zahnstocher, freches Grinsen | **Trickser / Konter** (*Toproll* & Finten) |

### Das 7-Länder-Grundset (wirtschaftlich + kulturell global über Google Play & App Store)
1. **🇺🇸 USA** *(Umsatz #1 im Westen)* — z. B. Diner-Kellnerin (Legende), Texas-Trucker (Panzer), Hustle-Energy-Typ (Turbo), Venice-Skaterin (Schlitzohr), College-Normalo.
2. **🇯🇵 Japan** *(Top-ARPU & Anime-Kernmarkt)* — z. B. Ramen-Oma (Legende), Dojo-Hüne (Panzer), übermüdeter Salaryman (Turbo), Arcade-Punk (Schlitzohr), Konbini-Normalo.
3. **🇰🇷 Südkorea** *(sehr kompetitiver Mobile-Markt)* — z. B. Markt-Ajumma (Legende), Ssireum-Tank (Panzer), PC-Bang-Esports-Freak (Turbo), Streetwear-Idol (Schlitzohr), Uni-Normalo.
4. **🇧🇷 Brasilien** *(größter Lateinamerika-Markt, TikTok-stark)* — z. B. Kokosnuss-Opa (Legende), Copacabana-Koloß (Panzer), Fußball-Wirbelwind (Turbo), Capoeira-Tänzerin (Schlitzohr), Strand-Normalo.
5. **🇮🇳 Indien** *(riesiger Download-Markt, Südasien)* — z. B. Chai-Altmeister (Legende), Kushti-Ringer (Panzer), Mumbai-Tuk-Tuk-Racer (Turbo), Bollywood-Stunt-Profi (Schlitzohr), Tech-Normalo.
6. **🇹🇷 Türkei** *(starker Mobile-Markt & Brücke in den muslimischen Raum)* — z. B. Çay-Opa (Legende), Ölringer-Koloß (Panzer), Bazar-Schnellsprecher (Turbo), Barber-König (Schlitzohr), Kiez-Normalo.
7. **🇩🇪 Deutschland** *(Heimatmarkt / DACH)* — z. B. Altbau-Bäckermeister (Legende), Massephase-Schrank (Panzer), Berliner Späti-Kurier (Turbo), Kneipen-Fuchs (Schlitzohr), Azubi-/Studi-Normalo.

**Produktions-Scope:** Die komplette Matrix (`5 Rollen × 7 Länder`) steht für Konzept & Prompt-Vorlagen. Für die erste spielbare Grafik-Version im Code werden zunächst nur **2–4 Charaktere** voll umgesetzt und animiert.

---

## 6. Gespeicherte Design-Vorschauen
- **[design/vorschau_turnier_setup_korrekt.jpg](./design/vorschau_turnier_setup_korrekt.jpg) *(aktuelles Haupt-Referenzbild!)*** – Original Profi-Turnier-Tisch (stehend, beide mit **rechtem Arm**, linke Hand am **Metall-Peg**, Ellbogen- & Pin-Polster, Stirn-Perspektive im Hand-Close-Up, 3+3 gespiegelte Liquid-Glass-Buttons).
- [design/vorschau_ebene2_normalo_vs_panzer.jpg](./design/vorschau_ebene2_normalo_vs_panzer.jpg) – Vorstufe Ebene 2 (🇩🇪 Normalo vs. 🇹🇷 Ölringer-Panzer)
- [design/vorschau_ebene1_legende_vs_turbo.jpg](./design/vorschau_ebene1_legende_vs_turbo.jpg) – Vorstufe Ebene 1 Clean ohne Buttons (🇯🇵 Ramen-Oma vs. 🇰🇷 Esports-Turbo)

---

## 7. Geparkte Themen & Übergabe-Notizen an den Logik-Chat
- **Für Logik-/Balancing-Chat notiert:**
  - **3 passende Konter-Buttons** (statt 1 Universal-Konter) mit eingeblendetem Move-Signal & charakterabhängiger Reaktionszeit testen (Achtung: mentale Split-Brain-Last am Handy gegenprüfen!).
  - **Keine Doppel-Belohnung** bei gutem Tracking; stattdessen ggf. **kleiner Underdog-Vorteil** bei Rückstand, damit Ausdauer-Management entscheidend bleibt.
- **Technische Umsetzung der Grafik-Ebene** (z. B. kompakte programmierte Echtzeit-Grafik mit Frontier-Modellen vs. 2D-Rig/Rive vs. 3D-Anime/Three.js + VRoid) — wird als Nächstes geklärt, sobald Bronko bereit ist.
- **Konkrete Prompt-Templates** für die 5 Grund-Rollen + Länder-Bausteine.
