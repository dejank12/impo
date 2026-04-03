

## Plan: Rebrand header with logos and tagline

### Layout

```text
┌──────────────────────────────────────────────────────┐
│ [imposinator_logo]  BiroGraf Imposinator   [birograf]│
│                     Hasta la vista, waste.           │
└──────────────────────────────────────────────────────┘
```

Left side: Imposinator logo + title/tagline. Right side: BiroGraf logo.

### Files to change

**1. Copy assets**
- `user-uploads://imposinator_logo.png` → `public/imposinator_logo.png`
- `user-uploads://birograf_logo.png` → `public/birograf_logo.png`

**2. `src/pages/Index.tsx`** (header section, lines 144-156)
- Remove `BookOpen` import (no longer used in header)
- Replace header content with flex layout: left group (imposinator logo ~h-10 + title "BiroGraf Imposinator" + tagline "Hasta la vista, waste.") and right group (birograf logo ~h-10), using `justify-between`

**3. `index.html`**
- Update `<title>` to "BiroGraf Imposinator"
- Update `og:title` to "BiroGraf Imposinator"
- Update `meta description` to "Hasta la vista, waste."

