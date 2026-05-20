## Papiri za KBA Rapida 105-8 (osmobojna, B1 offset)

8-bojna konfiguracija znači **4/4 (CMYK obostrano) u jednom prolazu** preko perfektora. Praktične posledice za izbor papira:

- Dva sloja boje sa svake strane → papir mora da podnese odbacivanje (lay-flat) bez kovrdžanja.
- Premazani papiri (Kunmat, Kunsilk, Kunsjaj, Sappi, Condat) su ideal — brže suše, manje set-off.
- Nepremazani offset > 70 g — OK, ali za 4/4 ide se najviše 100–150 g radi sušenja pre savijanja.
- Maksimalni format ostaje **720 × 1020 mm**, debljina lista **0.06 – 0.7 mm** (Rapida 105 specifikacija). Sve preko 0.7 mm pravi probleme sa transportom kroz 8 jedinica + perfektor.

### Crna lista (skidam sa `d5`)

Sve ostalo ostaje dostupno. Isključujem:

| Papir | Razlog |
|---|---|
| Svi **Samoa** (80–150 g, self-adhesive) | Lepak + valjci 8 jedinica = haos. Ostaje samo digital. |
| **Wibalin Natural 120 g** | Bookbinding platno-imitacija, ne štampa se na ofsetu. |
| **450g triplex** (0.50 mm) | Na granici transporta kroz perfektor; rizik za 8-bojnu. |
| **400g GC1** (0.58 mm) | Preko 0.5 mm debljine — preko praktičnog limita za 4/4 sa perfektorom. |
| **350g GC1** (0.51 mm) | Isti razlog — debljinski rizik za osmobojnu sa perfektorom. |
| **350g offset** (0.438 mm) | Retko se koristi, drugi 350g (Kunmat/Kunsilk/Kunsjaj 0.33) su bolji izbor. |

Sve drugo — offset 70–300 g, premazani 90–350 g, GC2 230, Invercote 280, Chromolux 230, Triplex 300/350, Sappi MegaArt, Condat — ostaje na KBA.

### Kako ću to upisati

U `defaultData.ts` dodaću konstantu i pomoć:

```ts
const DIGITAL_ONLY = ['d1','d2','d3','d4'];          // bez KBA
const ALL_DEVICE_IDS = ['d1','d2','d3','d4','d5'];   // sa KBA
```

Pa kod gore navedenih redova zamenim `[...ALL_DEVICE_IDS]` sa `[...DIGITAL_ONLY]`. Ostali redovi ostaju netaknuti.

### Pitanje pre primene

Da li je **lista za isključivanje iznad** OK ovako, ili želiš da dodam/skinem neki papir (npr. da i 400g/450g ostanu na KBA jer ti radiš debele korice na njoj, ili da se Samoa ipak ostavi)?
