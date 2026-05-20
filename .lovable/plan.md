## Plan — svih 5 KBA poboljšanja

Radimo redom, sve na `kind === 'offset'` granu — digital uređaji ostaju netaknuti.

### 1. Hard limits + warnings

**`src/lib/types.ts`** — proširiti `PrintDevice`:
```ts
maxSheetWidth?: number;        // 720
maxSheetHeight?: number;       // 1020
minSheetWidth?: number;        // 350
minSheetHeight?: number;       // 500
maxPaperThickness?: number;    // 0.7
```

**`src/lib/defaultData.ts`** — dodati ove vrednosti na `d5`.

**`src/lib/calculations.ts`** — nova funkcija `validateOffsetJob(device, paper, paperType)` koja vraća `string[]` upozorenja (papir van limita, predebeo, premali list, itd.). Ako postoji bilo koji **hard fail** (sheet > max), `calcImposition` vraća prazno.

**UI** — prikazati upozorenja kao žute/crvene chip-ove iznad Best-Fit kartice u `Index.tsx`.

### 2. Make-ready + min-run warnings

**Type:**
```ts
makeReadyWaste?: number;       // 200
minEconomicalRun?: number;     // 500
```

**Defaults na d5:** 200, 500.

**UI** — u Results panel-u (kad je offset):
- Stavka "Make-ready: +200 listova po promeni ploča".
- Ako je tiraž (treba novo input polje **Tiraž**) < 500: warning "Za ovaj tiraž digital je verovatno ekonomičniji".

**Pitanje za tiraž:** trenutno aplikacija ne pita za tiraž; dodaću novi input "Tiraž (kopija)" koji utiče samo na ovu napomenu (ne na imposing).

### 3. Power-of-2 sugestija

U `calculations.ts` nova funkcija `suggestNextPow2(wr, hr, device, paper, cutMarks, bleed)`:

- Trenutni rezultat: npr. portrait 2×4 = 8-up.
- Probaj `wr-1, hr-1, bleed-1, cutMarks-1` kombinacije i vidi da li je `floorPow2(cols)` ili `floorPow2(rows)` prešao na sledeći stepen.
- Ako jeste, vrati objekat `{ from: 8, to: 16, deltaBleed: -1, deltaCutMarks: 0 }`.

UI: pod Best-Fit karticom — "Do 16-up nedostaje 2 mm bleed-a" sa one-click dugmetom "Primeni".

### 4. Signature plan prikaz

Nova komponentica `SignaturePlan.tsx` (ili sekcija u Results):

Za offset rezultat sa `N = cols×rows` (pages-per-side), `pagesPerSig = 2N` (obostrano):
```
8-up portrait = 16pp signature
Knjiga: 128pp
Sigova: 128 / 16 = 8
Listova: 8 × tiraž
```

Koristi se postojeći `pdfInfo.pages` ili manual `pageCount`. Renderuje se uvek za offset, ispod best-fit-a.

### 5. `maxSignatureThickness` integracija

**Type + d5:**
```ts
maxSignatureThickness?: number;  // 3 (mm)
```

**`signature-splitting`** (postoji u `src/lib/signatureSplit.ts` ili sl., proveriću) — povući limit iz uređaja umesto hardkodovanih 3 mm; ako se na offset uređaju računaju veliki sigovi, automatski ih razdvojiti tako da `pages × paperThickness ≤ device.maxSignatureThickness`.

Ako je hardkod trenutno korišćen i za digital — ostaviće se 3 mm kao fallback kada `device.maxSignatureThickness` nije postavljen.

### Redosled rada

1 → 5 (najprostije prvo, najinvazivnije poslednje). Kreće odmah po odobrenju.

### Pitanja pre starta

1. **Tiraž input** — može da bude novo polje "Tiraž" pored ostalih, default 500. OK?
2. **Make-ready prikaz** — kao posebna linija u Results, ili u zasebnoj sekciji "Offset ekonomija"? Predlažem prvo.
3. **Sigurno hoćemo i tačku 4** (Signature plan)? Trenutno postoji "signature splitting" feature — `SignaturePlan` bi bio sažeti prikaz iznad njega. Ako duplira, mogu samo da proširim postojeći.
