

## Plan: Rename "Free Bind" to "Open Binding"

Simple label rename across 3 files — the internal type value `'free-bind'` stays unchanged.

### Changes

**1. `src/components/BindingSelector.tsx`** (line 13)
- Change label from `'Free Bind'` to `'Open binding'`

**2. `src/pages/Index.tsx`** (line 22)
- Change `'Free Bind'` to `'Open Binding'`

**3. `src/lib/pdfExport.ts`** (lines 37, 141)
- Change all `'Free Bind'` occurrences to `'Open Binding'`

