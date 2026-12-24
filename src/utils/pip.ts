export interface PipBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const WIDTH = 112;
const HEIGHT = 158;
const MARGIN = 16;
/** Height of the call buttons, which the window must not cover. */
const CONTROLS = 110;

export function pipBounds(
  width: number,
  height: number,
  topInset: number,
  bottomInset: number,
): PipBounds {
  const minY = topInset + MARGIN;
  return {
    minX: MARGIN,
    maxX: Math.max(MARGIN, width - WIDTH - MARGIN),
    minY,
    maxY: Math.max(minY, height - HEIGHT - CONTROLS - Math.max(MARGIN, bottomInset)),
  };
}

export function snapPip(x: number, y: number, b: PipBounds): { x: number; y: number } {
  'worklet';
  return {
    x: x < (b.minX + b.maxX) / 2 ? b.minX : b.maxX,
    y: Math.min(b.maxY, Math.max(b.minY, y)),
  };
}
