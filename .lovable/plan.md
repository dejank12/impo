## Šta se dešava

Papiri se učitavaju iz `localStorage` (ključ `PAPERS_STORAGE_KEY`). Tvoj browser je snimio listu **pre nego što je KBA `d5` dodat**, pa svi sačuvani papiri imaju `deviceIds: ['d1','d2','d3','d4']` — `d5` nedostaje, pa `PaperSelector` prikazuje "Not compatible with current device".

Novi `defaultData.ts` je u redu — problem je samo stara cache verzija u browseru.

## Popravka — jedna mala migracija u `loadPapers`

U `src/pages/Index.tsx`, funkcija `loadPapers()` nakon `JSON.parse` proširuje svaki papir koji je imao "sve digital uređaje" i dodaje `d5`:

```ts
const LEGACY_ALL = ['d1','d2','d3','d4'];
const migrated = parsed.map(p => {
  if (!p.deviceIds) return p;
  const set = new Set(p.deviceIds);
  // Ako papir ima tačno staru "all" listu i nema d5 → dodaj d5
  const hasAllLegacy = LEGACY_ALL.every(id => set.has(id));
  if (hasAllLegacy && !set.has('d5')) {
    return { ...p, deviceIds: [...p.deviceIds, 'd5'] };
  }
  return p;
});
```

Bonus: ako želiš da se odmah primeni i kuriranje iz prethodnog koraka (Samoa, Wibalin, 350/400 GC1, 350 offset, 450 triplex isključeni iz KBA), migracija može da po imenu papira **ne doda** d5 toj grupi. Mogu da ubacim i to ako ti je važno; inače će se nova lista isključenja primeniti samo na korisnike koji nemaju ništa u cache-u, a postojeći korisnici će dobiti d5 na svim papirima koje su već imali na svim digital uređajima (mogu i ručno da ga skinu kroz UI).

## Pitanje

1. **Samo proširi sve "legacy all" papire sa d5** (jednostavno, ali ne primenjuje crnu listu na stare cache-eve), ili
2. **Proširi + primeni crnu listu po imenu** (Samoa/Wibalin/350g GC1/400g GC1/350g offset/450g triplex ostaju samo na digital iako su bili u "all")?

Predlažem opciju 2 — konzistentno sa pravilima koje smo dogovorili. Reci pa ću napraviti.
