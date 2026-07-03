import type { GrinParams, KeySpec, PresetId } from "./types";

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
  rotation: 0,
  state: "grin",
});

const vault35Keys: KeySpec[] = [
  outerKey("Q", "Q", "top", 0, 0, 0, 1, "leftOuter"),
  alphaKey("W", "W", "top", 1, 1, 0),
  alphaKey("E", "E", "top", 2, 2, 0),
  alphaKey("R", "R", "top", 3, 3, 0),
  alphaKey("T", "T", "top", 4, 4, 0),
  alphaKey("Y", "Y", "top", 5, 5, 0),
  alphaKey("U", "U", "top", 6, 6, 0),
  alphaKey("I", "I", "top", 7, 7, 0),
  alphaKey("O", "O", "top", 8, 8, 0),
  alphaKey("P", "P", "top", 9, 9, 0),
  outerKey("star", "※", "top", 10, 10, 0, 1, "rightOuter"),

  outerKey("A", "A", "home", 0, 0, 1, 1.25, "leftOuter"),
  alphaKey("S", "S", "home", 1, 1.25, 1),
  alphaKey("D", "D", "home", 2, 2.25, 1),
  alphaKey("F", "F", "home", 3, 3.25, 1),
  alphaKey("G", "G", "home", 4, 4.25, 1),
  alphaKey("H", "H", "home", 5, 5.25, 1),
  alphaKey("J", "J", "home", 6, 6.25, 1),
  alphaKey("K", "K", "home", 7, 7.25, 1),
  alphaKey("L", "L", "home", 8, 8.25, 1),
  outerKey("bksp", "⌫", "home", 9, 9.25, 1, 1.75, "rightOuter"),

  outerKey("Z", "Z", "bottom", 0, 0, 2, 1.75, "leftOuter"),
  alphaKey("X", "X", "bottom", 1, 1.75, 2),
  alphaKey("C", "C", "bottom", 2, 2.75, 2),
  alphaKey("V", "V", "bottom", 3, 3.75, 2),
  alphaKey("B", "B", "bottom", 4, 4.75, 2),
  alphaKey("N", "N", "bottom", 5, 5.75, 2),
  alphaKey("M", "M", "bottom", 6, 6.75, 2),
  alphaKey("comma", "❮", "bottom", 7, 7.75, 2),
  alphaKey("period", "❯", "bottom", 8, 8.75, 2),
  outerKey("shift", "⇧", "bottom", 9, 9.75, 2, 1.25, "rightOuter"),

  thumbKey("modL1", "", 0, 0.25, 3, 1.5),
  thumbKey("modL2", "", 1, 1.75, 3, 1.25),
  thumbKey("spaceL", "", 2, 3.0, 3, 2.25),
  thumbKey("spaceR", "", 3, 5.25, 3, 2.25),
  thumbKey("modR1", "", 4, 7.5, 3, 1.5),
  thumbKey("modR2", "", 5, 9.0, 3, 1.25),
];

const niuniu34Keys: KeySpec[] = [
  outerKey("esc", "ESC", "top", 0, 0, 0, 1, "leftOuter"),
  alphaKey("W", "W", "top", 1, 1, 0),
  alphaKey("E", "E", "top", 2, 2, 0),
  alphaKey("R", "R", "top", 3, 3, 0),
  alphaKey("T", "T", "top", 4, 4, 0),
  alphaKey("Y", "Y", "top", 5, 5, 0),
  alphaKey("U", "U", "top", 6, 6, 0),
  alphaKey("I", "I", "top", 7, 7, 0),
  alphaKey("O", "O", "top", 8, 8, 0),
  alphaKey("P", "P", "top", 9, 9, 0),
  outerKey("bksp", "BKSP", "top", 10, 10, 0, 1, "rightOuter"),

  outerKey("tab", "TAB", "home", 0, 0, 1, 1.25, "leftOuter"),
  alphaKey("S", "S", "home", 1, 1.25, 1),
  alphaKey("D", "D", "home", 2, 2.25, 1),
  alphaKey("F", "F", "home", 3, 3.25, 1),
  alphaKey("G", "G", "home", 4, 4.25, 1),
  alphaKey("H", "H", "home", 5, 5.25, 1),
  alphaKey("J", "J", "home", 6, 6.25, 1),
  alphaKey("K", "K", "home", 7, 7.25, 1),
  alphaKey("L", "L", "home", 8, 8.25, 1),
  outerKey("enter", "ENTER", "home", 9, 9.25, 1, 1.75, "rightOuter"),

  outerKey("shiftL", "SHIFT", "bottom", 0, 0, 2, 1.75, "leftOuter"),
  alphaKey("X", "X", "bottom", 1, 1.75, 2),
  alphaKey("C", "C", "bottom", 2, 2.75, 2),
  alphaKey("V", "V", "bottom", 3, 3.75, 2),
  alphaKey("B", "B", "bottom", 4, 4.75, 2),
  alphaKey("N", "N", "bottom", 5, 5.75, 2),
  alphaKey("M", "M", "bottom", 6, 6.75, 2),
  alphaKey("comma", "<", "bottom", 7, 7.75, 2),
  alphaKey("period", ">", "bottom", 8, 8.75, 2),
  outerKey("shiftR", "SHIFT", "bottom", 9, 9.75, 2, 1.25, "rightOuter"),

  thumbKey("mod1", "", 0, 1.5, 3, 1),
  thumbKey("spaceL", "", 1, 2.5, 3, 2.75),
  thumbKey("spaceR", "", 2, 5.25, 3, 2.75),
  thumbKey("mod2", "", 3, 8.0, 3, 1),
];

const defaultGrinParams = (): GrinParams => ({
  dip: 10,
  angleOffset: { top: 0, home: 0, bottom: 0, thumb: 0 },
});

export const presets: Record<PresetId, { label: string; keys: KeySpec[]; grin: GrinParams }> = {
  vault35: {
    label: "Vault35",
    keys: vault35Keys,
    grin: defaultGrinParams(),
  },
  niuniu34: {
    label: "niuniu #34",
    keys: niuniu34Keys,
    grin: defaultGrinParams(),
  },
};
