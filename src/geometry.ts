import { UNIT } from "./layout";
import type { ArcConfig, CollisionKind, KeyOverrides, KeySpec, KeyState, RowId, TransformedKey } from "./types";

const alphaRows = new Set<RowId>(["top", "home", "bottom"]);
const stateOrder: KeyState[] = ["fixed", "semiFixed", "grin", "ignored"];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

export function compositeArcPosition(
  arc: { radius: number; centerX: number; centerY: number; radius2: number; centerY2: number; blend: number; angleStep: number; angleOffset: number },
  indexFromCenter: number,
  maxHalf: number,
): { x: number; y: number; tangentDeg: number } {
  const angle = arc.angleOffset + indexFromCenter * arc.angleStep;
  const rad = (angle * Math.PI) / 180;
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);

  const px = arc.centerX + sinA * arc.radius;
  const py = arc.centerY + cosA * arc.radius;

  if (arc.radius2 === 0) {
    return { x: px, y: py, tangentDeg: -angle };
  }

  const sx = arc.centerX + sinA * arc.radius2;
  const sy = arc.centerY2 - cosA * arc.radius2;

  const normalizedDist = Math.abs(indexFromCenter) / (maxHalf || 1);
  const threshold = 1 - arc.blend;
  const t = smoothstep(threshold - 0.2, threshold + 0.2, normalizedDist);

  return {
    x: px + (sx - px) * t,
    y: py + (sy - py) * t,
    tangentDeg: -angle,
  };
}

export function cycleState(state: KeyState): KeyState {
  return stateOrder[(stateOrder.indexOf(state) + 1) % stateOrder.length];
}

export function transformKeys(keys: KeySpec[], arcs: ArcConfig, overrides: KeyOverrides): TransformedKey[] {
  const grinByRow = new Map<RowId, KeySpec[]>();
  for (const key of keys) {
    const effectiveState = overrides[key.id]?.state ?? key.state;
    if (effectiveState === "grin" && key.zone === "centerGrin" && alphaRows.has(key.row)) {
      const rowKeys = grinByRow.get(key.row) ?? [];
      rowKeys.push(key);
      grinByRow.set(key.row, rowKeys);
    }
  }

  const rowCenters = new Map<RowId, number>();
  for (const [row, rowKeys] of grinByRow) {
    const centers = rowKeys.map((key) => key.x + (key.w * UNIT) / 2);
    rowCenters.set(row, (Math.min(...centers) + Math.max(...centers)) / 2);
  }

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

    if (effectiveState === "grin" && key.zone === "centerGrin" && alphaRows.has(key.row)) {
      const arc = arcs[key.row as keyof ArcConfig];
      const rowCenter = rowCenters.get(key.row) ?? originalCenterX;
      const indexFromCenter = (originalCenterX - rowCenter) / UNIT;
      const grinKeys = grinByRow.get(key.row) ?? [];
      const maxHalf = grinKeys.length > 0
        ? Math.max(...grinKeys.map((k) => Math.abs(k.x + (k.w * UNIT) / 2 - rowCenter))) / UNIT
        : 5;
      const pos = compositeArcPosition(arc, indexFromCenter, maxHalf);
      transformedX = pos.x;
      transformedY = pos.y;
      const edgeFade = Math.min(1, (maxHalf - Math.abs(indexFromCenter) + 0.5) / 2.0);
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

    const leftRad = (leftGrin.transformedRotation * Math.PI) / 180;
    const leftEdgeX = leftGrin.transformedX - (leftGrin.w * UNIT / 2) * Math.cos(leftRad);
    const leftEdgeY = leftGrin.transformedY - (leftGrin.w * UNIT / 2) * Math.sin(leftRad);

    const rightRad = (rightGrin.transformedRotation * Math.PI) / 180;
    const rightEdgeX = rightGrin.transformedX + (rightGrin.w * UNIT / 2) * Math.cos(rightRad);
    const rightEdgeY = rightGrin.transformedY + (rightGrin.w * UNIT / 2) * Math.sin(rightRad);

    const leftOuters = result
      .filter(k => k.effectiveState === "semiFixed" && k.zone === "leftOuter" && k.row === row)
      .sort((a, b) => b.col - a.col);

    let curX = leftEdgeX;
    let curY = leftEdgeY;
    for (const k of leftOuters) {
      const w = k.w * UNIT;
      k.transformedX = curX - w / 2 + k.nudgeX;
      k.transformedY = curY + k.nudgeY;
      k.transformedRotation = 0;
      curX -= w;
    }

    const rightOuters = result
      .filter(k => k.effectiveState === "semiFixed" && k.zone === "rightOuter" && k.row === row)
      .sort((a, b) => a.col - b.col);

    curX = rightEdgeX;
    curY = rightEdgeY;
    for (const k of rightOuters) {
      const w = k.w * UNIT;
      k.transformedX = curX + w / 2 + k.nudgeX;
      k.transformedY = curY + k.nudgeY;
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
