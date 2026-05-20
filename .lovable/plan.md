## KBA B1 offset — kako bih ovo postavio

Trenutno svi uređaji (Ricoh, Indigo dx/sx, Canon) su digital cut-sheet: štampamo "n-up" i sečemo. KBA B1 je sasvim drugačiji posao — to je tabačna ofset mašina sa savijanjem u tabake (signatures). Predlažem da je tretiramo kao **novu klasu uređaja**, ne kao još jedan digital.

### 1. Format i margine

- **Max format lista:** 720 × 1020 mm (KBA Rapida 105) ili 750 × 1060 mm (Rapida 106). Predlažem 720 × 1020 kao default.
- **Gripper (hvataljka):** 8–12 mm na jednoj kraćoj strani — nije printable, mora ostati prazan.
- **Side lay / kontrolni traka:** 8–10 mm sa jedne duže strane za color bar i registar krstove.
- **Trim/bleed:** 3 mm po stranici unutar tabaka, plus minimum 10 mm između susednih džobova ako ide multi-up.

Na nivou tipa: proširio bih `PrintDevice` sa par opcionih polja umesto da pravim novi tip:
```
gripperMargin?: number;     // 10
colorBarMargin?: number;    // 8
kind?: 'digital' | 'offset';
```

### 2. Imposing — ovo je ključna razlika

Digital računa "koliko stranica stane na list". Offset računa **signature (tabake)**:

- Standardni tabaci: **4, 8, 16, 32 strane** po listu (oba lica). 16 je radni konj za B1 + B5/A5 knjige.
- Folding nameće da broj stranica po tabaku mora biti **stepen dvojke**, a layout na listu mora biti folding-kompatibilan (parovi rotirani 180°, head-to-head). Ne može se slobodno rotirati pojedinačna stranica kao kod digital best-fit-a.
- Print mode: **work-and-turn** (isti tabak okreneš oko duže ose — duplo manje ploča) ili **sheet-wise** (zaseban set ploča za prednju i zadnju stranu). Naš kalkulator mora znati koji jer to menja koliko stranica po listu.

Posledica za "best fit" algoritam:
- Dozvoljeni n-up je samo iz seta `{2, 4, 8, 16, 32}`, ne 3-up, 5-up, 7-up.
- Mešana orijentacija (portrait+landscape na istom listu) **nije dozvoljena** za signature — sve stranice moraju biti iste orijentacije i u folding gridu.
- Single-paper-check ostaje koristan, ali rezultat se mora validirati protiv `pagesPerSheet ∈ powers-of-two` i upozoriti ako ne staje.

### 3. Paper block (knjižni blok)

- Broj stranica knjige mora biti **deljiv brojem stranica po tabaku** (npr. za 16-up tabak: 16, 32, 48, ...). Ako nije, kalkulator predlaže najbliži deljivi broj ili dodavanje praznih.
- Splitanje na više tabaka već postoji (`signature-splitting`) — treba mu dodati pravilo da deobe budu round-to-signature-size, ne proizvoljne.
- Saddle-stitch na B1 ofsetu obično ide kao jedan 16- ili 32-strani tabak; perfect / hardcover sa više tabaka po 16 ili 32.

### 4. Korice na offsetu

Korice se često štampaju **odvojeno** od bloka (drugi papir, drugi tabak, jedan 4-up na manjem listu). Predlažem da cover-kalkulacija ne nasleđuje paper iz bloka već dobija svoj device/paper izbor kada je device tipa `offset`.

### 5. Otpad i ekonomija

- Make-ready otpad: ~150–250 listova po promeni ploča (treba prikazati kao posebnu stavku, ne kao % otpada po listu).
- Minimalni tiraž za koji ofset ima smisla: ~500–1000. Ispod toga kalkulator treba da upozori "digital je jeftiniji".
- Sušenje: kod 4/4 na premium papiru dodati napomenu za 24h sušenja pre savijanja → utiče na rok, ne na imposing.

### 6. Materijali

Postojeća lista papira radi, ali na B1 mašini se uglavnom koriste **veliki tabaci** (700×1000, 720×1020) — treba zaseban set `PaperSize` zapisa vezanih za novi device. Postojeći digital paper sizes ostaju nedirnuti.

### 7. UI ograničenja koja treba dodati

- Disable mešanu orijentaciju kad je device offset.
- Best-fit predlog filtrira layoute na power-of-two.
- Page count input: pokazati strelice "round to 16 / 32" umesto +/-1.
- Pri promeni device-a digital → offset, pokazati objašnjenje šta se menja (gripper, signature constraints).

### 8. Validacija — checklista za kalkulator

```text
[ ] pagesPerSheet ∈ {2,4,8,16,32}
[ ] bookPages % pagesPerSignature == 0
[ ] sheet ≤ 720×1020 minus gripper minus color bar
[ ] sve stranice iste orijentacije
[ ] tiraž ≥ 500 (warning ako manje)
[ ] paper thickness × pagesPerSignature ≤ folder max (≈ 3 mm po tabaku)
```

### Šta dalje (kad odobriš)

1. Dodati `kind` + gripper polja na `PrintDevice`.
2. Dodati KBA1 device + B1 paper sizes u `defaultData.ts`.
3. Rastaviti `calculateBestFit` na `bestFitDigital` i `bestFitOffset` (ovaj drugi filtrira power-of-two).
4. UI: oznaka "Offset" na device, disable mixed-orientation toggle, signature-aware step na page count.
5. Make-ready i min-tiraž upozorenja u Results.

Reci mi koji deo te zanima prvo — najjednostavnije je krenuti od koraka 1+2 (sam device + papiri, bez pravila), pa onda dodati offset-specifične constraint-e u kalkulaciji.
