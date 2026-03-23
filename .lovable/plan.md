

## Fix: TrimBox Not Being Read from PDF

### Problem
From the screenshot, the PDF has:
- MediaBox: [0, 0, 244.0002, 244.0002]
- TrimBox: [1.9999, 1.9999, 240, 240]

The app reads 244×244 (MediaBox) instead of 240×240 (TrimBox). The `pageDict.getArray('TrimBox')` call is silently failing — likely because the values are stored as PDF reference objects that `getArray` can't resolve, or the method behaves differently across pdfjs-dist versions.

### Solution
Use multiple access methods with explicit fallbacks. Try `getArray()`, then `get()`, and manually resolve array values if they're reference objects.

### Change: `src/components/PdfImport.tsx` (lines 29-52)

Replace the box detection logic with:

```ts
// Try TrimBox first, then CropBox, then MediaBox
let box: number[] | null = null;
try {
  const pageDict = (page as any).pageDict;
  const xref = (page as any)._xref || (page as any).xref;
  
  if (pageDict) {
    for (const key of ['TrimBox', 'CropBox', 'MediaBox']) {
      try {
        // Method 1: getArray (resolves refs in some versions)
        let val = pageDict.getArray(key);
        
        // Method 2: get + manual resolve
        if (!val || !Array.isArray(val)) {
          val = pageDict.get(key);
          // Resolve if it's a ref
          if (val && xref && typeof val === 'object' && !Array.isArray(val)) {
            val = xref.fetch(val);
          }
        }
        
        if (val && Array.isArray(val) && val.length === 4) {
          // Resolve individual elements if they're refs
          const resolved = val.map((v: any) => {
            if (typeof v === 'number') return v;
            if (xref && typeof v === 'object') {
              try { return xref.fetch(v); } catch { return v; }
            }
            return typeof v === 'string' ? parseFloat(v) : v;
          });
          
          if (resolved.every((v: any) => typeof v === 'number' && !isNaN(v))) {
            box = resolved;
            console.log(`PDF box used: ${key}`, box);
            break;
          }
        }
      } catch { /* key not found, try next */ }
    }
  }
} catch (e) {
  console.warn('Could not read page dictionary:', e);
}

if (!box) {
  box = (page as any).view;
  console.log('PDF box used: page.view (fallback)', box);
}
```

Key differences:
- Falls back from `getArray()` to `get()` + manual ref resolution
- Resolves individual array elements that might be ref objects
- Validates all values are actual numbers before accepting

