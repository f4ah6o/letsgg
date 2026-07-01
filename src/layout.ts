import type { ArcConfig, KeySpec } from "./types";

export const UNIT = 19.05;
const U = UNIT;

const alphaKey = (id: string, label: string, row: KeySpec["row"], col: number, x: number, y: number): KeySpec => ({
  id,
  label,
  row,
  col,
  x: x * U,
  y: y * U,
  w: 1,
  h: 1,
  visualW: 0.94,
  visualH: 0.94,
  hardW: 0.72,
  hardH: 0.72,
  zone: "centerGrin",
  rotation: 0,
  state: "grin",
});

const outerKey = (
  id: string,
  label: string,
  row: KeySpec["row"],
  col: number,
  x: number,
  y: number,
  w: number,
  zone: KeySpec["zone"],
): KeySpec => ({
  id,
  label,
  row,
  col,
  x: x * U,
  y: y * U,
  w,
  h: 1,
  visualW: Math.max(0.88, w - 0.08),
  visualH: 0.94,
  hardW: Math.min(w, 0.72),
  hardH: 0.72,
  zone,
  rotation: 0,
  state: "semiFixed",
});

const thumbKey = (
  id: string,
  label: string,
  col: number,
  x: number,
  y: number,
  w: number,
  rotation = 0,
): KeySpec => ({
  id,
  label,
  row: "thumb",
  col,
  x: x * U,
  y: y * U,
  w,
  h: 1,
  visualW: Math.max(0.88, w - 0.08),
  visualH: 0.94,
  hardW: Math.min(w, 0.72),
  hardH: 0.72,
  zone: "thumb",
  rotation,
  state: "fixed",
});

export const initialKeys: KeySpec[] = [
  outerKey("Q", "Q", "top", 0, -0.25, -0.31, 1.25, "leftOuter"),
  alphaKey("W", "W", "top", 1, 1, 0),
  alphaKey("E", "E", "top", 2, 2, 0),
  alphaKey("R", "R", "top", 3, 3, 0),
  alphaKey("T", "T", "top", 4, 4, 0),
  alphaKey("Y", "Y", "top", 5, 5, 0),
  alphaKey("U", "U", "top", 6, 6, 0),
  alphaKey("I", "I", "top", 7, 7, 0),
  alphaKey("O", "O", "top", 8, 8, 0),
  alphaKey("P", "P", "top", 9, 9, 0),
  outerKey("star", "※", "top", 10, 9.96, -0.31, 1, "rightOuter"),

  outerKey("A", "A", "home", 0, -0.25, 0.76, 1.5, "leftOuter"),
  alphaKey("S", "S", "home", 1, 1.25, 1),
  alphaKey("D", "D", "home", 2, 2.25, 1),
  alphaKey("F", "F", "home", 3, 3.25, 1),
  alphaKey("G", "G", "home", 4, 4.25, 1),
  alphaKey("H", "H", "home", 5, 5.25, 1),
  alphaKey("J", "J", "home", 6, 6.25, 1),
  alphaKey("K", "K", "home", 7, 7.25, 1),
  alphaKey("L", "L", "home", 8, 8.25, 1),
  outerKey("bksp", "⌫", "home", 9, 9.21, 0.76, 1, "rightOuter"),

  outerKey("Z", "Z", "bottom", 0, -0.25, 1.83, 1.75, "leftOuter"),
  alphaKey("X", "X", "bottom", 1, 1.5, 2),
  alphaKey("C", "C", "bottom", 2, 2.5, 2),
  alphaKey("V", "V", "bottom", 3, 3.5, 2),
  alphaKey("B", "B", "bottom", 4, 4.5, 2),
  alphaKey("N", "N", "bottom", 5, 5.5, 2),
  alphaKey("M", "M", "bottom", 6, 6.5, 2),
  outerKey("comma", "❮", "bottom", 7, 7.51, 1.83, 1, "rightOuter"),
  outerKey("period", "❯", "bottom", 8, 8.51, 1.83, 1, "rightOuter"),
  outerKey("shift", "⇧", "bottom", 9, 9.51, 1.83, 1, "rightOuter"),

  thumbKey("modL1", "", 0, 0.25, 3, 1.5, 0),
  thumbKey("modL2", "", 1, 1.75, 3, 1.25, 0),
  thumbKey("spaceL", "", 2, 3.0, 3, 2.25, 0),
  thumbKey("spaceR", "", 3, 5.25, 3, 2.25, 0),
  thumbKey("modR1", "", 4, 7.5, 3, 1.5, 0),
  thumbKey("modR2", "", 5, 9.0, 3, 1.25, 0),
];

export const defaultArcs: ArcConfig = {
  top: { radius: 285, centerX: 105, centerY: -276, angleStep: 3.83, angleOffset: 0, radius2: 285, centerY2: 284, blend: 0.15 },
  home: { radius: 220, centerX: 100, centerY: -191, angleStep: 4.96, angleOffset: 0, radius2: 220, centerY2: 239, blend: 0.15 },
  bottom: { radius: 112, centerX: 86, centerY: -64, angleStep: 9.75, angleOffset: 0, radius2: 112, centerY2: 150, blend: 0.15 },
};
