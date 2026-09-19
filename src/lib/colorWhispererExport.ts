import { PDFDocument } from 'pdf-lib';
import jsPDF from 'jspdf';
import { installReportFont } from './pdfFont';
import imposinatorLogoUrl from '@/assets/imposinator_logo.png';
import birografLogoUrl from '@/assets/birograf_logo.png';
import { SheetColorResult, BindingType } from './types';

export function downloadBlob(data: Uint8Array | ArrayBuffer, filename: string, mime = 'application/pdf') {
  const blob = new Blob([data instanceof ArrayBuffer ? data : (data as any).buffer ?? data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function splitPdfByColor(
  pdfData: ArrayBuffer,
  colorPageNumbers: number[],
  bwPageNumbers: number[]
): Promise<{ colorPdf: Uint8Array; bwPdf: Uint8Array }> {
  const srcDoc = await PDFDocument.load(pdfData);

  const colorDoc = await PDFDocument.create();
  const bwDoc = await PDFDocument.create();

  if (colorPageNumbers.length > 0) {
    const indices = colorPageNumbers.map(p => p - 1); // 1-based to 0-based
    const pages = await colorDoc.copyPages(srcDoc, indices);
    pages.forEach(p => colorDoc.addPage(p));
  }

  if (bwPageNumbers.length > 0) {
    const indices = bwPageNumbers.map(p => p - 1);
    const pages = await bwDoc.copyPages(srcDoc, indices);
    pages.forEach(p => bwDoc.addPage(p));
  }

  return {
    colorPdf: await colorDoc.save(),
    bwPdf: await bwDoc.save(),
  };
}

interface AnalysisData {
  fileName: string;
  totalPages: number;
  binding: BindingType;
  colorSheetCount: number;
  bwSheetCount: number;
  totalSheets: number;
  colorSheetRanges: string;
  bwSheetRanges: string;
  /** Every page on those sheets, PitStop syntax — what the operator types. */
  colorSheetPages: string;
  bwSheetPages: string;
  colorPages: string;
  bwPages: string;
  colorPairs: string;
  bwPairs: string;
  insertionGuide: { afterBwPage: number; insertCount: number }[];
  insertionString: string;
}

async function loadImageAsBase64(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function exportAnalysisPdf(data: AnalysisData) {
  const [imposinatorLogo, birografLogo] = await Promise.all([
    loadImageAsBase64(imposinatorLogoUrl).catch(() => ''),
    loadImageAsBase64(birografLogoUrl).catch(() => ''),
  ]);

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  // Serbian file names reach this report; see pdfFont.ts for why that matters.
  const font = await installReportFont(doc);
  const W = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentW = W - margin * 2;
  let y = margin;

  const addLine = (text: string, fontSize = 10, bold = false) => {
    if (y > 270) {
      doc.addPage();
      y = margin;
    }
    doc.setFontSize(fontSize);
    doc.setFont(font.family, bold ? 'bold' : 'normal');
    const lines = doc.splitTextToSize(font.text(text), contentW);
    doc.text(lines, margin, y);
    y += lines.length * fontSize * 0.4 + 2;
  };

  const addGap = (h = 4) => { y += h; };

  // Title
  addLine('Color Whisperer — Ink Analysis Report', 16, true);
  addGap(6);

  // Summary
  addLine(`File: ${data.fileName}`, 10);
  addLine(`Pages: ${data.totalPages}    Binding: ${data.binding}`, 10);
  addLine(`Total sheets: ${data.totalSheets}    Color: ${data.colorSheetCount}    K-only: ${data.bwSheetCount}`, 10);
  addGap(6);

  // Sheet ranges
  addLine('Color sheets', 11, true);
  addLine(data.colorSheetRanges || '—');
  addLine('Pages on those sheets (PitStop):', 9, true);
  addLine(data.colorSheetPages || '—', 9);
  addGap();
  addLine('K-only sheets', 11, true);
  addLine(data.bwSheetRanges || '—');
  addLine('Pages on those sheets (PitStop):', 9, true);
  addLine(data.bwSheetPages || '—', 9);
  addGap(6);

  // Pages
  addLine('Color pages', 11, true);
  addLine(data.colorPages || '—');
  addGap();
  addLine('Color page PAIRS', 11, true);
  addLine(data.colorPairs || '—');
  addGap();
  addLine('BW pages', 11, true);
  addLine(data.bwPages || '—');
  addGap();
  addLine('BW page PAIRS', 11, true);
  addLine(data.bwPairs || '—');
  addGap(6);

  // Fiery insertion guide
  if (data.insertionGuide.length > 0) {
    addLine('Fiery Insertion Guide', 11, true);
    addGap(2);
    addLine('#     After BW page     Insert', 9, true);
    data.insertionGuide.forEach((entry, i) => {
      addLine(`${String(i + 1).padStart(2)}    ${String(entry.afterBwPage).padStart(10)}          ${entry.insertCount} ${entry.insertCount === 1 ? 'page' : 'pages'}`, 9);
    });
    addGap(4);
    addLine('Summary string:', 9, true);
    addLine(data.insertionString, 9);
  }

  // Draw branded footer on every page
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const footerY = 279;
    // Separator line
    doc.setDrawColor(180);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY - 4, W - margin, footerY - 4);
    // Left: Imposinator logo + text
    if (imposinatorLogo) {
      try { doc.addImage(imposinatorLogo, 'PNG', margin, footerY - 3, 8, 8); } catch {}
    }
    doc.setFontSize(7);
    doc.setFont(font.family, 'bold');
    doc.setTextColor(80);
    doc.text('BiroGraf Imposinator', margin + 10, footerY + 1);
    doc.setFont(font.family, 'italic');
    doc.setFontSize(6);
    doc.text('Hasta la vista, waste.', margin + 10, footerY + 4);
    // Right: BiroGraf logo
    if (birografLogo) {
      try { doc.addImage(birografLogo, 'PNG', W - margin - 25, footerY - 3, 25, 8); } catch {}
    }
    doc.setTextColor(0);
  }

  const pdfBytes = doc.output('arraybuffer');
  downloadBlob(new Uint8Array(pdfBytes), data.fileName.replace(/\.pdf$/i, '') + '_analysis.pdf');
}
