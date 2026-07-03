import { UNIT } from "./layout";
import type { ArcConfig, ArcParams, ArcRowId, CollisionKind, GrinParams, KeyOverrides, KeySpec, KeyState, RowId, TransformedKey } from "./types";

const arcRows: ArcRowId[] = ["top", "home", "bottom", "thumb"];
const arcRowSet = new Set<RowId>(arcRows);
const stateOrder: KeyState[] = ["fixed", "semiFixed", "grin", "ignored"];

function isArcGrinKey(key: KeySpec, effectiveState: KeyState): boolean {
  if (effectiveState !== "grin") return false;
  if (key.zone === "centerGrin" && arcRowSet.has(key.row)) return true;
  if (key.zone === "thumb" && key.row === "thumb") return true;
  return false;
}

type RowGrinInfo = {
  keys: KeySpec[];
  rowCenterX: number;
  rowStandardY: number;
  maxHalf: number;
};

function getRowGrinInfo(keys: KeySpec[], overrides: KeyOverrides): Map<RowId, RowGrinInfo> {
  const grinByRow = new Map<RowId, KeySpec[]>();
  for (const key of keys) {
    const effectiveState = overrides[key.id]?.state ?? key.state;
    if (isArcGrinKey(key, effectiveState)) {
      const rowKeys = grinByRow.get(key.row) ?? [];
      rowKeys.push(key);
      grinByRow.set(key.row, rowKeys);
    }
  }

  const info = new Map<RowId, RowGrinInfo>();
  for (const [row, rowKeys] of grinByRow) {
    const centers = rowKeys.map((key) => key.x + (key.w * UNIT) / 2);
    const rowCenterX = (Math.min(...centers) + Math.max(...centers)) / 2;
    const rowStandardY = rowKeys[0].y + (rowKeys[0].h * UNIT) / 2;
    const maxHalf = Math.max(...centers.map((c) => Math.abs(c - rowCenterX))) / UNIT;
    info.set(row, { keys: rowKeys, rowCenterX, rowStandardY, maxHalf });
  }
  return info;
}

/**
 * Solves radius R such that a circular arc, sampled at UNIT-mm arc-length
 * spacing, dips by `dip` mm at its center relative to its flat edges.
 * f(R) = R * (1 - cos(edgeIndex * UNIT / R)) - dip is monotonically
 * decreasing over R in [edgeIndex*UNIT/pi, +inf), so bisection is safe.
 */
function solveRadiusForDip(dip: number, edgeIndex: number): number {
  if (dip <= 0.01 || edgeIndex <= 0) return 100000;
  const arcLen = edgeIndex * UNIT;
  const f = (radius: number) => radius * (1 - Math.cos(arcLen / radius)) - dip;
  let lo = arcLen / Math.PI;
  let hi = 1e7;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export type RowScales = Record<ArcRowId, number>;
export type RowOffsets = Record<ArcRowId, number>;

const unitScales: RowScales = { top: 1, home: 1, bottom: 1, thumb: 1 };
const zeroOffsets: RowOffsets = { top: 0, home: 0, bottom: 0, thumb: 0 };

/**
 * Solves each row's circle for the one shared `dip`, so every row's outermost
 * grin key lands back on its own grid row — level with the flat outer keys,
 * the way the original Grin nests Q/W, TAB/S and SHIFT/X. Rows sag by the
 * same dip at center, which keeps them visually parallel even though the
 * radii differ per row span.
 *
 * `pitchScale` widens a row's arc pitch beyond UNIT (spreading keys apart
 * along the curve) and `yOffset` pushes a whole row downward — both are the
 * solver's knobs for buying clearance when a deep dip would make keys collide.
 */
export function deriveArcs(
  keys: KeySpec[],
  grin: GrinParams,
  overrides: KeyOverrides,
  pitchScale: RowScales = unitScales,
  yOffset: RowOffsets = zeroOffsets,
): ArcConfig {
  const rowInfo = getRowGrinInfo(keys, overrides);
  const arcs = {} as ArcConfig;
  for (const row of arcRows) {
    const info = rowInfo.get(row);
    if (!info) {
      arcs[row] = { radius: 100000, centerX: 0, centerY: -100000, angleStep: 0.01, angleOffset: grin.angleOffset[row] };
      continue;
    }
    const pitch = UNIT * pitchScale[row];
    const radius = solveRadiusForDip(grin.dip, info.maxHalf * pitchScale[row]);
    const angleStep = (pitch / radius) * (180 / Math.PI);
    arcs[row] = {
      radius,
      centerX: info.rowCenterX,
      centerY: info.rowStandardY + yOffset[row] + grin.dip - radius,
      angleStep,
      angleOffset: grin.angleOffset[row],
    };
  }
  return arcs;
}

export function arcPosition(arc: ArcParams, indexFromCenter: number): { x: number; y: number; tangentDeg: number } {
  const angle = arc.angleOffset + indexFromCenter * arc.angleStep;
  const rad = (angle * Math.PI) / 180;
  return {
    x: arc.centerX + Math.sin(rad) * arc.radius,
    y: arc.centerY + Math.cos(rad) * arc.radius,
    tangentDeg: -angle,
  };
}

export function cycleState(state: KeyState): KeyState {
  return stateOrder[(stateOrder.indexOf(state) + 1) % stateOrder.length];
}

export function transformKeys(
  keys: KeySpec[],
  arcs: ArcConfig,
  overrides: KeyOverrides,
  yOffset: RowOffsets = zeroOffsets,
): TransformedKey[] {
  const rowInfo = getRowGrinInfo(keys, overrides);
  const rowCenters = new Map<RowId, number>();
  for (const [row, info] of rowInfo) {
    rowCenters.set(row, info.rowCenterX);
  }

  const result = keys.map((key) => {
    const override = overrides[key.id] ?? {};
    const effectiveState = override.state ?? key.state;
    const nudgeX = override.nudgeX ?? 0;
    const nudgeY = override.nudgeY ?? 0;
    const rotationFollowsTangent = override.rotationFollowsTangent ?? true;
    const width = key.w * UNIT;
    const height = key.h * UNIT;
    const rowOffset = arcRowSet.has(key.row) ? yOffset[key.row as ArcRowId] : 0;
    const originalCenterX = key.x + width / 2;
    const originalCenterY = key.y + height / 2;
    let transformedX = originalCenterX;
    let transformedY = originalCenterY + rowOffset;
    let transformedRotation = key.rotation;

    if (isArcGrinKey(key, effectiveState)) {
      const arc = arcs[key.row as keyof ArcConfig];
      const indexFromArcCenter = (originalCenterX - arc.centerX) / UNIT;
      const pos = arcPosition(arc, indexFromArcCenter);
      transformedX = pos.x;
      transformedY = pos.y;

      const rowCenter = rowCenters.get(key.row) ?? originalCenterX;
      const indexFromRowCenter = (originalCenterX - rowCenter) / UNIT;
      const maxHalf = rowInfo.get(key.row)?.maxHalf ?? 5;
      const edgeFade = Math.min(1, (maxHalf - Math.abs(indexFromRowCenter)) / 1.5 + 0.5);
      transformedRotation = rotationFollowsTangent ? pos.tangentDeg * edgeFade : key.rotation;
    }

    return {
      ...key,
      originalX: originalCenterX,
      originalY: originalCenterY,
      transformedX: transformedX + nudgeX,
      transformedY: transformedY + nudgeY,
      transformedRotation,
      visualWidth: (key.visualW ?? key.w) * UNIT,
      visualHeight: (key.visualH ?? key.h) * UNIT,
      hardWidth: (key.hardW ?? Math.min(key.w, 0.72)) * UNIT,
      hardHeight: (key.hardH ?? Math.min(key.h, 0.72)) * UNIT,
      nudgeX,
      nudgeY,
      rotationFollowsTangent,
      effectiveState,
    };
  });

  for (const row of ["top", "home", "bottom"] as const) {
    const grinKeys = result.filter(k =>
      k.effectiveState === "grin" && k.zone === "centerGrin" && k.row === row
    );
    if (grinKeys.length === 0) continue;

    const leftGrin = grinKeys.reduce((a, b) => a.originalX < b.originalX ? a : b);
    const rightGrin = grinKeys.reduce((a, b) => a.originalX > b.originalX ? a : b);

    // Rotated horizontal half-extent: a tilted rect reaches further sideways
    // than half its width alone once its height projects onto the X axis.
    const leftRad = (leftGrin.transformedRotation * Math.PI) / 180;
    const leftHalfExtentX = (leftGrin.w * UNIT / 2) * Math.cos(leftRad) + (leftGrin.h * UNIT / 2) * Math.abs(Math.sin(leftRad));
    const leftEdgeX = leftGrin.transformedX - leftHalfExtentX;

    const rightRad = (rightGrin.transformedRotation * Math.PI) / 180;
    const rightHalfExtentX = (rightGrin.w * UNIT / 2) * Math.cos(rightRad) + (rightGrin.h * UNIT / 2) * Math.abs(Math.sin(rightRad));
    const rightEdgeX = rightGrin.transformedX + rightHalfExtentX;

    const leftOuters = result
      .filter(k => k.effectiveState === "semiFixed" && k.zone === "leftOuter" && k.row === row)
      .sort((a, b) => b.col - a.col);

    let curX = leftEdgeX;
    for (const k of leftOuters) {
      const w = k.w * UNIT;
      k.transformedX = curX - w / 2 + k.nudgeX;
      k.transformedY = k.originalY + yOffset[row] + k.nudgeY;
      k.transformedRotation = 0;
      curX -= w;
    }

    const rightOuters = result
      .filter(k => k.effectiveState === "semiFixed" && k.zone === "rightOuter" && k.row === row)
      .sort((a, b) => a.col - b.col);

    curX = rightEdgeX;
    for (const k of rightOuters) {
      const w = k.w * UNIT;
      k.transformedX = curX + w / 2 + k.nudgeX;
      k.transformedY = k.originalY + yOffset[row] + k.nudgeY;
      k.transformedRotation = 0;
      curX += w;
    }
  }

  return result;
}

export function rectCorners(key: TransformedKey, kind: CollisionKind = "soft", padding = 0) {
  const width = (kind === "hard" ? key.hardWidth : kind === "footprint" ? key.w * UNIT : key.visualWidth) + padding * 2;
  const height = (kind === "hard" ? key.hardHeight : kind === "footprint" ? key.h * UNIT : key.visualHeight) + padding * 2;
  const hw = width / 2;
  const hh = height / 2;
  const rad = (key.transformedRotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ].map((point) => ({
    x: key.transformedX + point.x * cos - point.y * sin,
    y: key.transformedY + point.x * sin + point.y * cos,
  }));
}

function project(points: ReturnType<typeof rectCorners>, axis: { x: number; y: number }) {
  const values = points.map((point) => point.x * axis.x + point.y * axis.y);
  return { min: Math.min(...values), max: Math.max(...values) };
}

function overlaps(a: ReturnType<typeof rectCorners>, b: ReturnType<typeof rectCorners>) {
  const axes = [a, b].flatMap((points) => {
    const axesForRect = [];
    for (let i = 0; i < points.length; i += 1) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      const edge = { x: p2.x - p1.x, y: p2.y - p1.y };
      const length = Math.hypot(edge.x, edge.y) || 1;
      axesForRect.push({ x: -edge.y / length, y: edge.x / length });
    }
    return axesForRect;
  });

  return axes.every((axis) => {
    const pa = project(a, axis);
    const pb = project(b, axis);
    return pa.max > pb.min && pb.max > pa.min;
  });
}

export function detectCollisions(keys: TransformedKey[], kind: CollisionKind, margin = 0) {
  const collisions = new Set<string>();
  const visibleKeys = keys.filter((key) => key.effectiveState !== "ignored");
  for (let i = 0; i < visibleKeys.length; i += 1) {
    for (let j = i + 1; j < visibleKeys.length; j += 1) {
      if (overlaps(rectCorners(visibleKeys[i], kind, margin), rectCorners(visibleKeys[j], kind, margin))) {
        collisions.add(visibleKeys[i].id);
        collisions.add(visibleKeys[j].id);
      }
    }
  }
  return collisions;
}

export type SolvedLayout = {
  arcs: ArcConfig;
  transformed: TransformedKey[];
  pitchScale: RowScales;
  yOffset: RowOffsets;
};

const rowOrder: Record<string, number> = { top: 0, home: 1, bottom: 2, thumb: 3 };

function footprintCollisionPairs(keys: TransformedKey[]): [TransformedKey, TransformedKey][] {
  const pairs: [TransformedKey, TransformedKey][] = [];
  const visibleKeys = keys.filter((key) => key.effectiveState !== "ignored");
  // Shrink footprints a hair so exactly-touching snapped keys don't flag on float noise.
  const padding = -0.01;
  for (let i = 0; i < visibleKeys.length; i += 1) {
    for (let j = i + 1; j < visibleKeys.length; j += 1) {
      if (overlaps(rectCorners(visibleKeys[i], "footprint", padding), rectCorners(visibleKeys[j], "footprint", padding))) {
        pairs.push([visibleKeys[i], visibleKeys[j]]);
      }
    }
  }
  return pairs;
}

/**
 * Bends as deep as `grin.dip` asks while guaranteeing that no two key
 * footprints (full w×h) overlap. Gaps are allowed to grow instead: same-row
 * collisions widen that row's arc pitch, cross-row collisions push the lower
 * row (and everything below it) further down. Iterates until clean.
 */
export function solveGrinLayout(keys: KeySpec[], grin: GrinParams, overrides: KeyOverrides): SolvedLayout {
  const pitchScale: RowScales = { top: 1, home: 1, bottom: 1, thumb: 1 };
  const yOffset: RowOffsets = { top: 0, home: 0, bottom: 0, thumb: 0 };

  let arcs = deriveArcs(keys, grin, overrides, pitchScale, yOffset);
  let transformed = transformKeys(keys, arcs, overrides, yOffset);

  for (let iter = 0; iter < 80; iter += 1) {
    const pairs = footprintCollisionPairs(transformed);
    if (pairs.length === 0) break;

    const pitchBumped = new Set<ArcRowId>();
    const offsetBumped = new Set<ArcRowId>();
    for (const [a, b] of pairs) {
      if (!arcRowSet.has(a.row) || !arcRowSet.has(b.row)) continue;
      if (a.row === b.row) {
        const row = a.row as ArcRowId;
        if (!pitchBumped.has(row)) {
          pitchScale[row] += 0.02;
          pitchBumped.add(row);
        }
      } else {
        const lower = (rowOrder[a.row] > rowOrder[b.row] ? a.row : b.row) as ArcRowId;
        if (!offsetBumped.has(lower)) {
          for (const row of arcRows) {
            if (rowOrder[row] >= rowOrder[lower]) yOffset[row] += 0.5;
          }
          offsetBumped.add(lower);
        }
      }
    }
    if (pitchBumped.size === 0 && offsetBumped.size === 0) break;

    arcs = deriveArcs(keys, grin, overrides, pitchScale, yOffset);
    transformed = transformKeys(keys, arcs, overrides, yOffset);
  }

  return { arcs, transformed, pitchScale, yOffset };
}
