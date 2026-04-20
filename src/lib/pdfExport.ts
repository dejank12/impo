import jsPDF from 'jspdf';
import { ImpositionResult, BindingType, PaperType, SignatureSplit, MixedImpositionResult } from './types';
import { OptimizationSuggestion, calcInterGaps, calcMixedInterGaps } from './calculations';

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
}

const BINDING_LABELS: Record<BindingType, string> = {
  'perfect': 'Perfect Binding',
  'perfect-sawing': 'Perfect Binding + Sawing',
  'hardcover': 'Hardcover',
  'saddle-stitch': 'Saddle Stitch',
  'free-bind': 'Open Binding',
};

function transliterate(str: string): string {
  const map: Record<string, string> = {
    'А':'A','Б':'B','В':'V','Г':'G','Д':'D',
    'Ђ':'Đ','Е':'E','Ж':'Ž','З':'Z','И':'I',
    'Ј':'J','К':'K','Л':'L','Љ':'Lj','М':'M',
    'Н':'N','Њ':'Nj','О':'O','П':'P','Р':'R',
    'С':'S','Т':'T','Ћ':'Ć','У':'U','Ф':'F',
    'Х':'H','Ц':'C','Ч':'Č','Џ':'Dž','Ш':'Š',
    'а':'a','б':'b','в':'v','г':'g','д':'d',
    'ђ':'đ','е':'e','ж':'ž','з':'z','и':'i',
    'ј':'j','к':'k','л':'l','љ':'lj','м':'m',
    'н':'n','њ':'nj','о':'o','п':'p','р':'r',
    'с':'s','т':'t','ћ':'ć','у':'u','ф':'f',
    'х':'h','ц':'c','ч':'č','џ':'dž','ш':'š',
  };
  return str.split('').map(c => map[c] ?? c).join('');
}

export function exportResultsPdf(data: ExportData) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageW = 210;
  const margin = 15;
  const contentW = pageW - 2 * margin;
  let y = margin;

  const checkPage = (needed: number) => {
    if (y + needed > 280) {
      doc.addPage();
      y = margin;
    }
  };

  // Title
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Imposition Calculation Report', margin, y);
  y += 10;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(120);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  y += 4;
  doc.text(`Source: ${transliterate(data.pdfFileName || 'Manual entry')}`, margin, y);
  doc.setTextColor(0);
  y += 10;

  // --- Section: Input Parameters ---
  const sectionTitle = (title: string) => {
    checkPage(20);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(40, 80, 160);
    doc.text(title, margin, y);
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
    doc.text(`${label}:`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, margin + 55, y);
    y += 5;
  };

  sectionTitle('1. Input Parameters');
  labelValue('PDF Dimensions', `${data.pdfWidth} x ${data.pdfHeight} mm`);
  labelValue('PDF Pages', `${data.pdfPages}`);
  labelValue('Bleed', `${data.bleed} mm`);
  labelValue('Binding Type', BINDING_LABELS[data.binding]);
  labelValue('Book Block Paper', `${data.paper.name} (${data.paper.weight}gsm, ${data.paper.thickness}mm)`);
  labelValue('Cut Marks Distance', `${data.cutMarks} mm`);
  labelValue('Cover Calculation', data.coverEnabled ? 'Enabled' : 'Disabled');
  y += 3;

  // --- Section: Block Dimensions ---
  sectionTitle('2. Book Block Dimensions');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');

  const describeBlockFormula = () => {
    const w = data.pdfWidth;
    const h = data.pdfHeight;
    const b = data.bleed;
    switch (data.binding) {
      case 'perfect':
        return [
          `Binding: Perfect — each page printed individually with bleed on all sides.`,
          `Wr = Wpdf + 2 x bleed = ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`,
          `Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`,
        ];
      case 'free-bind':
        return [
          `Binding: Open Binding — loose sheets with cover, same block layout as perfect binding.`,
          `Wr = Wpdf + 2 x bleed = ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`,
          `Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`,
        ];
      case 'perfect-sawing':
        return [
          `Binding: Perfect + Sawing — pages printed in pairs (2-up), bleed on outer edges.`,
          `Wr = 2 x Wpdf + 2 x bleed = 2 x ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`,
          `Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`,
        ];
      case 'hardcover':
        return [
          `Binding: Hardcover — pages printed in pairs (2-up), bleed on outer edges.`,
          `Wr = 2 x Wpdf + 2 x bleed = 2 x ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`,
          `Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`,
        ];
      case 'saddle-stitch':
        return [
          `Binding: Saddle Stitch — pages printed in pairs (2-up), bleed on outer edges.`,
          `Wr = 2 x Wpdf + 2 x bleed = 2 x ${w} + 2 x ${b} = ${data.wrBlock.toFixed(1)} mm`,
          `Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${data.hrBlock.toFixed(1)} mm`,
        ];
    }
  };

  for (const line of describeBlockFormula()) {
    checkPage(6);
    doc.text(line, margin, y);
    y += 5;
  }

  labelValue('Real Block Size', `${data.wrBlock.toFixed(1)} x ${data.hrBlock.toFixed(1)} mm`);
  y += 3;

  // --- Section: Signature Split (if applicable) ---
  if (data.signatureSplit && (data.binding === 'perfect-sawing' || data.binding === 'hardcover')) {
    sectionTitle('3. Signature Split');
    const sig = data.signatureSplit;
    labelValue('Total Pages (rounded to 4)', `${sig.totalPages}`);

    if (sig.setsB > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      checkPage(6);
      doc.text(`Split: ${sig.setsA} sets x ${sig.pagesA} pages + ${sig.setsB} sets x ${sig.pagesB} pages`, margin, y);
      y += 5;
      doc.text(`  = ${sig.setsA * sig.pagesA} + ${sig.setsB * sig.pagesB} = ${sig.totalPages} pages`, margin, y);
      y += 5;
    } else {
      doc.text(`Split: ${sig.setsA} sets x ${sig.pagesA} pages = ${sig.totalPages} pages`, margin, y);
      y += 5;
    }

    labelValue(`Thickness (${sig.pagesA}p set)`, `${sig.thicknessA.toFixed(2)} mm`);
    if (sig.setsB > 0) {
      labelValue(`Thickness (${sig.pagesB}p set)`, `${sig.thicknessB.toFixed(2)} mm`);
    }
    if (sig.warning) {
      doc.setTextColor(180, 80, 0);
      checkPage(6);
      doc.text(`Warning: ${sig.warning}`, margin, y);
      doc.setTextColor(0);
      y += 5;
    }
    y += 3;
  }

  // --- Section: Cover Dimensions (if enabled) ---
  if (data.coverEnabled && data.wrCover && data.hrCover) {
    sectionTitle(data.signatureSplit ? '4. Cover Dimensions' : '3. Cover Dimensions');
    labelValue('Spine Thickness', `${data.spineThickness?.toFixed(1) || '—'} mm`);
    labelValue('Real Cover Size', `${data.wrCover.toFixed(1)} x ${data.hrCover.toFixed(1)} mm`);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    checkPage(6);
    const Rt = data.spineThickness?.toFixed(1) || '0';
    doc.text(`Spine Rt = (pages / 2) x paper_thickness = (${data.pdfPages} / 2) x ${data.paper.thickness} = ${Rt} mm`, margin, y);
    y += 5;

    // Cover dimension formulas per binding type
    const w = data.pdfWidth;
    const h = data.pdfHeight;
    const b = data.bleed;
    const rt = data.spineThickness || 0;
    const coverLines: string[] = [];

    switch (data.binding) {
      case 'perfect':
        coverLines.push(`Wr = 2 x Wpdf + Rt + 1 + 2 x bleed = 2 x ${w} + ${Rt} + 1 + 2 x ${b} = ${(2 * w + rt + 1 + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${(h + 2 * b).toFixed(1)} mm`);
        break;
      case 'perfect-sawing':
        coverLines.push(`Wr = 2 x Wpdf + 1.15 x Rt + 1 + 2 x bleed = 2 x ${w} + 1.15 x ${Rt} + 1 + 2 x ${b} = ${(2 * w + 1.15 * rt + 1 + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${(h + 2 * b).toFixed(1)} mm`);
        break;
      case 'hardcover':
        coverLines.push(`Wr = 2 x (Wpdf - 4 + 10) + 1.15 x Rt + 4 + 2 x 20 = 2 x (${w} - 4 + 10) + 1.15 x ${Rt} + 4 + 2 x 20 = ${(2 * (w - 4 + 10) + 1.15 * rt + 4 + 2 * 20).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 6 + 2 x 20 = ${h} + 6 + 40 = ${(h + 6 + 40).toFixed(1)} mm`);
        break;
      case 'saddle-stitch':
        coverLines.push(`Wr = Wpdf + 2 x bleed = ${w} + 2 x ${b} = ${(w + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${(h + 2 * b).toFixed(1)} mm`);
        break;
      case 'free-bind':
        coverLines.push(`Wr = Wpdf + 2 x bleed = ${w} + 2 x ${b} = ${(w + 2 * b).toFixed(1)} mm`);
        coverLines.push(`Hr = Hpdf + 2 x bleed = ${h} + 2 x ${b} = ${(h + 2 * b).toFixed(1)} mm`);
        break;
    }

    for (const line of coverLines) {
      checkPage(6);
      doc.text(line, margin, y);
      y += 5;
    }

    if (data.lamination > 0) {
      checkPage(6);
      const lam = data.lamination;
      doc.text(`With lamination (${lam} mm): ${data.wrCover!.toFixed(1)} x ${data.hrCover!.toFixed(1)} mm`, margin, y);
      y += 5;
    }

    y += 3;
  }

  // --- Section: Best Block Result ---
  const drawResult = (title: string, result: ImpositionResult, wr: number, hr: number, suggestions: OptimizationSuggestion[]) => {
    sectionTitle(title);

    labelValue('Device', result.device.name);
    labelValue('Sheet', `${result.paper.name} (${result.paper.width} x ${result.paper.height} mm)`);
    labelValue('Orientation', result.orientation);
    labelValue('Layout', `${result.cols} x ${result.rows} = ${result.totalPagesPerSheet} pages/sheet`);
    labelValue('Waste', `${result.waste}%`);
    labelValue('Printable Area', `${result.printableWidth.toFixed(1)} x ${result.printableHeight.toFixed(1)} mm`);
    labelValue('Used Area', `${result.usedWidth.toFixed(1)} x ${result.usedHeight.toFixed(1)} mm`);
    {
      const { gapH, gapV } = calcInterGaps(result, wr, hr, data.cutMarks);
      if (result.cols > 1) labelValue('Gap between columns', `${gapH.toFixed(1)} mm`);
      if (result.rows > 1) labelValue('Gap between rows', `${gapV.toFixed(1)} mm`);
    }
    y += 2;

    // Calculation breakdown
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    checkPage(6);
    doc.text('Fit calculation:', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');

    if (result.orientation === 'portrait') {
      checkPage(12);
      doc.text(`Columns = floor(${result.printableWidth.toFixed(1)} / ${wr.toFixed(1)}) = ${result.cols}`, margin + 5, y); y += 5;
      doc.text(`Rows = floor(${result.printableHeight.toFixed(1)} / ${hr.toFixed(1)}) = ${result.rows}`, margin + 5, y); y += 5;
    } else {
      checkPage(12);
      doc.text(`Columns = floor(${result.printableWidth.toFixed(1)} / ${hr.toFixed(1)}) = ${result.cols}`, margin + 5, y); y += 5;
      doc.text(`Rows = floor(${result.printableHeight.toFixed(1)} / ${wr.toFixed(1)}) = ${result.rows}`, margin + 5, y); y += 5;
    }
    doc.text(`Total = ${result.cols} x ${result.rows} = ${result.totalPagesPerSheet} pages per sheet`, margin + 5, y); y += 5;

    // Draw sheet visualization
    checkPage(55);
    y += 3;
    const vizW = 80;
    const vizH = 50;
    const scale = Math.min(vizW / result.paper.width, vizH / result.paper.height);
    const sw = result.paper.width * scale;
    const sh = result.paper.height * scale;
    const vizX = margin;
    const vizY = y;

    // Sheet outline
    doc.setFillColor(240, 240, 240);
    doc.setDrawColor(180);
    doc.rect(vizX, vizY, sw, sh, 'FD');

    // Pages
    const pageW = (result.orientation === 'portrait' ? wr : hr) * scale;
    const pageH = (result.orientation === 'portrait' ? hr : wr) * scale;
    const gridW = result.cols * pageW;
    const gridH = result.rows * pageH;
    const offX = vizX + (sw - gridW) / 2;
    const offY = vizY + (sh - gridH) / 2;

    doc.setFillColor(200, 220, 255);
    doc.setDrawColor(60, 100, 180);
    for (let c = 0; c < result.cols; c++) {
      for (let r = 0; r < result.rows; r++) {
        doc.rect(offX + c * pageW + 0.5, offY + r * pageH + 0.5, pageW - 1, pageH - 1, 'FD');
      }
    }

    y += sh + 8;

    // Suggestions
    if (suggestions.length > 0) {
      checkPage(10 + suggestions.length * 5);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 120, 40);
      doc.text('Optimization tips:', margin, y);
      doc.setTextColor(0);
      y += 5;
      doc.setFont('helvetica', 'normal');
      for (const s of suggestions) {
        checkPage(6);
        doc.text(`• ${s.description} -> ${s.pagesPerSheet} per sheet (${s.waste}% waste)`, margin + 3, y);
        y += 5;
      }
      y += 3;
    }
  };

  if (data.bestBlock) {
    drawResult('Best Block Imposition Result', data.bestBlock, data.wrBlock, data.hrBlock, data.blockSuggestions);
  }

  if (data.bestCover && data.wrCover && data.hrCover) {
    drawResult('Best Cover Imposition Result', data.bestCover, data.wrCover, data.hrCover, data.coverSuggestions);
  }

  // --- Section: Single Paper Check ---
  if (data.singleCheckBlock || data.singleCheckCover) {
    sectionTitle('Single Paper Check');
    if (data.singleCheckDeviceName) {
      labelValue('Device', data.singleCheckDeviceName);
    }
    if (data.singleCheckPaperName) {
      labelValue('Paper', data.singleCheckPaperName);
    }

    if (data.singleCheckBlock) {
      y += 2;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      checkPage(8);
      doc.text('Block:', margin, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      labelValue('Layout', `${data.singleCheckBlock.cols} x ${data.singleCheckBlock.rows} = ${data.singleCheckBlock.totalPagesPerSheet} pages/sheet`);
      labelValue('Orientation', data.singleCheckBlock.orientation);
      labelValue('Waste', `${data.singleCheckBlock.waste}%`);
    }

    if (data.singleCheckCover) {
      y += 2;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      checkPage(8);
      doc.text('Cover:', margin, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      labelValue('Layout', `${data.singleCheckCover.cols} x ${data.singleCheckCover.rows} = ${data.singleCheckCover.totalPagesPerSheet} pages/sheet`);
      labelValue('Orientation', data.singleCheckCover.orientation);
      labelValue('Waste', `${data.singleCheckCover.waste}%`);
    }
  }

  // --- Section: Mixed Orientation Results ---
  const drawMixed = (title: string, mixed: MixedImpositionResult) => {
    sectionTitle(title);
    labelValue('Device', mixed.device.name);
    labelValue('Sheet', `${mixed.paper.name} (${mixed.paper.width} x ${mixed.paper.height} mm)`);
    labelValue('Split', `${mixed.splitDirection} at ${mixed.splitPosition.toFixed(1)} mm`);
    labelValue('Zone A', `${mixed.zoneA.cols} x ${mixed.zoneA.rows} ${mixed.zoneA.orientation} (${mixed.zoneA.cols * mixed.zoneA.rows} pages)`);
    labelValue('Zone B', `${mixed.zoneB.cols} x ${mixed.zoneB.rows} ${mixed.zoneB.orientation} (${mixed.zoneB.cols * mixed.zoneB.rows} pages)`);
    labelValue('Total per sheet', `${mixed.totalPagesPerSheet}`);
    labelValue('Waste', `${mixed.waste}%`);
    {
      const wr = mixed === data.mixedBlockResult ? data.wrBlock : (data.wrCover ?? data.wrBlock);
      const hr = mixed === data.mixedBlockResult ? data.hrBlock : (data.hrCover ?? data.hrBlock);
      const gaps = calcMixedInterGaps(mixed, wr, hr, data.cutMarks);
      if (mixed.zoneA.cols > 1) labelValue('Zone A gap (cols)', `${gaps.zoneA.gapH.toFixed(1)} mm`);
      if (mixed.zoneA.rows > 1) labelValue('Zone A gap (rows)', `${gaps.zoneA.gapV.toFixed(1)} mm`);
      if (mixed.zoneB.cols > 1) labelValue('Zone B gap (cols)', `${gaps.zoneB.gapH.toFixed(1)} mm`);
      if (mixed.zoneB.rows > 1) labelValue('Zone B gap (rows)', `${gaps.zoneB.gapV.toFixed(1)} mm`);
    }
    y += 4;
  };

  if (data.mixedBlockResult) {
    drawMixed('Block — Mixed Orientation', data.mixedBlockResult);
  }
  if (data.mixedCoverResult) {
    drawMixed('Cover — Mixed Orientation', data.mixedCoverResult);
  }

  doc.save('imposition-report.pdf');
}
