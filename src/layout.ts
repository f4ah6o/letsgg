import type { GrinParams, KeySpec, PresetId } from "./types";

export const UNIT = 19.05;
const U = UNIT;

const alphaKey = (
  id: string,
  label: string,
  row: KeySpec["row"],
  col: number,
  x: number,
  y: number,
): KeySpec => ({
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

const grin65Keys: KeySpec[] = [
  outerKey("esc", "ESC", "num", 0, 0, 0, 1, "leftOuter"),
  alphaKey("n1", "1", "num", 1, 1, 0),
  alphaKey("n2", "2", "num", 2, 2, 0),
  alphaKey("n3", "3", "num", 3, 3, 0),
  alphaKey("n4", "4", "num", 4, 4, 0),
  alphaKey("n5", "5", "num", 5, 5, 0),
  alphaKey("n6", "6", "num", 6, 6, 0),
  alphaKey("n7", "7", "num", 7, 7, 0),
  alphaKey("n8", "8", "num", 8, 8, 0),
  alphaKey("n9", "9", "num", 9, 9, 0),
  alphaKey("n0", "0", "num", 10, 10, 0),
  alphaKey("minus", "-", "num", 11, 11, 0),
  alphaKey("caret", "^", "num", 12, 12, 0),
  outerKey("bksp", "BKSP", "num", 13, 13, 0, 1, "rightOuter"),

  outerKey("tab", "TAB", "top", 0, 0, 1, 1.25, "leftOuter"),
  alphaKey("Q", "Q", "top", 1, 1.25, 1),
  alphaKey("W", "W", "top", 2, 2.25, 1),
  alphaKey("E", "E", "top", 3, 3.25, 1),
  alphaKey("R", "R", "top", 4, 4.25, 1),
  alphaKey("T", "T", "top", 5, 5.25, 1),
  alphaKey("Y", "Y", "top", 6, 6.25, 1),
  alphaKey("U", "U", "top", 7, 7.25, 1),
  alphaKey("I", "I", "top", 8, 8.25, 1),
  alphaKey("O", "O", "top", 9, 9.25, 1),
  alphaKey("P", "P", "top", 10, 10.25, 1),
  alphaKey("at", "@", "top", 11, 11.25, 1),
  outerKey("enter", "ENTER", "top", 12, 12.25, 1, 1.75, "rightOuter"),

  outerKey("caps", "CAPS", "home", 0, 0, 2, 1.5, "leftOuter"),
  alphaKey("A", "A", "home", 1, 1.5, 2),
  alphaKey("S", "S", "home", 2, 2.5, 2),
  alphaKey("D", "D", "home", 3, 3.5, 2),
  alphaKey("F", "F", "home", 4, 4.5, 2),
  alphaKey("G", "G", "home", 5, 5.5, 2),
  alphaKey("H", "H", "home", 6, 6.5, 2),
  alphaKey("J", "J", "home", 7, 7.5, 2),
  alphaKey("K", "K", "home", 8, 8.5, 2),
  alphaKey("L", "L", "home", 9, 9.5, 2),
  alphaKey("semicolon", ";", "home", 10, 10.5, 2),
  alphaKey("colon", ":", "home", 11, 11.5, 2),
  outerKey("bracket", "]", "home", 12, 12.5, 2, 1, "rightOuter"),

  outerKey("shiftL", "SHIFT", "bottom", 0, 0, 3, 1.75, "leftOuter"),
  alphaKey("Z", "Z", "bottom", 1, 1.75, 3),
  alphaKey("X", "X", "bottom", 2, 2.75, 3),
  alphaKey("C", "C", "bottom", 3, 3.75, 3),
  alphaKey("V", "V", "bottom", 4, 4.75, 3),
  alphaKey("B", "B", "bottom", 5, 5.75, 3),
  alphaKey("N", "N", "bottom", 6, 6.75, 3),
  alphaKey("M", "M", "bottom", 7, 7.75, 3),
  alphaKey("comma", ",", "bottom", 8, 8.75, 3),
  alphaKey("period", ".", "bottom", 9, 9.75, 3),
  alphaKey("slash", "/", "bottom", 10, 10.75, 3),
  outerKey("shiftR", "SHIFT", "bottom", 11, 11.75, 3, 1.75, "rightOuter"),

  thumbKey("ctrlL", "", 0, 0, 4, 1),
  thumbKey("exec", "", 1, 1, 4, 1),
  thumbKey("alt", "", 2, 2, 4, 1),
  thumbKey("muhenkan", "", 3, 3, 4, 1.25),
  thumbKey("space", "", 4, 4.25, 4, 3.25),
  thumbKey("henkan", "", 5, 7.5, 4, 1.25),
  thumbKey("kana", "", 6, 8.75, 4, 1),
  thumbKey("ctrlR", "", 7, 9.75, 4, 1),
];

const defaultGrinParams = (): GrinParams => ({
  dip: 14,
  centerXOffset: { num: 0, top: 0, home: 0, bottom: 0, thumb: 0 },
});

export const presets: Record<PresetId, { label: string; keys: KeySpec[]; grin: GrinParams }> = {
  vault35: {
    label: "Vault35",
    keys: vault35Keys,
    grin: defaultGrinParams(),
  },
  grin65: {
    label: "Grin 65%",
    keys: grin65Keys,
    // The thumb row's own grin block sits ~26mm left of the top row's
    // shared arc axis (fewer/narrower thumb keys than the alpha rows), so
    // without this offset the row's far side gets an absurdly short span
    // and a violently over-curved arc. Re-centering the axis on the thumb
    // block's own middle restores a sane, symmetric curve.
    grin: {
      ...defaultGrinParams(),
      centerXOffset: { num: 0, top: 0, home: 0, bottom: 0, thumb: -26 },
    },
  },
};
