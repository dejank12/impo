import jsPDF from 'jspdf';
import { ImpositionResult, BindingType, PaperType, SignatureSplit, MixedImpositionResult, CoverSettings } from './types';
import { OptimizationSuggestion, calcInterGaps, calcMixedInterGaps, DEFAULT_COVER_SETTINGS, calcRecommendedSpiralDiameter, resolveHardcover, hardcoverSpineAllowance } from './calculations';
import { layoutSheet, layoutMixedSheet } from './sheetGeometry';
import { Lang, TranslationKey, translations } from './translations';

interface ExportData {
  pdfWidth: number;
  pdfHeight: number;
  pdfPages: number;
  bleed: number;
  binding: BindingType;
  paper: PaperType;
  cutMarks: number;
  wrBlock: number;
  hrBlock: number;
  wrCover?: number;
  hrCover?: number;
  spineThickness?: number;
  coverEnabled: boolean;
  lamination: number;
  signatureSplit?: SignatureSplit | null;
  pdfFileName?: string;
  bestBlock: ImpositionResult | null;
  bestCover: ImpositionResult | null;
  blockSuggestions: OptimizationSuggestion[];
  coverSuggestions: OptimizationSuggestion[];
  singleCheckBlock?: ImpositionResult | null;
  singleCheckCover?: ImpositionResult | null;
  singleCheckDeviceName?: string;
  singleCheckPaperName?: string;
  mixedBlockResult?: MixedImpositionResult | null;
  mixedCoverResult?: MixedImpositionResult | null;
  lang: Lang;
  coverSettings?: CoverSettings;
}

const BINDING_LABEL_KEYS: Record<BindingType, TranslationKey> = {
  'perfect': 'perfect',
  'perfect-sawing': 'perfectSawing',
  'hardcover': 'hardcover',
  'saddle-stitch': 'saddleStitch',
  'free-bind': 'freeBind',
  'spiral': 'spiral',
};

/**
 * Fold text to ASCII before it reaches jsPDF.
 *
 * jsPDF's built-in Helvetica can only encode **cp1252**. `š ž Š Ž` happen to live
 * there, but `č ć đ Č Ć Đ` do not — and when jsPDF meets an unencodable character
 * it silently re-encodes that whole string as UTF-16, which the cp1252 font then
 * draws as letter-blank-letter-blank with the diacritic dropped ("R a z m a k
 * i z m e  u  r e d o v a"). Half the Serbian report rendered as garbage that way.
 *
 * Folding everything — not just the unencodable characters — keeps the report
 * visually consistent instead of mixing correct `montaže` with broken `Uređaj`.
 * If true diacritics are ever wanted, embed a Unicode TTF (addFileToVFS +
 * addFont, normal/bold/italic) and make this function the identity.
 */
const ASCII_FOLD: Record<string, string> = {
  // Serbian / Croatian Latin
  'č':'c','ć':'c','đ':'dj','š':'s','ž':'z',
  'Č':'C','Ć':'C','Đ':'Dj','Š':'S','Ž':'Z',
  // Serbian Cyrillic
  'А':'A','Б':'B','В':'V','Г':'G','Д':'D',
  'Ђ':'Dj','Е':'E','Ж':'Z','З':'Z','И':'I',
  'Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M',
  'Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R',
  'С':'S','Т':'T','Ћ':'C','У':'U','Ф':'F',
  'Х':'H','Ц':'C','Ч':'C','Џ':'Dz','Ш':'S',
  'а':'a','б':'b','в':'v','г':'g','д':'d',
  'ђ':'dj','е':'e','ж':'z','з':'z','и':'i',
  'ј':'j','к':'k','л':'l','љ':'lj','м':'m',
  'н':'n','њ':'nj','о':'o','п':'p','р':'r',
  'с':'s','т':'t','ћ':'c','у':'u','ф':'f',
  'х':'h','ц':'c','ч':'c','џ':'dz','ш':'s',
  // Typography that sneaks in from file names
  '–':'-','—':'-','’':"'",'‘':"'",'“':'"','”':'"','…':'...','×':'x','·':'-',
};

/** Code points above Latin-1 that cp1252 — and therefore Helvetica — can encode. */
const CP1252_EXTRA = new Set('€‚ƒ„†‡ˆ‰‹Œ•˜™›œŸ'.split(''));

export function pdfSafe(str: string): string {
  return str
    .split('')
    .map(c => ASCII_FOLD[c] ?? c)
    // Anything still outside cp1252 (a Greek or Cyrillic file name, CJK, emoji)
    // would trip the same UTF-16 fallback — replace it rather than corrupt the line.
    .map(c => (c.codePointAt(0)! > 0xff && !CP1252_EXTRA.has(c) ? '?' : c))
    .join('');
}

function formatSuggestion(s: OptimizationSuggestion, t: (k: TranslationKey) => string): string {
  const totalDelta = Math.max(Math.abs(s.bleedDelta), Math.abs(s.cutMarksDelta));
  const prefix =
    s.kind === 'both' ? t('sugReducingBoth') :
    s.kind === 'bleed' ? t('sugReducingBleed') :
    t('sugReducingCutMarks');
  const base = `${prefix} ${totalDelta} ${t('sugMm')} ${t('sugOn')} ${s.deviceName} / ${s.paperName}`;
  return s.layout === 'mixed' ? `${base} ${t('sugMixedSuffix')}` : base;
}

export function exportResultsPdf(data: ExportData) {
  const lang = data.lang;
  const t = (k: TranslationKey) => (translations[lang][k] ?? translations.en[k] ?? k) as string;
  const settings = data.coverSettings;
  const D = DEFAULT_COVER_SETTINGS;

  const doc = new jsPDF('p', 'mm', 'a4');
  const pageW = 210;
  const pageH = 297;
  const margin = 15;
  const contentW = pageW - 2 * margin;
  const bottomLimit = pageH - margin - 6; // leave room for the page footer
  let y = margin;

  /** Single funnel for page text — everything is ASCII-folded. See pdfSafe(). */
  const drawText = (s: string, x: number, yy: number, opts?: Parameters<typeof doc.text>[3]) =>
    doc.text(pdfSafe(s), x, yy, opts);

  const checkPage = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = margin;
    }
  };

  // Title
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  drawText(t('pdfReportTitle'), margin, y);
  y += 10;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(120);
  drawText(`${t('pdfGenerated')}: ${new Date().toLocaleString()}`, margin, y);
  y += 4;
  drawText(`${t('pdfSource')}: ${data.pdfFileName || t('pdfManualEntry')}`, margin, y);
  doc.setTextColor(0);
  y += 10;

  const sectionTitle = (title: string) => {
    checkPage(20);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(40, 80, 160);
    drawText(title, margin, y);
    y += 1;
    doc.setDrawColor(40, 80, 160);
    doc.line(margin, y, margin + contentW, y);
    doc.setTextColor(0);
    doc.setDrawColor(0);
    y += 6;
  };

  const labelValue = (label: string, value: string) => {
    checkPage(7);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    drawText(`${label}:`, margin, y);
    doc.setFont('helvetica', 'normal');
    drawText(value, margin + 55, y);
    y += 5;
  };

  // --- 1. Inputs ---
  sectionTitle(t('pdfSecInputs'));
  labelValue(t('pdfPdfDimensions'), `${data.pdfWidth} x ${data.pdfHeight} mm`);
  labelValue(t('pdfPdfPages'), `${data.pdfPages}`);
  labelValue(t('bleed'), `${data.bleed} mm`);
  labelValue(t('pdfBindingType'), t(BINDING_LABEL_KEYS[data.binding]));
  labelValue(t('pdfBookBlockPaper'), `${data.paper.name}${data.paper.manufacturer ? ` · ${data.paper.manufacturer}` : ''} (${data.paper.weight}gsm, ${data.paper.thickness}mm)`);
  labelValue(t('pdfCutMarksDistance'), `${data.cutMarks} mm`);
  labelValue(t('pdfCoverCalculation'), data.coverEnabled ? t('pdfEnabled') : t('pdfDisabled'));
  y += 3;

  // --- 2. Block dimensions ---
  sectionTitle(t('pdfSecBlock'));

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');

  const w = data.pdfWidth;
  const h = data.pdfHeight;
  const b = data.bleed;
  const blockLines: string[] = [];
  switch (data.binding) {
    case 'perfect':
    case 'free-bind':
    case 'spiral':
      blockLines.push(`Wr = Wpdf + 2 x bleed = ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`);
      blockLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`);
      break;
    case 'perfect-sawing':
    case 'hardcover':
    case 'saddle-stitch':
      blockLines.push(`Wr = 2 x Wpdf + 2 x bleed = 2 x ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`);
      blockLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`);
      break;
  }
  for (const line of blockLines) {
    checkPage(6);
    drawText(line, margin, y);
    y += 5;
  }

  labelValue(t('pdfRealBlockSize'), `${data.wrBlock.toFixed(1)} x ${data.hrBlock.toFixed(1)} mm`);
  y += 3;

  // --- Signature ---
  if (data.signatureSplit && (data.binding === 'perfect-sawing' || data.binding === 'hardcover')) {
    sectionTitle(`3. ${t('pdfSecSignature')}`);
    const sig = data.signatureSplit;
    labelValue(t('pdfTotalPages'), `${sig.totalPages}`);
    if (sig.setsB > 0) {
      checkPage(6);
      drawText(`${t('pdfSplit')}: ${sig.setsA} ${t('pdfSets')} x ${sig.pagesA} ${t('pdfPagesWord')} + ${sig.setsB} ${t('pdfSets')} x ${sig.pagesB} ${t('pdfPagesWord')}`, margin, y);
      y += 5;
      drawText(`  = ${sig.setsA * sig.pagesA} + ${sig.setsB * sig.pagesB} = ${sig.totalPages} ${t('pdfPagesWord')}`, margin, y);
      y += 5;
    } else {
      drawText(`${t('pdfSplit')}: ${sig.setsA} ${t('pdfSets')} x ${sig.pagesA} ${t('pdfPagesWord')} = ${sig.totalPages} ${t('pdfPagesWord')}`, margin, y);
      y += 5;
    }
    labelValue(`${t('pdfThickness')} (${sig.pagesA}p)`, `${sig.thicknessA.toFixed(2)} mm`);
    if (sig.setsB > 0) {
      labelValue(`${t('pdfThickness')} (${sig.pagesB}p)`, `${sig.thicknessB.toFixed(2)} mm`);
    }
    if (sig.warning) {
      doc.setTextColor(180, 80, 0);
      checkPage(6);
      drawText(`${t('pdfWarning')}: ${sig.warning}`, margin, y);
      doc.setTextColor(0);
      y += 5;
    }
    y += 3;
  }

  // --- Cover ---
  if (data.coverEnabled && data.wrCover && data.hrCover) {
    sectionTitle(`${data.signatureSplit ? '4' : '3'}. ${t('pdfSecCover')}`);
    labelValue(t('pdfSpineThickness'), `${data.spineThickness?.toFixed(1) || '—'} mm`);
    labelValue(t('pdfRealCoverSize'), `${data.wrCover.toFixed(1)} x ${data.hrCover.toFixed(1)} mm`);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    checkPage(6);
    const Rt = data.spineThickness?.toFixed(1) || '0';
    drawText(`Rt = (pages / 2) x paper_thickness = (${data.pdfPages} / 2) x ${data.paper.thickness} = ${Rt} mm`, margin, y);
    y += 5;

    const rt = data.spineThickness || 0;
    const coverLines: string[] = [];
    switch (data.binding) {
      case 'perfect': {
        const ex = settings?.perfect?.spineExtra ?? D.perfect.spineExtra;
        coverLines.push(`Wr = 2 x Wpdf + Rt + ${ex} + 2 x bleed = ${(2 * w + rt + ex + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${(h + 2 * b).toFixed(1)} mm`);
        break;
      }
      case 'perfect-sawing': {
        const m = settings?.perfectSawing?.spineMultiplier ?? D.perfectSawing.spineMultiplier;
        const ex = settings?.perfectSawing?.spineExtra ?? D.perfectSawing.spineExtra;
        coverLines.push(`Wr = 2 x Wpdf + ${m} x Rt + ${ex} + 2 x bleed = ${(2 * w + m * rt + ex + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${(h + 2 * b).toFixed(1)} mm`);
        break;
      }
      case 'hardcover': {
        const s = resolveHardcover(settings);
        const al = hardcoverSpineAllowance(settings);
        coverLines.push(`${t('hardcoverSpineType')}: ${t(s.spineType === 'round' ? 'spineRound' : 'spineFlat')} (+${al} mm)`);
        coverLines.push(`Wr = 2 x (Wpdf + ${s.edgeInset} + ${s.wrap}) + ${s.spineMultiplier} x Rt + ${al} + 2 x ${s.boardMargin} = ${(2 * (w + s.edgeInset + s.wrap) + rt * s.spineMultiplier + al + 2 * s.boardMargin).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + ${s.heightExtra} + 2 x ${s.boardMargin} = ${(h + s.heightExtra + 2 * s.boardMargin).toFixed(1)} mm`);
        break;
      }
      case 'saddle-stitch':
      case 'free-bind':
      case 'spiral':
        coverLines.push(`Wr = Wpdf + 2 x bleed = ${(w + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${(h + 2 * b).toFixed(1)} mm`);
        break;
    }
    for (const line of coverLines) {
      checkPage(6);
      drawText(line, margin, y);
      y += 5;
    }

    if (data.binding === 'spiral' && data.spineThickness != null) {
      const dia = calcRecommendedSpiralDiameter(data.spineThickness, settings);
      checkPage(6);
      drawText(`${t('spiralDiameter')} ${dia.toFixed(1)} mm`, margin, y);
      y += 5;
    }

    if (data.lamination > 0) {
      checkPage(6);
      drawText(`${t('pdfWithLamination')} (${data.lamination} mm): ${data.wrCover.toFixed(1)} x ${data.hrCover.toFixed(1)} mm`, margin, y);
      y += 5;
    }
    y += 3;
  }

  /** Sheet outline + printable area, drawn to the same scale. Returns the box height. */
  const drawSheetFrame = (
    sheetW: number,
    sheetH: number,
    usable: { x: number; y: number; w: number; h: number },
    scale: number,
    vizX: number,
    vizY: number
  ) => {
    doc.setFillColor(242, 242, 242);
    doc.setDrawColor(150);
    doc.setLineWidth(0.2);
    doc.rect(vizX, vizY, sheetW * scale, sheetH * scale, 'FD');
    doc.setDrawColor(190);
    doc.setLineDashPattern([0.8, 0.8], 0);
    doc.rect(vizX + usable.x * scale, vizY + usable.y * scale, usable.w * scale, usable.h * scale, 'D');
    doc.setLineDashPattern([], 0);
  };

  /** Caption lines placed to the right of a sheet drawing. */
  const vizNotes = (lines: string[], x: number, top: number) => {
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(110);
    let ny = top + 3;
    for (const line of lines) {
      drawText(line, x, ny);
      ny += 3.4;
    }
    doc.setTextColor(0);
  };

  // The sheet is always drawn short-side-horizontal, because that is how
  // calcImposition reasons about it (cols along the short side).
  const VIZ_BOX = 52;

  const drawSheetViz = (result: ImpositionResult, wr: number, hr: number) => {
    const L = layoutSheet(result, wr, hr, data.cutMarks);
    const scale = Math.min(VIZ_BOX / L.sheetW, VIZ_BOX / L.sheetH);
    const sw = L.sheetW * scale;
    const sh = L.sheetH * scale;
    checkPage(sh + 10);
    y += 3;
    const vizX = margin;
    const vizY = y;

    drawSheetFrame(L.sheetW, L.sheetH, L.usable, scale, vizX, vizY);

    if (L.overflow) {
      doc.setFillColor(255, 215, 215);
      doc.setDrawColor(200, 60, 60);
    } else {
      doc.setFillColor(200, 220, 255);
      doc.setDrawColor(60, 100, 180);
    }
    for (const p of L.pages) {
      doc.rect(vizX + p.x * scale, vizY + p.y * scale, p.w * scale, p.h * scale, 'FD');
    }
    doc.setDrawColor(0);
    doc.setLineWidth(0.2);

    vizNotes(
      [
        `${t('pdfPressView')}: ${L.sheetW} x ${L.sheetH} mm`,
        `${t('pdfLayout')}: ${result.cols} x ${result.rows} (${result.orientation === 'portrait' ? t('portrait') : t('landscape')})`,
        `${t('pdfUsedArea')}: ${result.usedWidth.toFixed(1)} x ${result.usedHeight.toFixed(1)} mm`,
        `${t('pdfWaste')}: ${result.waste}%`,
        `- - -  ${t('pdfPrintableArea')}`,
      ],
      vizX + sw + 6,
      vizY
    );

    y += sh + 6;
  };

  const drawMixedSheetViz = (mixed: MixedImpositionResult, wr: number, hr: number) => {
    const L = layoutMixedSheet(mixed, wr, hr);
    const scale = Math.min(VIZ_BOX / L.sheetW, VIZ_BOX / L.sheetH);
    const sw = L.sheetW * scale;
    const sh = L.sheetH * scale;
    checkPage(sh + 10);
    y += 3;
    const vizX = margin;
    const vizY = y;

    drawSheetFrame(L.sheetW, L.sheetH, L.usable, scale, vizX, vizY);

    const drawZone = (pages: typeof L.zoneA.pages, fill: [number, number, number], stroke: [number, number, number]) => {
      doc.setFillColor(fill[0], fill[1], fill[2]);
      doc.setDrawColor(stroke[0], stroke[1], stroke[2]);
      for (const p of pages) {
        doc.rect(vizX + p.x * scale, vizY + p.y * scale, p.w * scale, p.h * scale, 'FD');
      }
    };
    drawZone(L.zoneA.pages, [200, 220, 255], [60, 100, 180]);
    drawZone(L.zoneB.pages, [200, 240, 210], [50, 160, 90]);

    // Guillotine cut
    doc.setDrawColor(220, 50, 50);
    doc.setLineDashPattern([1.5, 1], 0);
    if (L.cutAxis === 'x') {
      doc.line(vizX + L.cutPos * scale, vizY, vizX + L.cutPos * scale, vizY + sh);
    } else {
      doc.line(vizX, vizY + L.cutPos * scale, vizX + sw, vizY + L.cutPos * scale);
    }
    doc.setLineDashPattern([], 0);
    doc.setDrawColor(0);

    vizNotes(
      [
        `${t('pdfPressView')}: ${L.sheetW} x ${L.sheetH} mm`,
        `${t('pdfZoneA')}: ${mixed.zoneA.cols} x ${mixed.zoneA.rows} ${mixed.zoneA.orientation === 'portrait' ? t('portrait') : t('landscape')}`,
        `${t('pdfZoneB')}: ${mixed.zoneB.cols} x ${mixed.zoneB.rows} ${mixed.zoneB.orientation === 'portrait' ? t('portrait') : t('landscape')}`,
        `${t('pdfSplit')}: ${L.cutAxis === 'x' ? t('vertical') : t('horizontal')} @ ${L.cutPos.toFixed(1)} mm`,
        `${t('pdfWaste')}: ${mixed.waste}%`,
      ],
      vizX + sw + 6,
      vizY
    );

    y += sh + 6;
  };

  const drawResult = (title: string, result: ImpositionResult, wr: number, hr: number, suggestions: OptimizationSuggestion[]) => {
    sectionTitle(title);
    labelValue(t('pdfDevice'), result.device.name);
    labelValue(t('pdfSheet'), `${result.paper.name} (${result.paper.width} x ${result.paper.height} mm)`);
    labelValue(t('pdfOrientation'), result.orientation === 'portrait' ? t('portrait') : t('landscape'));
    labelValue(t('pdfLayout'), `${result.cols} x ${result.rows} = ${result.totalPagesPerSheet} ${t('pdfPagesPerSheet')}`);
    labelValue(t('pdfWaste'), `${result.waste}%`);
    labelValue(t('pdfPrintableArea'), `${result.printableWidth.toFixed(1)} x ${result.printableHeight.toFixed(1)} mm`);
    labelValue(t('pdfUsedArea'), `${result.usedWidth.toFixed(1)} x ${result.usedHeight.toFixed(1)} mm`);
    {
      const { gapH, gapV } = calcInterGaps(result, wr, hr, data.cutMarks);
      if (result.cols > 1) labelValue(t('gapBetweenColumns').replace(':', ''), `${gapH.toFixed(1)} mm`);
      if (result.rows > 1) labelValue(t('gapBetweenRows').replace(':', ''), `${gapV.toFixed(1)} mm`);
    }
    y += 2;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    checkPage(6);
    drawText(t('pdfFitCalculation'), margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');

    const pwLabel = result.orientation === 'portrait' ? wr : hr;
    const phLabel = result.orientation === 'portrait' ? hr : wr;
    checkPage(15);
    drawText(`${t('pdfColumns')} = floor(${result.printableWidth.toFixed(1)} / ${pwLabel.toFixed(1)}) = ${result.cols}`, margin + 5, y); y += 5;
    drawText(`${t('pdfRows')} = floor(${result.printableHeight.toFixed(1)} / ${phLabel.toFixed(1)}) = ${result.rows}`, margin + 5, y); y += 5;
    drawText(`${t('pdfTotal')} = ${result.cols} x ${result.rows} = ${result.totalPagesPerSheet} ${t('pdfPagesPerSheet')}`, margin + 5, y); y += 5;

    // visualization
    drawSheetViz(result, wr, hr);

    if (suggestions.length > 0) {
      checkPage(10 + suggestions.length * 5);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 120, 40);
      drawText(t('pdfOptimizationTips'), margin, y);
      doc.setTextColor(0);
      y += 5;
      doc.setFont('helvetica', 'normal');
      for (const s of suggestions) {
        checkPage(6);
        drawText(`• ${formatSuggestion(s, t)} -> ${s.pagesPerSheet} ${t('perSheet')} (${s.waste}% ${t('waste')})`, margin + 3, y);
        y += 5;
      }
      y += 3;
    }
  };

  if (data.bestBlock) {
    drawResult(t('pdfSecBestBlock'), data.bestBlock, data.wrBlock, data.hrBlock, data.blockSuggestions);
  }
  if (data.bestCover && data.wrCover && data.hrCover) {
    drawResult(t('pdfSecBestCover'), data.bestCover, data.wrCover, data.hrCover, data.coverSuggestions);
  }

  if (data.singleCheckBlock || data.singleCheckCover) {
    sectionTitle(t('pdfSecSingleCheck'));
    if (data.singleCheckDeviceName) labelValue(t('pdfDevice'), data.singleCheckDeviceName);
    if (data.singleCheckPaperName) labelValue(t('pdfPaper'), data.singleCheckPaperName);

    if (data.singleCheckBlock) {
      y += 2;
      doc.setFontSize(10); doc.setFont('helvetica', 'bold');
      checkPage(8); drawText(`${t('block')}:`, margin, y); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      labelValue(t('pdfLayout'), `${data.singleCheckBlock.cols} x ${data.singleCheckBlock.rows} = ${data.singleCheckBlock.totalPagesPerSheet} ${t('pdfPagesPerSheet')}`);
      labelValue(t('pdfOrientation'), data.singleCheckBlock.orientation === 'portrait' ? t('portrait') : t('landscape'));
      labelValue(t('pdfWaste'), `${data.singleCheckBlock.waste}%`);
      {
        const { gapH, gapV } = calcInterGaps(data.singleCheckBlock, data.wrBlock, data.hrBlock, data.cutMarks);
        if (data.singleCheckBlock.cols > 1) labelValue(t('gapBetweenColumns').replace(':', ''), `${gapH.toFixed(1)} mm`);
        if (data.singleCheckBlock.rows > 1) labelValue(t('gapBetweenRows').replace(':', ''), `${gapV.toFixed(1)} mm`);
      }
      drawSheetViz(data.singleCheckBlock, data.wrBlock, data.hrBlock);
    }
    if (data.singleCheckCover) {
      y += 2;
      doc.setFontSize(10); doc.setFont('helvetica', 'bold');
      checkPage(8); drawText(`${t('cover')}:`, margin, y); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      labelValue(t('pdfLayout'), `${data.singleCheckCover.cols} x ${data.singleCheckCover.rows} = ${data.singleCheckCover.totalPagesPerSheet} ${t('pdfPagesPerSheet')}`);
      labelValue(t('pdfOrientation'), data.singleCheckCover.orientation === 'portrait' ? t('portrait') : t('landscape'));
      labelValue(t('pdfWaste'), `${data.singleCheckCover.waste}%`);
      {
        const wrC = data.wrCover ?? data.wrBlock;
        const hrC = data.hrCover ?? data.hrBlock;
        const { gapH, gapV } = calcInterGaps(data.singleCheckCover, wrC, hrC, data.cutMarks);
        if (data.singleCheckCover.cols > 1) labelValue(t('gapBetweenColumns').replace(':', ''), `${gapH.toFixed(1)} mm`);
        if (data.singleCheckCover.rows > 1) labelValue(t('gapBetweenRows').replace(':', ''), `${gapV.toFixed(1)} mm`);
        drawSheetViz(data.singleCheckCover, wrC, hrC);
      }
    }
  }

  const drawMixed = (title: string, mixed: MixedImpositionResult) => {
    sectionTitle(title);
    labelValue(t('pdfDevice'), mixed.device.name);
    labelValue(t('pdfSheet'), `${mixed.paper.name} (${mixed.paper.width} x ${mixed.paper.height} mm)`);
    labelValue(t('pdfSplit'), `${mixed.splitDirection === 'horizontal' ? t('horizontal') : t('vertical')} @ ${mixed.splitPosition.toFixed(1)} mm`);
    labelValue(t('pdfZoneA'), `${mixed.zoneA.cols} x ${mixed.zoneA.rows} ${mixed.zoneA.orientation === 'portrait' ? t('portrait') : t('landscape')} (${mixed.zoneA.cols * mixed.zoneA.rows} ${t('pdfPagesWord')})`);
    labelValue(t('pdfZoneB'), `${mixed.zoneB.cols} x ${mixed.zoneB.rows} ${mixed.zoneB.orientation === 'portrait' ? t('portrait') : t('landscape')} (${mixed.zoneB.cols * mixed.zoneB.rows} ${t('pdfPagesWord')})`);
    labelValue(t('pdfTotalPerSheet'), `${mixed.totalPagesPerSheet}`);
    labelValue(t('pdfWaste'), `${mixed.waste}%`);
    {
      const wr = mixed === data.mixedBlockResult ? data.wrBlock : (data.wrCover ?? data.wrBlock);
      const hr = mixed === data.mixedBlockResult ? data.hrBlock : (data.hrCover ?? data.hrBlock);
      const gaps = calcMixedInterGaps(mixed, wr, hr, data.cutMarks);
      if (mixed.zoneA.cols > 1) labelValue(t('pdfZoneACols'), `${gaps.zoneA.gapH.toFixed(1)} mm`);
      if (mixed.zoneA.rows > 1) labelValue(t('pdfZoneARows'), `${gaps.zoneA.gapV.toFixed(1)} mm`);
      if (mixed.zoneB.cols > 1) labelValue(t('pdfZoneBCols'), `${gaps.zoneB.gapH.toFixed(1)} mm`);
      if (mixed.zoneB.rows > 1) labelValue(t('pdfZoneBRows'), `${gaps.zoneB.gapV.toFixed(1)} mm`);
    }
    {
      const wr = mixed === data.mixedBlockResult ? data.wrBlock : (data.wrCover ?? data.wrBlock);
      const hr = mixed === data.mixedBlockResult ? data.hrBlock : (data.hrCover ?? data.hrBlock);
      drawMixedSheetViz(mixed, wr, hr);
    }
    y += 4;
  };

  if (data.mixedBlockResult) drawMixed(t('pdfSecMixedBlock'), data.mixedBlockResult);
  if (data.mixedCoverResult) drawMixed(t('pdfSecMixedCover'), data.mixedCoverResult);

  // Footer on every page, added last so the total is known.
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(140);
    drawText('Imposinator - Hasta la vista, waste.', margin, pageH - margin + 2);
    drawText(`${t('pdfPageLabel')} ${p} / ${total}`, pageW - margin, pageH - margin + 2, { align: 'right' });
    doc.setTextColor(0);
  }

  doc.save('imposition-report.pdf');
}
