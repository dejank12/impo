import { PaperType, PrintDevice, PaperSize } from './types';

let _id = 0;
const id = () => String(++_id);

const ALL_DEVICE_IDS = ['d1', 'd2', 'd3', 'd4'];

export const defaultPapers: PaperType[] = [
  { id: id(), name: '70g offset', manufacturer: 'Offset', weight: 70, thickness: 0.0833, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '80g offset', manufacturer: 'Offset', weight: 80, thickness: 0.1000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '90g offset', manufacturer: 'Offset', weight: 90, thickness: 0.1111, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '100g offset', manufacturer: 'Offset', weight: 100, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '120g offset', manufacturer: 'Offset', weight: 120, thickness: 0.1429, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '140g offset', manufacturer: 'Offset', weight: 140, thickness: 0.1667, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g offset', manufacturer: 'Offset', weight: 170, thickness: 0.2000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g offset', manufacturer: 'Offset', weight: 200, thickness: 0.2500, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g offset', manufacturer: 'Offset', weight: 250, thickness: 0.3333, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g offset', manufacturer: 'Offset', weight: 300, thickness: 0.5000, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '90g kun', manufacturer: 'Kun', weight: 90, thickness: 0.0833, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '115g kun', manufacturer: 'Kun', weight: 115, thickness: 0.1053, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '130g kun', manufacturer: 'Kun', weight: 130, thickness: 0.1111, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '150g kun', manufacturer: 'Kun', weight: 150, thickness: 0.1250, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '170g kun', manufacturer: 'Kun', weight: 170, thickness: 0.1667, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '200g kun', manufacturer: 'Kun', weight: 200, thickness: 0.1818, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '250g kun', manufacturer: 'Kun', weight: 250, thickness: 0.3333, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '300g kun', manufacturer: 'Kun', weight: 300, thickness: 0.3333, deviceIds: [...ALL_DEVICE_IDS] },
  { id: id(), name: '350g kun', manufacturer: 'Kun', weight: 350, thickness: 0.4000, deviceIds: [...ALL_DEVICE_IDS] },
];

export const defaultDevices: PrintDevice[] = [
  { id: 'd1', name: 'RICOH', shortSideMargin: 5, longSideMargin: 5 },
  { id: 'd2', name: 'HP Indigo (duplex)', shortSideMargin: 12, longSideMargin: 3 },
  { id: 'd3', name: 'HP Indigo (simplex)', shortSideMargin: 7, longSideMargin: 3 },
  { id: 'd4', name: 'CANON', shortSideMargin: 18, longSideMargin: 6, maxPrintableWidth: 314, minShortSideMargin: 6 },
];

export const defaultPaperSizes: PaperSize[] = [
  // RICOH
  { id: 'ps1', deviceId: 'd1', name: 'A4', width: 210, height: 297 },
  { id: 'ps2', deviceId: 'd1', name: 'A3', width: 297, height: 420 },
  { id: 'ps3', deviceId: 'd1', name: 'SRA3', width: 330, height: 488 },
  { id: 'ps4', deviceId: 'd1', name: '318x438', width: 318, height: 438 },
  { id: 'ps5', deviceId: 'd1', name: '248x348', width: 248, height: 348 },
  { id: 'ps6', deviceId: 'd1', name: '330x700', width: 330, height: 700 },
  // HP Indigo (duplex)
  { id: 'ps7', deviceId: 'd2', name: '640x460', width: 460, height: 640 },
  { id: 'ps8', deviceId: 'd2', name: '705x520', width: 520, height: 705 },
  { id: 'ps9', deviceId: 'd2', name: '750x530', width: 530, height: 750 },
  { id: 'ps10', deviceId: 'd2', name: '700x500', width: 500, height: 700 },
  { id: 'ps11', deviceId: 'd2', name: '640x480', width: 480, height: 640 },
  { id: 'ps12', deviceId: 'd2', name: '640x440', width: 440, height: 640 },
  // HP Indigo (simplex)
  { id: 'ps13', deviceId: 'd3', name: '640x460', width: 460, height: 640 },
  { id: 'ps14', deviceId: 'd3', name: '705x520', width: 520, height: 705 },
  { id: 'ps15', deviceId: 'd3', name: '750x530', width: 530, height: 750 },
  { id: 'ps16', deviceId: 'd3', name: '700x500', width: 500, height: 700 },
  { id: 'ps17', deviceId: 'd3', name: '640x480', width: 480, height: 640 },
  { id: 'ps18', deviceId: 'd3', name: '640x440', width: 440, height: 640 },
  // CANON
  { id: 'ps19', deviceId: 'd4', name: 'A4', width: 210, height: 297 },
  { id: 'ps20', deviceId: 'd4', name: 'A3', width: 297, height: 420 },
  { id: 'ps21', deviceId: 'd4', name: 'SRA3', width: 330, height: 480 },
  { id: 'ps22', deviceId: 'd4', name: '318x428', width: 318, height: 428 },
  { id: 'ps23', deviceId: 'd4', name: '248x348', width: 248, height: 348 },
  { id: 'ps24', deviceId: 'd4', name: '350x500', width: 350, height: 500 },
];
