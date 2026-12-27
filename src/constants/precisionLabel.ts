// NPPS-1: physical print geometry only. No scanner or backend configuration.
export const precisionLabel = {
  version: 'NPPS-1', widthMm: 75, heightMm: 65,
  square: { x: 15, y: 10, width: 45, height: 45 },
  verticalRuler: { x: 12.5, y: 10, length: 45 },
  horizontalRuler: { x: 15, y: 56.2, length: 45 },
  tickWidthsMm: { minor: 0.2, major: 0.3 },
  tickLengthsMm: { minor: 1.1, five: 1.9, ten: 2.6 },
  marker: { cellMm: 0.75, gridSize: 6, payloadSize: 4, sizeMm: 4.5, quietZoneMm: 1 },
  // Origin: top-left of the label; x right, y down. Detection anchors are outer-border CENTRES.
  anchors: [
    { id: 'TL', x: 5, y: 5 }, { id: 'TR', x: 70, y: 5 },
    { id: 'BR', x: 70, y: 59 }, { id: 'BL', x: 5, y: 59 },
  ],
  sheet: { widthMm: 101.6, heightMm: 152.4, placements: [{ x: 13.3, y: 7.5 }, { x: 13.3, y: 79.9 }] },
  ink: '#000000', paper: '#FFFFFF', cssPixelsPerMm: 96 / 25.4,
  pngDpi: [203, 300, 600] as const, defaultDpi: 600,
} as const;
export type PrecisionDpi = typeof precisionLabel.pngDpi[number];
export type PrecisionLayout = 'label' | 'sheet';
export type PrecisionFile = 'svg' | 'pdf' | 'png' | 'spec';
