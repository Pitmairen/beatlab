# Tester

Styrer appen i en ekte Chrome, med et simulert MIDI-keyboard.

    npm install     # første gang
    npm test        # alt
    node --test tests/opptak.test.mjs                        # én fil
    node --test --test-name-pattern="backup" tests/*.mjs     # tester med «backup» i navnet

Krever Node 22 eller nyere og Google Chrome. Ligger Chrome et uvanlig sted, oppgis det med `CHROME=/sti/til/chrome`.
Sett `VIS=1` for å se nettleseren mens testene går.

| Fil | Sjekker |
|---|---|
| `lyd` | Klipping, volum på beatene og trommesettene, lydfil, toner som treffer samtidig |
| `instrumenter` | Stemming og styrke, og det som er spesielt for hver lyd |
| `opptak` | Opptak, angre, MIDI, pads, knotter, pedal, øvelser |
| `later` | Lagring, ferdige beater, delte lenker, backup |
| `skjerm` | At alt får plass, meny, faner og runde hjørner |
| `arpeggio` | Mønstre, takt, opptak, pedal og korte trykk |
| `akkorder` | Akkordrekker i alle tonearter |
| `bass` | Basslinjer, og at akkordene blir lest riktig |
| `effekter` | Romklang, ekko, pumping og filtersveip |
| `deler` | Låtdeler: bytte, rekkefølge, opptak, deling og lydfil |
| `uten-nett` | Service worker |

Testene hører ikke etter om noe låter bra, og de erstatter ikke en ekte telefon eller et ekte keyboard.
