import { UNIT } from "./layout";
import type { ArcConfig, ArcParams, ArcRowId, CollisionKind, GrinParams, KeyOverrides, KeySpec, KeyState, RowId, SideArc, TransformedKey } from "./types";

const arcRows: ArcRowId[] = ["num", "top", "home", "bottom", "thumb"];
const arcRowSet = new Set<RowId>(arcRows);
const stateOrder: KeyState[] = ["fixed", "semiFixed", "grin", "ignored"];

/** Arc length (mm) of the tangent-continuous easing arc at each end of a row.
 * The last 1.5 key pitches leave the main arc and ride a secondary arc whose
 * center sits BELOW the key line, easing the tangent back to exactly 0° at
 * the outermost grin key. */
const EDGE_EASE_ARC = 1.5 * UNIT;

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
  minCenterX: number;
  maxCenterX: number;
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
    const minCenterX = Math.min(...centers);
    const maxCenterX = Math.max(...centers);
    const rowCenterX = (minCenterX + maxCenterX) / 2;
    const rowStandardY = rowKeys[0].y + (rowKeys[0].h * UNIT) / 2;
    const maxHalf = Math.max(...centers.map((c) => Math.abs(c - rowCenterX))) / UNIT;
    info.set(row, { keys: rowKeys, rowCenterX, rowStandardY, maxHalf, minCenterX, maxCenterX });
  }
  return info;
}

/**
 * Vertical rise from the curve's deepest center point out to arc length
 * `span`, when the last EDGE_EASE_ARC of that span rides the easing arc.
 * Main arc contributes R(1−cos θt); the easing arc, whose radius is fixed
 * by requiring the tangent to hit 0° exactly at the end, adds r2(1−cos θt).
 */
function compositeRise(radius: number, span: number, easeArc: number): number {
  const sT = span - easeArc;
  if (sT <= 0) return radius * (1 - Math.cos(span / radius));
  const thetaT = sT / radius;
  const r2 = easeArc / thetaT;
  return (radius + r2) * (1 - Math.cos(thetaT));
}

/**
 * Solves the main-arc radius R so the composite curve (main arc + easing
 * arc) rises by exactly `dip` over `span` — i.e. the outermost grin key
 * lands back on its grid row while the row center sags by `dip`.
 * compositeRise is monotonically decreasing in R, so bisection is safe.
 */
function solveRadiusForDip(dip: number, span: number, easeArc: number): number {
  if (dip <= 0.01 || span <= 0) return 100000;
  const sT = Math.max(0, span - easeArc);
  let lo = Math.max(span / Math.PI, (2 * sT) / Math.PI) + 0.01;
  let hi = 1e7;
  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2;
    if (compositeRise(mid, span, easeArc) > dip) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Derives each row's composite curve. All rows share one center X anchored
 * to the top row's grin-block center, so the arc axis is a single vertical
 * line. The main arc (center above, keys concave-up) carries the middle of
 * the row at a fixed arc-length pitch; each side hands off to a
 * tangent-continuous easing arc (center below the keys) over the outermost
 * EDGE_EASE_ARC, bringing the outermost grin key back to horizontal — the
 * "adjusted" ends the original Grin's author describes.
 */
export function deriveArcs(keys: KeySpec[], grin: GrinParams, overrides: KeyOverrides): ArcConfig {
  const rowInfo = getRowGrinInfo(keys, overrides);
  const sharedCenterX = rowInfo.get("top")?.rowCenterX ?? rowInfo.get("home")?.rowCenterX ?? 0;
  const arcs = {} as ArcConfig;
  for (const row of arcRows) {
    const info = rowInfo.get(row);
    if (!info || grin.dip <= 0.01) {
      arcs[row] = {
        radius: 100000,
        centerX: sharedCenterX,
        centerY: (info?.rowStandardY ?? 0) + grin.dip - 100000,
        angleStep: (UNIT / 100000) * (180 / Math.PI),
        angleOffset: grin.angleOffset[row],
        left: null,
        right: null,
      };
      continue;
    }
    const leftSpan = Math.max(0, sharedCenterX - info.minCenterX);
    const rightSpan = Math.max(0, info.maxCenterX - sharedCenterX);
    const farSpan = Math.max(leftSpan, rightSpan);
    const radius = solveRadiusForDip(grin.dip, farSpan, EDGE_EASE_ARC);
    const angleStep = (UNIT / radius) * (180 / Math.PI);

    const makeSide = (span: number): SideArc | null => {
      const sT = span - EDGE_EASE_ARC;
      if (sT <= 0) return null;
      const thetaT = sT / radius;
      return { spanArcLen: span, transitionArcLen: sT, thetaT, r2: EDGE_EASE_ARC / thetaT };
    };

    arcs[row] = {
      radius,
      centerX: sharedCenterX,
      centerY: info.rowStandardY + grin.dip - radius,
      angleStep,
      angleOffset: grin.angleOffset[row],
      left: makeSide(leftSpan),
      right: makeSide(rightSpan),
    };
  }
  return arcs;
}

/**
 * Maps a signed arc length (measured along the composite curve from the
 * row's deepest center point; positive = rightward) to position and tangent.
 * Inside the transition the point rides the main arc; beyond it, the easing
 * arc whose center sits below the key line takes over, unwinding the
 * tangent back to 0° at the row's outermost grin key.
 */
export function compositePosition(arc: ArcParams, sSigned: number): { x: number; y: number; tangentDeg: number } {
  const sign = sSigned >= 0 ? 1 : -1;
  const a = Math.abs(sSigned);
  const side = sign > 0 ? arc.right : arc.left;

  if (!side || a <= side.transitionArcLen) {
    const phi = a / arc.radius;
    return {
      x: arc.centerX + sign * Math.sin(phi) * arc.radius,
      y: arc.centerY + Math.cos(phi) * arc.radius,
      tangentDeg: -sign * ((phi * 180) / Math.PI),
    };
  }

  const theta = side.thetaT - (a - side.transitionArcLen) / side.r2;
  const reach = arc.radius + side.r2;
  return {
    x: arc.centerX + sign * (reach * Math.sin(side.thetaT) - side.r2 * Math.sin(theta)),
    y: arc.centerY + reach * Math.cos(side.thetaT) - side.r2 * Math.cos(theta),
    tangentDeg: -sign * ((theta * 180) / Math.PI),
  };
}

export function cycleState(state: KeyState): KeyState {
  return stateOrder[(stateOrder.indexOf(state) + 1) % stateOrder.length];
}

export function transformKeys(keys: KeySpec[], arcs: ArcConfig, overrides: KeyOverrides): TransformedKey[] {
  const result = keys.map((key) => {
    const override = overrides[key.id] ?? {};
    const effectiveState = override.state ?? key.state;
    const nudgeX = override.nudgeX ?? 0;
    const nudgeY = override.nudgeY ?? 0;
    const rotationFollowsTangent = override.rotationFollowsTangent ?? true;
    const width = key.w * UNIT;
    const height = key.h * UNIT;
    const originalCenterX = key.x + width / 2;
    const originalCenterY = key.y + height / 2;
    let transformedX = originalCenterX;
    let transformedY = originalCenterY;
    let transformedRotation = key.rotation;

    if (isArcGrinKey(key, effectiveState)) {
      const arc = arcs[key.row as keyof ArcConfig];
      const offsetArc = (arc.angleOffset * Math.PI / 180) * arc.radius;
      const pos = compositePosition(arc, originalCenterX - arc.centerX + offsetArc);
      transformedX = pos.x;
      transformedY = pos.y;
      transformedRotation = rotationFollowsTangent ? pos.tangentDeg : key.rotation;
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

  for (const row of ["num", "top", "home", "bottom"] as const) {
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
      k.transformedY = k.originalY + k.nudgeY;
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
      k.transformedY = k.originalY + k.nudgeY;
      k.transformedRotation = 0;
      curX += w;
    }
  }

  return result;
}

export function rectCorners(key: TransformedKey, kind: CollisionKind = "soft", padding = 0) {
  const width = (kind === "hard" ? key.hardWidth : key.visualWidth) + padding * 2;
  const height = (kind === "hard" ? key.hardHeight : key.visualHeight) + padding * 2;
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
