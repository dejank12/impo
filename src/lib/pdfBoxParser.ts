/**
 * Parse PDF page boxes directly from raw bytes.
 * pdfjs-dist internal APIs (pageDict) are unreliable for TrimBox access,
 * so we scan the raw PDF content for box definitions.
 *
 * Priority: TrimBox → CropBox → MediaBox
 */

type BoxType = 'TrimBox' | 'CropBox' | 'MediaBox';

interface PageBox {
  type: BoxType;
  values: [number, number, number, number];
}

/**
 * Extract the best page box from raw PDF bytes for page 1.
 * Returns width/height in points, or null if nothing found.
 */
export function extractPageBox(pdfBytes: ArrayBuffer): PageBox | null {
  const text = new TextDecoder('latin1').decode(pdfBytes);

  // We look for /TrimBox, /CropBox, /MediaBox patterns
  // PDF spec: /BoxName [x1 y1 x2 y2]  or  /BoxName[x1 y1 x2 y2]
  const boxRegex = (name: BoxType) => {
    // Match /Name followed by optional whitespace then [ ... ]
    // Numbers can be negative, decimal
    const pattern = new RegExp(
      `/${name}\\s*\\[\\s*([\\d.\\-]+)\\s+([\\d.\\-]+)\\s+([\\d.\\-]+)\\s+([\\d.\\-]+)\\s*\\]`,
      'g'
    );
    return pattern;
  };

  const findBox = (name: BoxType): [number, number, number, number] | null => {
    const regex = boxRegex(name);
    // PDF spec allows /MediaBox [0 0 0 0] placeholders and rasterizer scratch
    // pages; TrimBox in press-ready PDFs is sometimes duplicated with a
    // degenerate first occurrence. Walk all matches and return the first that
    // parses to a plausibly-sized page.
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const vals = [
        parseFloat(match[1]),
        parseFloat(match[2]),
        parseFloat(match[3]),
        parseFloat(match[4]),
      ] as [number, number, number, number];
      if (!vals.every(v => Number.isFinite(v))) continue;
      const wPts = Math.abs(vals[2] - vals[0]);
      const hPts = Math.abs(vals[3] - vals[1]);
      // 14 pt ≈ 5 mm, 14170 pt ≈ 5000 mm — reject degenerate / absurd boxes.
      if (wPts < 14 || hPts < 14 || wPts > 14170 || hPts > 14170) continue;
      console.log(`PDF raw parse — ${name}:`, vals);
      return vals;
    }
    return null;
  };

  const priority: BoxType[] = ['TrimBox', 'CropBox', 'MediaBox'];

  for (const boxType of priority) {
    const vals = findBox(boxType);
    if (vals) {
      return { type: boxType, values: vals };
    }
  }

  return null;
}

/**
 * Extract every box (TrimBox, CropBox, MediaBox) found in the raw bytes for page 1.
 */
export function extractAllBoxes(pdfBytes: ArrayBuffer): Partial<Record<BoxType, [number, number, number, number]>> {
  const text = new TextDecoder('latin1').decode(pdfBytes);
  const out: Partial<Record<BoxType, [number, number, number, number]>> = {};
  const names: BoxType[] = ['TrimBox', 'CropBox', 'MediaBox'];
  for (const name of names) {
    const pattern = new RegExp(
      `/${name}\\s*\\[\\s*([\\d.\\-]+)\\s+([\\d.\\-]+)\\s+([\\d.\\-]+)\\s+([\\d.\\-]+)\\s*\\]`
    );
    const m = pattern.exec(text);
    if (m) {
      const vals = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])] as [number, number, number, number];
      if (vals.every(v => !isNaN(v))) out[name] = vals;
    }
  }
  return out;
}
