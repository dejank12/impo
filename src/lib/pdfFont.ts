import type jsPDF from 'jspdf';

/** Matches REPORT_FONT_FAMILY in the generated reportFont.ts — declared here so
 *  importing the family name does not pull in 210 kB of base64. */
const FAMILY = 'LiberationSans';

/**
 * Text encoding for the generated PDF reports.
 *
 * jsPDF's built-in Helvetica can only encode **cp1252**. `š ž Š Ž` happen to
 * live there, but `č ć đ Č Ć Đ` do not — and when jsPDF meets an unencodable
 * character it silently re-encodes that whole string as UTF-16, which the
 * cp1252 font then draws as letter-blank-letter with the diacritic dropped
 * ("R a z m a k  i z m e  u  r e d o v a"). Half the Serbian report came out
 * like that.
 *
 * So the reports embed Liberation Sans (see reportFont.ts) and write real
 * Serbian. The font is ~210 kB of base64, so it is loaded on demand — nobody
 * pays for it until they export. If that load fails the report is still
 * produced, with the text folded to ASCII instead of corrupted.
 */

/** Serbian Cyrillic → Serbian Latin. The reports are Latin-script, and the
 *  embedded subset carries no Cyrillic, so this runs on both paths. */
const CYRILLIC_TO_LATIN: Record<string, string> = {
  'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I',
  'Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M','Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R',
  'С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F','Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š',
  'а':'a','б':'b','в':'v','г':'g','д':'d','ђ':'đ','е':'e','ж':'ž','з':'z','и':'i',
  'ј':'j','к':'k','л':'l','љ':'lj','м':'m','н':'n','њ':'nj','о':'o','п':'p','р':'r',
  'с':'s','т':'t','ћ':'ć','у':'u','ф':'f','х':'h','ц':'c','ч':'č','џ':'dž','ш':'š',
};

/** Serbian / Croatian Latin → ASCII, for the no-font fallback. */
const ASCII_FOLD: Record<string, string> = {
  'č':'c','ć':'c','đ':'dj','š':'s','ž':'z',
  'Č':'C','Ć':'C','Đ':'Dj','Š':'S','Ž':'Z',
  '–':'-','—':'-','’':"'",'‘':"'",'“':'"','”':'"','„':'"','…':'...','×':'x','•':'-',
};

/** Characters above Latin-1 that the embedded subset actually contains. */
const SUBSET_EXTRA = new Set('ČčĆćĐđŠšŽž–—‘’“”„…•€™≤≥≈→'.split(''));

const map = (str: string, table: Record<string, string>) =>
  str.split('').map(c => table[c] ?? c).join('');

/** Latin-script text with diacritics intact — for the embedded font. */
export function toLatin(str: string): string {
  return map(str, CYRILLIC_TO_LATIN)
    .split('')
    // Anything the subset lacks (CJK, emoji, Greek) would draw as a blank box.
    .map(c => (c.codePointAt(0)! > 0xff && !SUBSET_EXTRA.has(c) ? '?' : c))
    .join('');
}

/** ASCII-only text — for the built-in Helvetica fallback. */
export function pdfSafe(str: string): string {
  return map(map(str, CYRILLIC_TO_LATIN), ASCII_FOLD)
    .split('')
    .map(c => (c.codePointAt(0)! > 0xff ? '?' : c))
    .join('');
}

export interface ReportFont {
  /** Family to pass to doc.setFont(), already registered on the document. */
  family: string;
  /** Encoder matching that family. */
  text: (s: string) => string;
}

const HELVETICA_FALLBACK: ReportFont = { family: 'helvetica', text: pdfSafe };

/**
 * Register the embedded font on `doc`. Falls back to Helvetica + ASCII if the
 * chunk cannot be loaded, so an export never fails over a font.
 */
export async function installReportFont(doc: jsPDF): Promise<ReportFont> {
  try {
    const { REPORT_FONT_FACES } = await import('./reportFont');
    for (const face of REPORT_FONT_FACES) {
      doc.addFileToVFS(face.file, face.data);
      doc.addFont(face.file, FAMILY, face.style);
    }
    // Prove the family took before committing to it.
    doc.setFont(FAMILY, 'normal');
    return { family: FAMILY, text: toLatin };
  } catch (err) {
    console.warn('[pdf] embedded font unavailable, falling back to Helvetica', err);
    doc.setFont('helvetica', 'normal');
    return HELVETICA_FALLBACK;
  }
}
