## U pravu si

Trenutno `calcImposition` za KBA samo upakuje koliko god ćelija stane (cols × rows), bez folding ograničenja — pa može da prijavi 2×5 = 10-up. Za savijene tabake mora biti **stepen dvojke i u kolonama i u redovima**.

## Validne kombinacije za savijene tabake

```
1×2  =  2  (1 fold)
2×2  =  4  (2 folds — 8pp signature sa obe strane)
2×4  = 16  (3 folds — 16pp signature)
4×4  = 32  (4 folds — 32pp signature)
4×8  = 64  (5 folds — retko, samo na lakšem papiru)
```

Pravilo: `cols ∈ {1,2,4,8}` i `rows ∈ {1,2,4,8}` i `cols ≥ rows` ne mora — bilo koja kombinacija dva stepena dvojke daje folding-validan raspored. (1×1 = 1-up je ganged režim, ne signature, pa može da se filtrira ili dozvoli posebno.)

## Predlog implementacije

U `calcImposition`, kada je `device.kind === 'offset'`:

1. Posle računanja maksimalnog `colsP`/`rowsP` (i `colsL`/`rowsL`), **spustiti** svaki na najbliži stepen dvojke nadole:
   ```ts
   const floorPow2 = (n: number) => n < 1 ? 0 : 1 << Math.floor(Math.log2(n));
   ```
2. Odbaciti rezultate gde je `cols × rows < 2` (1-up signature nema smisla).
3. (Opciono) Odbaciti i one gde je `cols × rows > 32` osim ako korisnik eksplicitno traži — 64-up je redak slučaj.

Sve postojeće digital uređaje ovo ne dira (filter se aktivira samo na `kind === 'offset'`).

## Posledica

Za KBA na B1 (oko 700×1000 mm) sa B5 stranicama trebalo bi da:

- Trenutno (bez filtera): npr. 2×5 = 10-up
- Sa filterom: 2×4 = 8-up (najbliži folding-validan layout)

Otpad raste, ali to je realnost ofset proizvodnje — bolje 8-up koje stvarno možeš da saviješ nego 10-up koji ne možeš.

## Pitanje

Da ograničim na **{1,2,4,8} × {1,2,4,8}** (klasično, do 64-up max), ili strožije na **{1,2,4} × {2,4,8}** (do 32-up, što je praktični max za B1 + obične težine papira)?

Predlažem prvo — širi filter, korisnik vidi opciju i sam bira ako mu treba 64-up.
