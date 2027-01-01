# Beatlab

Lag enkle beats og lær å spille, rett i nettleseren. Laget for nybegynnere, med eller uten MIDI-keyboard.

**Prøv den: https://beatlab.myr1.net/**

![Beatlab med en trommebeat i rutenettet](docs/skjermbilde.png)

## Hva den kan

- **Lage beats:** fire spor (trommer, bass, akkorder og melodi) i et rutenett, eller spilt inn mens loopen går
- **Spille:** på skjermen, med PC-tastaturet eller med et MIDI-keyboard
- **Hjelpe til:** retter opp timing, gir hele akkorder fra én tangent og foreslår akkordrekker som passer sammen, og har en arpeggiator som spiller akkorden tone for tone
- **Lære bort:** korte øvelser, fra fem fingre til de første akkordene
- **Bygge hele låter:** vers, refreng og andre deler kan slås på i Oppsett
- **Dele:** en låt kan sendes som lenke eller lagres som lydfil

Låtene lagres bare i nettleseren på din egen enhet. Ta backup under **Låter** hvis du vil ta vare på dem.

## MIDI-keyboard

Koble det til med USB og velg **Keyboard → Koble til**. Det virker i Chrome, Edge og Firefox på PC, og i Chrome på Android. Safari, også på iPhone og iPad, støtter ikke MIDI, men resten av appen er laget for å virke der også.

## Kjøre den selv

Det er ikke noe byggesteg. Last ned filene og åpne `index.html`.

For at appen skal virke uten nett og kunne legges til på startskjermen, må den komme fra en nettadresse:

    python3 -m http.server

## Koden

| Fil | Innhold |
|---|---|
| `app.js` | Låter, avspilling, opptak, MIDI og skjermbildet |
| `audio.js` | Synther, trommer og innspilte lyder |
| `sw.js` | Gjør at appen virker uten nett |
| `sounds/` | Innspilte lyder |
| `tests/` | Automatiske tester, se [tests/README.md](tests/README.md) |

Testene kjøres med `npm install` og `npm test`.

## Lydene

De innspilte lydene er laget av andre og har egne lisenser. Se [sounds/LISENSER.md](sounds/LISENSER.md).
