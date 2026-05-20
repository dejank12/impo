## Nisi pogrešno razumeo — samo još nije implementirano

U onom prvom planu sam pominjao "minimum 10 mm između susednih džobova ako ide multi-up" pod tačkom **#1 Format i margine**. Ali implementacijski koraci koje smo do sada radili su bili samo:

1. ✅ Dodati `kind/gripperMargin/colorBarMargin` polja na `PrintDevice`
2. ✅ Dodati `d5` KBA uređaj i B1 papire
3. ⬜ **Offset-specifična kalkulacija** (power-of-two, gripper kao printable margin, inter-job gutter)
4. ⬜ UI ograničenja
5. ⬜ Make-ready/min-tiraž upozorenja

Trenutno za KBA radi **ista** kalkulacija kao za digital — koristi se samo `shortSideMargin: 8 / longSideMargin: 10` kao klasične "neprintabilne" margine oko ivica lista. **Gripper, color bar i 10 mm gutter između produkcija — nigde nisu uračunati.**

## Mala napomena oko "10 mm između stranica"

Treba razlikovati dva scenarija:

- **Jedan tabak savijene knjige (signature)** — stranice su lice-u-lice/glava-u-glavu, **bez gutera** između njih. Imaš samo 3+3 mm bleed gde se spajaju. Nakon savijanja i sečenja, bleed nestaje. Ovde **nema** dodatnih 10 mm.
- **Ganged work (više različitih džobova ili kopija na jednom listu, sa sečenjem ali bez savijanja)** — tada treba **6–10 mm između produkcija** za noževe giljotine + registar. Ovo je tipično za korice, vizit-karte, flajere — ne za knjižni blok.

Tako da moja preporuka "10 mm između produkcija" važi samo za ganged režim. Za knjižni blok (saddle-stitch / perfect / hardcover na ofsetu) — pages-edge-to-edge sa 3 mm bleed, plus gripper + color bar oko ivica lista. To sam u prvom planu nedovoljno jasno razdvojio.

## Šta predlažem da dodam (kad odobriš)

Kalkulacija za offset device (`kind === 'offset'`) bi koristila:

```
printableW = sheetW - 2 * shortSideMargin
printableH = sheetH - gripperMargin - colorBarMargin   // long-side edges
```

Plus opcioni parametar **"inter-job gutter"** (default 0 mm za signature, 8 mm za ganged) koji se primenjuje između susednih ćelija u `cols × rows` rasporedu. To bi bio toggle/setting u UI-u jer zavisi od posla.

Da krenem sa tim — gripper + color bar + opcioni gutter parametar za KBA?
