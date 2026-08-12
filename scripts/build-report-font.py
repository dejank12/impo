#!/usr/bin/env python
"""Regenerate src/lib/reportFont.ts — the font embedded in the exported PDFs.

jsPDF's built-in Helvetica encodes cp1252 only, so Serbian `č ć đ` cannot be
drawn with it (jsPDF silently falls back to UTF-16 and the text comes out as
letter-blank-letter with the diacritic dropped). The fix is to embed a real
Unicode TTF.

Source: Liberation Sans, which ships with the pdfjs-dist dependency already in
node_modules. It is SIL OFL licensed (redistributable) and metric-compatible
with Helvetica/Arial, so embedding it does not reflow a report that was laid
out against Helvetica widths.

Only the characters the report can actually emit are kept — Latin-1, Serbian /
Croatian Latin and a little typography. Cyrillic is deliberately NOT embedded:
the reports are Latin-script Serbian, a Cyrillic file name is transliterated to
Latin before it is drawn (see pdfSafe), and the block tripled the payload.

    python -m pip install fonttools
    python scripts/build-report-font.py
"""
import base64
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'node_modules', 'pdfjs-dist', 'standard_fonts')
OUT = os.path.join(ROOT, 'src', 'lib', 'reportFont.ts')

FACES = [
    ('normal', 'LiberationSans-Regular.ttf'),
    ('bold', 'LiberationSans-Bold.ttf'),
    ('italic', 'LiberationSans-Italic.ttf'),
]

CHARS = set()
CHARS.update(chr(c) for c in range(0x20, 0x7F))          # ASCII printable
CHARS.update(chr(c) for c in range(0xA0, 0x100))         # Latin-1 supplement
CHARS.update('ČčĆćĐđŠšŽž')                                # Serbian / Croatian Latin
CHARS.update('–—‘’“”„…•€™°≤≥≈→')                          # typography the UI can emit


def build_face(path: str) -> bytes:
    font = TTFont(path)
    options = subset.Options()
    options.layout_features = ['*']
    options.notdef_outline = True
    options.recalc_bounds = True
    options.drop_tables += ['DSIG']
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=''.join(sorted(CHARS)))
    subsetter.subset(font)
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def main() -> int:
    if not os.path.isdir(SRC):
        print(f'missing {SRC} — run npm install first', file=sys.stderr)
        return 1

    parts = []
    for style, filename in FACES:
        data = build_face(os.path.join(SRC, filename))
        b64 = base64.b64encode(data).decode('ascii')
        print(f'{filename}: {len(data) / 1024:.1f} kB raw -> {len(b64) / 1024:.1f} kB base64')
        parts.append((style, filename, b64))

    with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(
            '// GENERATED FILE — do not edit by hand.\n'
            '// Regenerate with: python scripts/build-report-font.py\n'
            '//\n'
            '// Liberation Sans (SIL Open Font License 1.1), subset to the characters the\n'
            '// PDF reports can emit. Embedded because jsPDF\'s built-in Helvetica encodes\n'
            '// cp1252 only and therefore cannot draw "č ć đ". Liberation Sans is metric-\n'
            '// compatible with Helvetica, so the report layout is unchanged.\n'
            '\n'
            'export interface ReportFontFace {\n'
            '  style: "normal" | "bold" | "italic";\n'
            '  file: string;\n'
            '  data: string;\n'
            '}\n'
            '\n'
            'export const REPORT_FONT_FAMILY = "LiberationSans";\n'
            '\n'
            'export const REPORT_FONT_FACES: ReportFontFace[] = [\n'
        )
        for style, filename, b64 in parts:
            fh.write(f'  {{ style: "{style}", file: "{filename}", data: "{b64}" }},\n')
        fh.write('];\n')

    print(f'wrote {OUT} ({os.path.getsize(OUT) / 1024:.1f} kB)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
