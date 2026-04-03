

## Plan: Add "Free Bind" binding type

### Formulas
- **Block**: Same as perfect binding: `Wr = Wpdf + 2*bleed`, `Hr = Hpdf + 2*bleed`
- **Cover**: `Wr = Wpdf + 2*bleed`, `Hr = Hpdf + 2*bleed` (single sheet cover, no spine)
- **Spine thickness**: 0
- **Signature split**: Not applicable

### Changes

**1. `src/lib/types.ts`** — Add `'free-bind'` to `BindingType` union

**2. `src/components/BindingSelector.tsx`** — Add option: `{ value: 'free-bind', label: 'Free Bind', desc: 'Loose sheets with cover' }`

**3. `src/lib/calculations.ts`**
- `calcRealDimensions`: Add `case 'free-bind'` — same as `'perfect'`
- `calcCoverDimensions`: Add `case 'free-bind'` — return `{ wr: w + 2*bleed, hr: h + 2*bleed }`

**4. `src/lib/pdfExport.ts`** — Add `'free-bind': 'Free Bind'` to labels and formula descriptions

**5. `src/pages/Index.tsx`** — Add label, skip signature split for `'free-bind'`

