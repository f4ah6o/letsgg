export type KeyState = "fixed" | "semiFixed" | "grin" | "ignored";
export type RowId = "num" | "top" | "home" | "bottom" | "thumb" | "edge";
export type ZoneId = "leftOuter" | "centerGrin" | "rightOuter" | "thumb" | "arrowCluster";
export type ToolMode = "select" | "paint" | "arc" | "nudge" | "mirror" | "collision" | "export";

export type KeySpec = {
  id: string;
  label: string;
  row: RowId;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  visualW?: number;
  visualH?: number;
  hardW?: number;
  hardH?: number;
  zone: ZoneId;
  rotation: number;
  state: KeyState;
};

export type KeyOverrides = Record<string, {
  state?: KeyState;
  nudgeX?: number;
  nudgeY?: number;
  rotationFollowsTangent?: boolean;
}>;

export type SideArc = {
  spanArcLen: number;
  transitionArcLen: number;
  thetaT: number;
  r2: number;
};

export type ArcParams = {
  radius: number;
  centerX: number;
  centerY: number;
  angleStep: number;
  angleOffset: number;
  left: SideArc | null;
  right: SideArc | null;
};

export type ArcRowId = Extract<RowId, "num" | "top" | "home" | "bottom" | "thumb">;

export type ArcConfig = Record<ArcRowId, ArcParams>;

export type GrinParams = {
  dip: number;
  angleOffset: Record<ArcRowId, number>;
};

export type PresetId = "vault35" | "grin65";

export type TransformedKey = KeySpec & {
  originalX: number;
  originalY: number;
  transformedX: number;
  transformedY: number;
  transformedRotation: number;
  visualWidth: number;
  visualHeight: number;
  hardWidth: number;
  hardHeight: number;
  nudgeX: number;
  nudgeY: number;
  rotationFollowsTangent: boolean;
  effectiveState: KeyState;
};

export type CollisionKind = "hard" | "soft";
