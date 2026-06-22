Change the HP Indigo 150K duplex `shortSideMargin` default from **12mm to 11mm** in `src/lib/defaultData.ts`.

## Changes

`src/lib/defaultData.ts` (device `d2` – HP Indigo 150K):
- Line 139: fallback `shortSideMargin: 12` → `11`
- Line 142: `modes.duplex.shortSideMargin: 12` → `11`
- Simplex margin (7mm) and longSideMargin (3mm) unchanged.

## Notes

- Only the seed/default value is updated. Users who already have HP Indigo customized in their saved resources will keep their existing value (localStorage isn't migrated).
