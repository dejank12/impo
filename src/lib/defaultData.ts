import { PaperType, PrintDevice, PaperSize } from './types';

let _id = 0;
const id = () => String(++_id);

export const defaultPapers: PaperType[] = [
  { id: id(), name: 'Uncoated offset', weight: 80, thickness: 0.10 },
  { id: id(), name: 'Uncoated offset', weight: 90, thickness: 0.11 },
  { id: id(), name: 'Uncoated offset', weight: 100, thickness: 0.12 },
  { id: id(), name: 'Uncoated offset', weight: 120, thickness: 0.14 },
  { id: id(), name: 'Coated matte', weight: 90, thickness: 0.07 },
  { id: id(), name: 'Coated matte', weight: 115, thickness: 0.09 },
  { id: id(), name: 'Coated matte', weight: 130, thickness: 0.10 },
  { id: id(), name: 'Coated matte', weight: 150, thickness: 0.12 },
  { id: id(), name: 'Coated gloss', weight: 90, thickness: 0.06 },
  { id: id(), name: 'Coated gloss', weight: 115, thickness: 0.08 },
  { id: id(), name: 'Coated gloss', weight: 130, thickness: 0.09 },
  { id: id(), name: 'Coated gloss', weight: 150, thickness: 0.11 },
  { id: id(), name: 'Coated gloss', weight: 170, thickness: 0.13 },
  { id: id(), name: 'Coated gloss', weight: 200, thickness: 0.16 },
  { id: id(), name: 'Coated gloss', weight: 250, thickness: 0.20 },
  { id: id(), name: 'Coated gloss', weight: 300, thickness: 0.25 },
];

export const defaultDevices: PrintDevice[] = [
  { id: 'd1', name: 'RICOH Pro C9500', shortSideMargin: 4, longSideMargin: 4 },
  { id: 'd2', name: 'RICOH Pro C7500', shortSideMargin: 4, longSideMargin: 4 },
  { id: 'd3', name: 'Canon imagePRESS V1350', shortSideMargin: 4, longSideMargin: 4 },
  { id: 'd4', name: 'Canon imagePRESS C8000VP', shortSideMargin: 4, longSideMargin: 4 },
  { id: 'd5', name: 'Konica Minolta C14000', shortSideMargin: 3, longSideMargin: 3 },
  { id: 'd6', name: 'Xerox Iridesse', shortSideMargin: 5, longSideMargin: 5 },
  { id: 'd7', name: 'HP Indigo 15K', shortSideMargin: 4, longSideMargin: 4 },
  { id: 'd8', name: 'Heidelberg Speedmaster (offset)', shortSideMargin: 10, longSideMargin: 10 },
];

export const defaultPaperSizes: PaperSize[] = [
  // RICOH Pro C9500
  { id: 'ps1', deviceId: 'd1', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps2', deviceId: 'd1', name: 'SRA3+', width: 330, height: 487 },
  { id: 'ps3', deviceId: 'd1', name: '700×330', width: 700, height: 330 },
  // RICOH Pro C7500
  { id: 'ps4', deviceId: 'd2', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps5', deviceId: 'd2', name: 'A3+', width: 330, height: 488 },
  // Canon imagePRESS V1350
  { id: 'ps6', deviceId: 'd3', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps7', deviceId: 'd3', name: 'SRA3+', width: 330, height: 487 },
  { id: 'ps8', deviceId: 'd3', name: '660×330', width: 660, height: 330 },
  // Canon C8000VP
  { id: 'ps9', deviceId: 'd4', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps10', deviceId: 'd4', name: '500×350', width: 500, height: 350 },
  // Konica Minolta
  { id: 'ps11', deviceId: 'd5', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps12', deviceId: 'd5', name: '330×660', width: 330, height: 660 },
  // Xerox Iridesse
  { id: 'ps13', deviceId: 'd6', name: 'SRA3', width: 320, height: 450 },
  { id: 'ps14', deviceId: 'd6', name: 'SRA3+', width: 330, height: 487 },
  // HP Indigo
  { id: 'ps15', deviceId: 'd7', name: 'B3+', width: 330, height: 482 },
  { id: 'ps16', deviceId: 'd7', name: 'SRA3', width: 320, height: 450 },
  // Heidelberg
  { id: 'ps17', deviceId: 'd8', name: '700×500', width: 700, height: 500 },
  { id: 'ps18', deviceId: 'd8', name: '720×510', width: 720, height: 510 },
  { id: 'ps19', deviceId: 'd8', name: '1020×720', width: 1020, height: 720 },
];
