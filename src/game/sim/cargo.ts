/** Interior cargo layout shared by rendering and containment tests. */
export const CARGO = { w: 2.4, h: 3, floor: 1.23, back: -3.95, length: 5.25 };
const ACROSS = 2, LAYERS = 5, GAP = 0.05;
export const BAG = { w: CARGO.w / ACROSS - 0.1, h: CARGO.h / LAYERS - 0.1, l: 0.85 };
export function cargoPosition(i: number) {
  return {
    x: ((i % ACROSS) - (ACROSS - 1) / 2) * CARGO.w / ACROSS,
    y: CARGO.floor + GAP + BAG.h / 2 + (Math.floor(i / ACROSS) % LAYERS) * (BAG.h + GAP),
    z: CARGO.back + GAP + BAG.l / 2 + Math.floor(i / (ACROSS * LAYERS)) * (BAG.l + GAP),
  };
}
