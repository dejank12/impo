import { PaperType, PrintDevice, PaperSize } from './types';

let _id = 0;
const id = () => String(++_id);

const ALL_DEVICE_IDS = ['d1', 'd1b', 'd1c', 'd2', 'd4', 'd5'];
const DIGITAL_ONLY = ['d1', 'd1b', 'd1c', 'd2', 'd4']; // bez KBA (d5) — Samoa, Wibalin, prekomerno debeli kartoni

export const defaultPapers: PaperType[] = [
  { id: id(), name: '70g offset', manufacturer: 'Offset', weight: 70, thickness: 0.0700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '80g offset', manufacturer: 'Offset', weight: 80, thickness: 0.0900, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '80g samoa', manufacturer: 'Samoa', weight: 80, thickness: 0.0900, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '90g kunmat', manufacturer: 'Kunmat', weight: 90, thickness: 0.0850, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '90g kunsjaj', manufacturer: 'Kunsjaj', weight: 90, thickness: 0.0700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '90g offset', manufacturer: 'Offset', weight: 90, thickness: 0.0900, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '90g samoa', manufacturer: 'Samoa', weight: 90, thickness: 0.1170, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '100g kunmat', manufacturer: 'Kunmat', weight: 100, thickness: 0.0850, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '100g kunsilk', manufacturer: 'Kunsilk', weight: 100, thickness: 0.0850, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '100g kunsjaj', manufacturer: 'Kunsjaj', weight: 100, thickness: 0.0800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '100g offset', manufacturer: 'Offset', weight: 100, thickness: 0.1000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '100g samoa', manufacturer: 'Samoa', weight: 100, thickness: 0.1300, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '115g MegaArt volume Sappi', manufacturer: 'Sappi', weight: 115, thickness: 0.1100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '115g kunmat', manufacturer: 'Kunmat', weight: 115, thickness: 0.0900, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '115g kunsilk', manufacturer: 'Kunsilk', weight: 115, thickness: 0.1000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '115g kunsjaj', manufacturer: 'Kunsjaj', weight: 115, thickness: 0.0900, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '115g samoa', manufacturer: 'Samoa', weight: 115, thickness: 0.1500, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '120g Wibalin Natural', manufacturer: 'Wibalin', weight: 120, thickness: 0.2000, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '120g offset', manufacturer: 'Offset', weight: 120, thickness: 0.1150, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g samoa', manufacturer: 'Samoa', weight: 120, thickness: 0.1050, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '130g kunmat', manufacturer: 'Kunmat', weight: 130, thickness: 0.1100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '130g kunsilk', manufacturer: 'Kunsilk', weight: 130, thickness: 0.1080, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '130g kunsjaj', manufacturer: 'Kunsjaj', weight: 130, thickness: 0.1050, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '130g samoa', manufacturer: 'Samoa', weight: 130, thickness: 0.1700, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '135g Condat perigord mat', manufacturer: 'Condat', weight: 135, thickness: 0.1300, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '135g kunmat', manufacturer: 'Kunmat', weight: 135, thickness: 0.1150, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '135g kunsilk', manufacturer: 'Kunsilk', weight: 135, thickness: 0.1150, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '135g kunsjaj', manufacturer: 'Kunsjaj', weight: 135, thickness: 0.1080, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '140g offset', manufacturer: 'Offset', weight: 140, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g kunmat', manufacturer: 'Kunmat', weight: 150, thickness: 0.1220, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g kunsilk', manufacturer: 'Kunsilk', weight: 150, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g kunsjaj', manufacturer: 'Kunsjaj', weight: 150, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g offset', manufacturer: 'Offset', weight: 150, thickness: 0.1880, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g samoa', manufacturer: 'Samoa', weight: 150, thickness: 0.1950, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '160g offset', manufacturer: 'Offset', weight: 160, thickness: 0.2000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g Sappi Gloss MF', manufacturer: 'Sappi', weight: 170, thickness: 0.1400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g kunmat', manufacturer: 'Kunmat', weight: 170, thickness: 0.1400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g kunsilk', manufacturer: 'Kunsilk', weight: 170, thickness: 0.1400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g kunsjaj', manufacturer: 'Kunsjaj', weight: 170, thickness: 0.1350, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g offset', manufacturer: 'Offset', weight: 170, thickness: 0.1450, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '190g kunmat', manufacturer: 'Kunmat', weight: 190, thickness: 0.1620, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '190g kunsilk', manufacturer: 'Kunsilk', weight: 190, thickness: 0.1620, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '190g kunsjaj', manufacturer: 'Kunsjaj', weight: 190, thickness: 0.1520, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g kunmat', manufacturer: 'Kunmat', weight: 200, thickness: 0.1750, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g kunsilk', manufacturer: 'Kunsilk', weight: 200, thickness: 0.1700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g kunsjaj', manufacturer: 'Kunsjaj', weight: 200, thickness: 0.1650, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g offset', manufacturer: 'Offset', weight: 200, thickness: 0.2100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '220g kunmat', manufacturer: 'Kunmat', weight: 220, thickness: 0.2000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '220g kunsilk', manufacturer: 'Kunsilk', weight: 220, thickness: 0.2000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '220g kunsjaj', manufacturer: 'Kunsjaj', weight: 220, thickness: 0.2000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '230g GC2', manufacturer: 'GC2', weight: 230, thickness: 0.3300, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '230g chromolux', manufacturer: 'Chromolux', weight: 230, thickness: 0.2400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '240g kunmat', manufacturer: 'Kunmat', weight: 240, thickness: 0.2250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g GC1', manufacturer: 'GC1', weight: 250, thickness: 0.3700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g kunsilk', manufacturer: 'Kunsilk', weight: 250, thickness: 0.2200, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g kunsjaj', manufacturer: 'Kunsjaj', weight: 250, thickness: 0.2200, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g offset', manufacturer: 'Offset', weight: 250, thickness: 0.3050, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g kunmat', manufacturer: 'Kunmat', weight: 270, thickness: 0.2400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g kunsilk', manufacturer: 'Kunsilk', weight: 270, thickness: 0.2400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g kunsjaj', manufacturer: 'Kunsjaj', weight: 270, thickness: 0.2400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '280g GC1', manufacturer: 'GC1', weight: 280, thickness: 0.4100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '280g Invercote G', manufacturer: 'Invercote', weight: 280, thickness: 0.3500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g kunmat', manufacturer: 'Kunmat', weight: 300, thickness: 0.2800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g kunsilk', manufacturer: 'Kunsilk', weight: 300, thickness: 0.2650, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g kunsjaj', manufacturer: 'Kunsjaj', weight: 300, thickness: 0.3000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g offset', manufacturer: 'Offset', weight: 300, thickness: 0.3800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g triplex', manufacturer: 'Triplex', weight: 300, thickness: 0.3500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '350g GC1', manufacturer: 'GC1', weight: 350, thickness: 0.4500, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '350g kunmat', manufacturer: 'Kunmat', weight: 350, thickness: 0.3400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '350g kunsilk', manufacturer: 'Kunsilk', weight: 350, thickness: 0.3100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '350g kunsjaj', manufacturer: 'Kunsjaj', weight: 350, thickness: 0.3000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '350g offset', manufacturer: 'Offset', weight: 350, thickness: 0.4380, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '350g triplex', manufacturer: 'Triplex', weight: 350, thickness: 0.3700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '400g GC1', manufacturer: 'GC1', weight: 400, thickness: 0.5800, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '400g kunmat', manufacturer: 'Kunmat', weight: 400, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '400g kunsilk', manufacturer: 'Kunsilk', weight: 400, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '400g kunsjaj', manufacturer: 'Kunsjaj', weight: 400, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '450g triplex', manufacturer: 'Triplex', weight: 450, thickness: 0.5000, deviceIds: [...DIGITAL_ONLY] },
  { id: id(), name: '235g Papir za case PE sloj', manufacturer: 'Case', weight: 235, thickness: 0.4200, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '240g SymbolCard', manufacturer: 'SymbolCard', weight: 240, thickness: 0.2800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g Gmund Urban CEMENT', manufacturer: 'Gmund', weight: 250, thickness: 0.2800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g Remake OYSTER', manufacturer: 'Remake', weight: 250, thickness: 0.3400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g kunmat', manufacturer: 'Kunmat', weight: 250, thickness: 0.2200, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g Koehler Eho Clay', manufacturer: 'Koehler', weight: 270, thickness: 0.3650, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g SymbolCard', manufacturer: 'SymbolCard', weight: 270, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '295g GC1', manufacturer: 'GC1', weight: 295, thickness: 0.4350, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g SymbolCard', manufacturer: 'SymbolCard', weight: 300, thickness: 0.3800, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '325g GC1', manufacturer: 'GC1', weight: 325, thickness: 0.4500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '335g GC1', manufacturer: 'GC1', weight: 335, thickness: 0.4500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g PODLOSKA', manufacturer: 'Podloska', weight: 170, thickness: 0.1400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g Magno Gloss', manufacturer: 'Magno', weight: 170, thickness: 0.1390, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '80g muflon sjaj', manufacturer: 'Muflon', weight: 80, thickness: 0.1500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '80g voluminozni', manufacturer: 'Offset', weight: 80, thickness: 0.1200, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g IQ Color Ivory', manufacturer: 'IQ Color', weight: 120, thickness: 0.1500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g Garda Pat 13 Bianka', manufacturer: 'Garda', weight: 150, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g Max Paper Sappi silk', manufacturer: 'Sappi', weight: 150, thickness: 0.1300, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '190g offset', manufacturer: 'Offset', weight: 190, thickness: 0.1700, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '215g GC1', manufacturer: 'GC1', weight: 215, thickness: 0.3100, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '230g GC1', manufacturer: 'GC1', weight: 230, thickness: 0.3400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '230g Silver Mirror', manufacturer: 'Silver Mirror', weight: 230, thickness: 0.3500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '270g GC1', manufacturer: 'GC1', weight: 270, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
  // 2026-12-06: added from the HP Indigo job export (Dec 2025 – Dec 2026)
  { id: id(), name: '90g kunsilk', manufacturer: 'Kunsilk', weight: 90, thickness: 0.0750, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g GC1', manufacturer: 'GC1', weight: 300, thickness: 0.4500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g Munken Kristall', manufacturer: 'Munken', weight: 120, thickness: 0.1300, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g Artelibris Bianco', manufacturer: 'Artelibris', weight: 120, thickness: 0.1400, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g Classy Covers Bianco', manufacturer: 'Classy Covers', weight: 120, thickness: 0.1550, deviceIds: [...ALL_DEVICE_IDS] },
];

export const defaultDevices: PrintDevice[] = [
  {
    id: 'd1',
    name: 'Ricoh Pro C9500',
    shortSideMargin: 5,
    longSideMargin: 5,
    kind: 'digital',
    colorMode: 'color',
    minSheetWidth: 100,
    minSheetHeight: 148,
    maxSheetWidth: 330,
    maxSheetHeight: 700,
    maxPaperThickness: 0.45,
    maxPaperWeight: 470,
  },
  {
    id: 'd1b',
    name: 'Ricoh Pro 8200S',
    shortSideMargin: 5,
    longSideMargin: 5,
    kind: 'digital',
    colorMode: 'mono',
    minSheetWidth: 100,
    minSheetHeight: 148,
    maxSheetWidth: 330,
    maxSheetHeight: 487,
    maxPaperThickness: 0.4,
    maxPaperWeight: 300,
  },
  {
    id: 'd1c',
    name: 'Ricoh Pro 8300S',
    shortSideMargin: 5,
    longSideMargin: 5,
    kind: 'digital',
    colorMode: 'mono',
    minSheetWidth: 100,
    minSheetHeight: 148,
    maxSheetWidth: 330,
    maxSheetHeight: 487,
    maxPaperThickness: 0.4,
    maxPaperWeight: 350,
  },
  {
    id: 'd2',
    name: 'HP Indigo 150K',
    kind: 'digital',
    colorMode: 'color',
    // fallback margins = duplex (more restrictive)
    shortSideMargin: 11,
    longSideMargin: 3,
    modes: {
      duplex:  { shortSideMargin: 11, longSideMargin: 3 },
      simplex: { shortSideMargin: 7,  longSideMargin: 3 },
    },
    defaultMode: 'duplex',
    minSheetWidth: 200,
    minSheetHeight: 200,
    maxSheetWidth: 750,
    maxSheetHeight: 530,
    maxPaperThickness: 0.45,
    maxPaperWeight: 450,
  },
  {
    id: 'd4',
    name: 'Canon varioPRINT 140',
    shortSideMargin: 18,
    longSideMargin: 6,
    maxPrintableWidth: 314,
    minShortSideMargin: 6,
    kind: 'digital',
    colorMode: 'mono',
    minSheetWidth: 140,
    minSheetHeight: 182,
    maxSheetWidth: 320,
    maxSheetHeight: 488,
    maxPaperThickness: 0.32,
    maxPaperWeight: 300,
  },
  {
    id: 'd5',
    name: 'KBA Rapida 105 (B1 offset)',
    // gripper (long-side feed edge) + color bar (opposite long side) treated as printable-area margins
    shortSideMargin: 8,
    longSideMargin: 10,
    kind: 'offset',
    gripperMargin: 10,
    colorBarMargin: 8,
    productionGutter: 8,
    maxSheetWidth: 720,
    maxSheetHeight: 1020,
    minSheetWidth: 350,
    minSheetHeight: 500,
    maxPaperThickness: 0.7,
    makeReadyWaste: 200,
    minEconomicalRun: 500,
    maxSignatureThickness: 3,
  },
];

/**
 * Sheet sizes per machine, from real work orders (dk, 2026-12-14): "Tabaci-po-masinama-2026-12-14.xlsx",
 * 609 work orders in Pro.4, the "Dužina/Širina za štampu" of each print operation.
 * Kept: sizes printed at least twice (the comment is the number of order items). Left out: one-off sizes,
 * obvious typos (488x30, 530x75) and the B&W 498x348 / 500x350 / 488x348, wider than the Ricoh's 330 mm.
 * Offset orders do not name the press; all of them are counted for the KBA. Canon is not in the export and
 * keeps its earlier list. Saved lists are moved over once by migratePaperSizes().
 */
export const defaultPaperSizes: PaperSize[] = [
  // Ricoh Pro C9500 (colour; "Digitala 488x330 i A3" and "Digitala Baner")
  { id: 'rnl-c9500-1', deviceId: 'd1', name: '438 x 318', width: 438, height: 318 },  // 104 stavki (+2 kao 440x320)
  { id: 'rnl-c9500-2', deviceId: 'd1', name: '488 x 330', width: 488, height: 330 },  // 82
  { id: 'rnl-c9500-3', deviceId: 'd1', name: '700 x 330', width: 700, height: 330 },  // 11, baner
  { id: 'rnl-c9500-4', deviceId: 'd1', name: '420 x 297', width: 420, height: 297 },  // 6
  { id: 'rnl-c9500-5', deviceId: 'd1', name: '640 x 290', width: 640, height: 290 },  // 6, baner
  { id: 'rnl-c9500-6', deviceId: 'd1', name: '345 x 245', width: 345, height: 245 },  // 4
  { id: 'rnl-c9500-7', deviceId: 'd1', name: '940 x 330', width: 940, height: 330 },  // 2, baner
  { id: 'rnl-c9500-8', deviceId: 'd1', name: '488 x 230', width: 488, height: 230 },  // 2
  // Ricoh Pro 8200S (B&W)
  { id: 'rnl-r8200-1', deviceId: 'd1b', name: '348 x 248', width: 348, height: 248 },  // 45 (+4 kao 350x250)
  { id: 'rnl-r8200-2', deviceId: 'd1b', name: '428 x 303', width: 428, height: 303 },  // 32 (+2 kao 430x305)
  { id: 'rnl-r8200-3', deviceId: 'd1b', name: '438 x 318', width: 438, height: 318 },  // 20
  { id: 'rnl-r8200-4', deviceId: 'd1b', name: '428 x 297', width: 428, height: 297 },  // 9
  { id: 'rnl-r8200-5', deviceId: 'd1b', name: '488 x 330', width: 488, height: 330 },  // 6
  // Ricoh Pro 8300S (B&W) - the export does not tell the two apart
  { id: 'rnl-r8300-1', deviceId: 'd1c', name: '348 x 248', width: 348, height: 248 },  // 45 (+4 kao 350x250)
  { id: 'rnl-r8300-2', deviceId: 'd1c', name: '428 x 303', width: 428, height: 303 },  // 32 (+2 kao 430x305)
  { id: 'rnl-r8300-3', deviceId: 'd1c', name: '438 x 318', width: 438, height: 318 },  // 20
  { id: 'rnl-r8300-4', deviceId: 'd1c', name: '428 x 297', width: 428, height: 297 },  // 9
  { id: 'rnl-r8300-5', deviceId: 'd1c', name: '488 x 330', width: 488, height: 330 },  // 6
  // HP Indigo 150K
  { id: 'rnl-hp-1', deviceId: 'd2', name: '700 x 500', width: 700, height: 500 },  // 112
  { id: 'rnl-hp-2', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 },  // 110
  { id: 'rnl-hp-3', deviceId: 'd2', name: '640 x 460', width: 640, height: 460 },  // 55
  { id: 'rnl-hp-4', deviceId: 'd2', name: '705 x 520', width: 705, height: 520 },  // 26
  { id: 'rnl-hp-5', deviceId: 'd2', name: '640 x 440', width: 640, height: 440 },  // 22
  { id: 'rnl-hp-6', deviceId: 'd2', name: '640 x 480', width: 640, height: 480 },  // 14
  { id: 'rnl-hp-7', deviceId: 'd2', name: '710 x 505', width: 710, height: 505 },  // 9
  { id: 'rnl-hp-8', deviceId: 'd2', name: '610 x 430', width: 610, height: 430 },  // 3
  { id: 'rnl-hp-9', deviceId: 'd2', name: '670 x 530', width: 670, height: 530 },  // 3
  { id: 'rnl-hp-10', deviceId: 'd2', name: '720 x 510', width: 720, height: 510 },  // 2
  // Canon varioPRINT 140 (not in the export, unchanged)
  { id: 'ps19', deviceId: 'd4', name: 'A4', width: 210, height: 297 },
  { id: 'ps20', deviceId: 'd4', name: 'A3', width: 297, height: 420 },
  { id: 'ps21', deviceId: 'd4', name: 'SRA3', width: 320, height: 480 },
  { id: 'ps22', deviceId: 'd4', name: '318x428', width: 318, height: 428 },
  { id: 'ps23', deviceId: 'd4', name: '248x348', width: 248, height: 348 },
  // KBA Rapida 105 (B1 offset)
  { id: 'rnl-kba-1', deviceId: 'd5', name: '1000 x 700', width: 1000, height: 700 },  // 52
  { id: 'rnl-kba-2', deviceId: 'd5', name: '880 x 640', width: 880, height: 640 },  // 34
  { id: 'rnl-kba-3', deviceId: 'd5', name: '610 x 430', width: 610, height: 430 },  // 15
  { id: 'rnl-kba-4', deviceId: 'd5', name: '700 x 500', width: 700, height: 500 },  // 13
  { id: 'rnl-kba-5', deviceId: 'd5', name: '860 x 610', width: 860, height: 610 },  // 7
  { id: 'rnl-kba-6', deviceId: 'd5', name: '640 x 440', width: 640, height: 440 },  // 6
];

/** Ids of the built-in sheet list before 2026-12-14, replaced by the work-order list above. */
export const LEGACY_PAPER_SIZE_IDS = new Set<string>(['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'ps6', 'ps-r8200-1', 'ps-r8200-2', 'ps-r8200-3', 'ps-r8200-4', 'ps-r8200-5', 'ps-r8300-1', 'ps-r8300-2', 'ps-r8300-3', 'ps-r8300-4', 'ps-r8300-5', 'ps-hpd-1', 'ps-hpd-2', 'ps-hpd-3', 'ps-hpd-4', 'ps-hpd-5', 'ps-hpd-6', 'ps-hpd-7', 'ps-hpd-8', 'ps-hpd-9', 'ps-hpd-10', 'ps-hpd-11', 'ps-hpd-12', 'ps-hpd-13', 'ps-hpd-14', 'ps-hpd-15', 'ps-hpd-16', 'ps-hpd-17', 'ps-hpd-18', 'ps-hpd-19', 'ps-hpd-20', 'ps-hpd-21', 'ps-hpd-22', 'ps-hpd-23', 'ps-hpd-24', 'ps-hpd-25', 'ps-hpd-26', 'ps-hpd-27', 'ps-hpd-28', 'ps-hpd-29', 'ps-hpd-30', 'ps-hpd-31', 'ps-hpd-32', 'ps-hpd-33', 'ps-hpd-34', 'ps-hpd-35', 'ps-hpd-36', 'ps-hpd-37', 'ps-hpd-38', 'ps-hpd-39', 'ps-kba-1', 'ps-kba-2', 'ps-kba-3', 'ps-kba-4', 'ps-kba-5', 'ps-kba-6']);

/**
 * One-time move of a saved list to the work-order sizes: the old built-in sizes go, the new ones come in,
 * and every size the operator added himself (any other id) stays.
 */
export function migratePaperSizes(saved: PaperSize[]): PaperSize[] {
  const fresh = new Set(defaultPaperSizes.map(p => p.id));
  const own = saved.filter(p => !LEGACY_PAPER_SIZE_IDS.has(p.id) && !fresh.has(p.id));
  return [...defaultPaperSizes, ...own];
}
