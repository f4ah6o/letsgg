import { useCallback, useMemo, useRef, useState } from "react";
import {
  Brush,
  Check,
  ClipboardCopy,
  Download,
  FlipHorizontal2,
  LocateFixed,
  MousePointer2,
  Move,
  RadioTower,
  RotateCcw,
  ScanSearch,
  Settings2,
  TriangleAlert,
} from "lucide-react";
import { compositeArcPosition, detectCollisions, cycleState, rectCorners, transformKeys } from "./geometry";
import { defaultArcs, initialKeys, UNIT } from "./layout";
import type { ArcConfig, KeyOverrides, KeyState, RowId, ToolMode, TransformedKey } from "./types";

const stateLabels: Record<KeyState, string> = {
  fixed: "Fixed",
  semiFixed: "Semi-fixed",
  grin: "Grin",
  ignored: "Ignored",
};

const rowLabels: Record<RowId, string> = {
  top: "Alpha Top",
  home: "Home",
  bottom: "Bottom",
  thumb: "Thumb",
  edge: "Edge Keys",
};

const tools: { id: ToolMode; label: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "paint", label: "Paint", icon: Brush },
  { id: "arc", label: "Arc", icon: RadioTower },
  { id: "nudge", label: "Nudge", icon: Move },
  { id: "mirror", label: "Mirror", icon: FlipHorizontal2 },
  { id: "collision", label: "Collision", icon: TriangleAlert },
  { id: "export", label: "Export", icon: Download },
];

const editableRows: Extract<RowId, "top" | "home" | "bottom">[] = ["top", "home", "bottom"];

function setOverride(overrides: KeyOverrides, keyId: string, next: KeyOverrides[string]) {
  return {
    ...overrides,
    [keyId]: {
      ...(overrides[keyId] ?? {}),
      ...next,
    },
  };
}

function arcPath(row: Extract<RowId, "top" | "home" | "bottom">, arcs: ArcConfig) {
  const arc = arcs[row];
  if (arc.radius2 <= 0) {
    const start = ((arc.angleOffset - arc.angleStep * 5.1) * Math.PI) / 180;
    const end = ((arc.angleOffset + arc.angleStep * 5.1) * Math.PI) / 180;
    const sx = arc.centerX + Math.sin(start) * arc.radius;
    const sy = arc.centerY + Math.cos(start) * arc.radius;
    const ex = arc.centerX + Math.sin(end) * arc.radius;
    const ey = arc.centerY + Math.cos(end) * arc.radius;
    return `M ${sx} ${sy} A ${arc.radius} ${arc.radius} 0 0 0 ${ex} ${ey}`;
  }
  const steps = 80;
  const halfRange = 5.5;
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const col = -halfRange + (i / steps) * halfRange * 2;
    const pt = compositeArcPosition(arc, col, halfRange);
    points.push(`${pt.x},${pt.y}`);
  }
  return `M ${points[0]} ` + points.slice(1).map((p) => `L ${p}`).join(" ");
}

function keyClass(key: TransformedKey, selectedId: string, collisions: Set<string>) {
  return [
    "key",
    `state-${key.effectiveState}`,
    key.id === selectedId ? "is-selected" : "",
    collisions.has(key.id) ? "has-collision" : "",
  ].filter(Boolean).join(" ");
}

function KeyRect({
  keySpec,
  selectedId,
  hardCollisions,
  softCollisions,
  onClick,
}: {
  keySpec: TransformedKey;
  selectedId: string;
  hardCollisions: Set<string>;
  softCollisions: Set<string>;
  onClick: (key: TransformedKey) => void;
}) {
  if (keySpec.effectiveState === "ignored") {
    return null;
  }

  const width = keySpec.visualWidth;
  const height = keySpec.visualHeight;
  return (
    <g
      className={[
        keyClass(keySpec, selectedId, hardCollisions),
        softCollisions.has(keySpec.id) ? "has-soft-collision" : "",
      ].filter(Boolean).join(" ")}
      transform={`translate(${keySpec.transformedX} ${keySpec.transformedY}) rotate(${keySpec.transformedRotation})`}
      onClick={() => onClick(keySpec)}
      role="button"
      tabIndex={0}
    >
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="2.4" />
      <text textAnchor="middle" dominantBaseline="middle">{keySpec.label}</text>
    </g>
  );
}

function GhostKey({ keySpec }: { keySpec: TransformedKey }) {
  const width = keySpec.visualWidth;
  const height = keySpec.visualHeight;
  return (
    <g className="ghost-key" transform={`translate(${keySpec.originalX} ${keySpec.originalY}) rotate(${keySpec.rotation})`}>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="1.5" />
    </g>
  );
}

function NumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="range-row">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number(value.toFixed(2))}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </div>
    </label>
  );
}

export function App() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [copyStatus, setCopyStatus] = useState<"" | "ok" | "fail">("");
  const [mode, setMode] = useState<ToolMode>("select");
  const [selectedId, setSelectedId] = useState("F");
  const [activeRow, setActiveRow] = useState<Extract<RowId, "top" | "home" | "bottom">>("home");
  const [arcs, setArcs] = useState<ArcConfig>(defaultArcs);
  const [overrides, setOverrides] = useState<KeyOverrides>({});
  const [collisionMargin, setCollisionMargin] = useState(0);
  const [showCollisions, setShowCollisions] = useState(false);
  const transformed = useMemo(() => transformKeys(initialKeys, arcs, overrides), [arcs, overrides]);
  const selected = transformed.find((key) => key.id === selectedId) ?? transformed[0];
  const hardCollisions = useMemo(
    () => detectCollisions(transformed, "hard", collisionMargin),
    [collisionMargin, transformed],
  );
  const softCollisions = useMemo(
    () => detectCollisions(transformed, "soft", collisionMargin),
    [collisionMargin, transformed],
  );

  const counts = useMemo(() => {
    return transformed.reduce<Record<KeyState, number>>((acc, key) => {
      acc[key.effectiveState] += 1;
      return acc;
    }, { fixed: 0, semiFixed: 0, grin: 0, ignored: 0 });
  }, [transformed]);
  const collisionLabel = useMemo(() => {
    const hardLabels = Array.from(hardCollisions)
      .map((id) => transformed.find((key) => key.id === id)?.label || id)
      .join(", ");
    const softLabels = Array.from(softCollisions)
      .filter((id) => !hardCollisions.has(id))
      .slice(0, 8)
      .map((id) => transformed.find((key) => key.id === id)?.label || id)
      .join(", ");
    if (hardCollisions.size > 0) {
      return `${hardCollisions.size} hard overlaps: ${hardLabels}`;
    }
    return softCollisions.size > 0
      ? `0 hard overlaps / ${softCollisions.size} soft warnings: ${softLabels}`
      : "0 hard overlaps / 0 soft warnings";
  }, [hardCollisions, softCollisions, transformed]);

  function updateArc(row: typeof activeRow, patch: Partial<ArcConfig[typeof activeRow]>) {
    setArcs((current) => ({ ...current, [row]: { ...current[row], ...patch } }));
  }

  function updateSelected(patch: KeyOverrides[string]) {
    setOverrides((current) => setOverride(current, selected.id, patch));
  }

  const copyToClipboard = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.querySelectorAll(".ghost-layer, .arc-guides, .collision-polygons, .is-selected rect").forEach((el) => {
        if (el.classList.contains("is-selected")) {
          (el as SVGElement).style.strokeWidth = "1.15";
          (el as SVGElement).style.stroke = "";
        } else {
          el.remove();
        }
      });
      const styles = document.querySelectorAll("style, link[rel='stylesheet']");
      const cssText = Array.from(styles).map((s) => s instanceof HTMLStyleElement ? s.textContent : "").join("\n");
      const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
      styleEl.textContent = cssText;
      clone.prepend(styleEl);
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", "-45");
      rect.setAttribute("y", "-25");
      rect.setAttribute("width", "300");
      rect.setAttribute("height", "160");
      rect.setAttribute("fill", "#f8fafb");
      clone.prepend(rect);
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(clone);
      const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = async () => {
        const scale = 4;
        const canvas = document.createElement("canvas");
        canvas.width = 300 * scale;
        canvas.height = 160 * scale;
        const ctx = canvas.getContext("2d")!;
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, 300, 160);
        URL.revokeObjectURL(url);
        canvas.toBlob(async (pngBlob) => {
          if (!pngBlob) return;
          await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
          setCopyStatus("ok");
          setTimeout(() => setCopyStatus(""), 1500);
        }, "image/png");
      };
      img.src = url;
    } catch {
      setCopyStatus("fail");
      setTimeout(() => setCopyStatus(""), 1500);
    }
  }, []);

  function handleKeyClick(key: TransformedKey) {
    setSelectedId(key.id);
    if (editableRows.includes(key.row as typeof activeRow)) {
      setActiveRow(key.row as typeof activeRow);
    }
    if (mode === "paint") {
      setOverrides((current) => setOverride(current, key.id, { state: cycleState(key.effectiveState) }));
    }
  }

  function exportJson() {
    const payload = {
      unit: "mm",
      unitSize: UNIT,
      arcs,
      collisionMargin,
      keys: transformed.map((key) => ({
        id: key.id,
        label: key.label,
        row: key.row,
        zone: key.zone,
        state: key.effectiveState,
        visualSize: { w: key.visualWidth, h: key.visualHeight },
        hardSize: { w: key.hardWidth, h: key.hardHeight },
        original: { x: key.originalX, y: key.originalY, rotation: key.rotation, w: key.w * UNIT, h: key.h * UNIT },
        transformed: {
          x: Number(key.transformedX.toFixed(3)),
          y: Number(key.transformedY.toFixed(3)),
          rotation: Number(key.transformedRotation.toFixed(3)),
        },
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "grin-arc-layout.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function handleToolClick(tool: ToolMode) {
    setMode(tool);
    if (tool === "collision") {
      setShowCollisions((value) => !value);
    }
    if (tool === "export") {
      exportJson();
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><LocateFixed size={18} /></div>
          <div>
            <h1>Grin Arc Lab</h1>
            <p>zone-based circular layout editor</p>
          </div>
        </div>
        <nav className="tools" aria-label="Editor tools">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                className={mode === tool.id ? "tool active" : "tool"}
                onClick={() => handleToolClick(tool.id)}
                title={tool.label}
              >
                <Icon size={15} />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <section className="workspace">
        <aside className="sidebar">
          <div className="panel-title">
            <span>Layers</span>
            <Settings2 size={15} />
          </div>
          <div className="state-grid">
            {(Object.keys(stateLabels) as KeyState[]).map((state) => (
              <button
                key={state}
                className={`state-chip state-${state}`}
                onClick={() => updateSelected({ state })}
              >
                <span>{stateLabels[state]}</span>
                <strong>{counts[state]}</strong>
              </button>
            ))}
          </div>
          <div className="group-list">
            {(Object.keys(rowLabels) as RowId[]).map((row) => {
              const rowCount = transformed.filter((key) => key.row === row).length;
              return (
                <button
                  key={row}
                  className={activeRow === row ? "group active" : "group"}
                  onClick={() => editableRows.includes(row as typeof activeRow) && setActiveRow(row as typeof activeRow)}
                >
                  <span>{rowLabels[row]}</span>
                  <em>{rowCount}</em>
                </button>
              );
            })}
          </div>
          <div className="hint">
            <Brush size={15} />
            <span>Paint mode cycles Fixed, Semi-fixed, Grin, Ignored.</span>
          </div>
        </aside>

        <section className="canvas-panel">
          <div className="canvas-header">
            <div>
              <strong>Canvas</strong>
              <span>1u = 19.05mm</span>
            </div>
            <div className="header-actions">
              <button onClick={copyToClipboard}>
                <ClipboardCopy size={14} /> {copyStatus === "ok" ? "Copied!" : copyStatus === "fail" ? "Failed" : "Copy"}
              </button>
              <button onClick={() => setOverrides({})}><RotateCcw size={14} /> Reset keys</button>
              <button onClick={() => setShowCollisions((value) => !value)}>
                {showCollisions ? <Check size={14} /> : <ScanSearch size={14} />}
                Collision
              </button>
            </div>
          </div>
          <svg ref={svgRef} className="canvas" viewBox="-45 -25 300 160" aria-label="Keyboard layout editor">
            <defs>
              <pattern id="grid" width="9.525" height="9.525" patternUnits="userSpaceOnUse">
                <path d="M 9.525 0 L 0 0 0 9.525" fill="none" stroke="#d9e0e6" strokeWidth="0.18" />
              </pattern>
            </defs>
            <rect x="-45" y="-25" width="300" height="160" fill="url(#grid)" />
            <g className="ghost-layer">
              {transformed.map((key) => <GhostKey key={key.id} keySpec={key} />)}
            </g>
            <g className="arc-guides">
              {editableRows.map((row) => (
                <g key={row} className={`arc-guide arc-${row}`}>
                  <path d={arcPath(row, arcs)} />
                  <circle cx={arcs[row].centerX} cy={arcs[row].centerY} r="1.4" />
                  {arcs[row].radius2 > 0 && (
                    <circle cx={arcs[row].centerX} cy={arcs[row].centerY2} r="1.4" strokeDasharray="1.5 1" />
                  )}
                </g>
              ))}
            </g>
            <g className="collision-polygons">
              {showCollisions && transformed.filter((key) => softCollisions.has(key.id)).map((key) => (
                <polygon
                  className={hardCollisions.has(key.id) ? "hard" : "soft"}
                  key={`collision-${key.id}`}
                  points={rectCorners(key, hardCollisions.has(key.id) ? "hard" : "soft", collisionMargin).map((point) => `${point.x},${point.y}`).join(" ")}
                />
              ))}
            </g>
            <g>
              {transformed.map((key) => (
                <KeyRect
                  key={key.id}
                  keySpec={key}
                  selectedId={selected.id}
                  hardCollisions={showCollisions ? hardCollisions : new Set<string>()}
                  softCollisions={showCollisions ? softCollisions : new Set<string>()}
                  onClick={handleKeyClick}
                />
              ))}
            </g>
          </svg>
        </section>

        <aside className="inspector">
          <div className="panel-title">
            <span>Selection</span>
            <strong>{selected.id}</strong>
          </div>
          <label className="field">
            <span>Key state</span>
            <select value={selected.effectiveState} onChange={(event) => updateSelected({ state: event.target.value as KeyState })}>
              {(Object.keys(stateLabels) as KeyState[]).map((state) => (
                <option key={state} value={state}>{stateLabels[state]}</option>
              ))}
            </select>
          </label>
          <label className="toggle-row">
            <span>Rotation follows tangent</span>
            <input
              type="checkbox"
              checked={selected.rotationFollowsTangent}
              onChange={(event) => updateSelected({ rotationFollowsTangent: event.target.checked })}
            />
          </label>
          <NumberInput label="Local nudge X" value={selected.nudgeX} min={-18} max={18} step={0.5} onChange={(value) => updateSelected({ nudgeX: value })} />
          <NumberInput label="Local nudge Y" value={selected.nudgeY} min={-18} max={18} step={0.5} onChange={(value) => updateSelected({ nudgeY: value })} />

          <div className="section-label">Row arc</div>
          <div className="segmented">
            {editableRows.map((row) => (
              <button key={row} className={activeRow === row ? "active" : ""} onClick={() => setActiveRow(row)}>{rowLabels[row]}</button>
            ))}
          </div>
          <NumberInput label="Radius" value={arcs[activeRow].radius} min={150} max={420} step={1} onChange={(value) => updateArc(activeRow, { radius: value })} />
          <NumberInput label="Angle step" value={arcs[activeRow].angleStep} min={1.5} max={7} step={0.05} onChange={(value) => updateArc(activeRow, { angleStep: value })} />
          <NumberInput label="Angle offset" value={arcs[activeRow].angleOffset} min={-35} max={20} step={0.1} onChange={(value) => updateArc(activeRow, { angleOffset: value })} />
          <NumberInput label="Center X" value={arcs[activeRow].centerX} min={20} max={180} step={0.5} onChange={(value) => updateArc(activeRow, { centerX: value })} />
          <NumberInput label="Center Y" value={arcs[activeRow].centerY} min={-260} max={20} step={0.5} onChange={(value) => updateArc(activeRow, { centerY: value })} />
          <div className="section-label">S-curve</div>
          <NumberInput label="Radius 2" value={arcs[activeRow].radius2} min={0} max={420} step={1} onChange={(value) => updateArc(activeRow, { radius2: value })} />
          <NumberInput label="Center Y2" value={arcs[activeRow].centerY2} min={-260} max={500} step={0.5} onChange={(value) => updateArc(activeRow, { centerY2: value })} />
          <NumberInput label="Blend" value={arcs[activeRow].blend} min={0} max={1} step={0.05} onChange={(value) => updateArc(activeRow, { blend: value })} />
          <div className="section-label">Collision</div>
          <NumberInput label="Collision margin" value={collisionMargin} min={0} max={4} step={0.1} onChange={setCollisionMargin} />
        </aside>
      </section>

      <footer className="statusbar">
        <span>Zoom 100%</span>
        <span>Units mm</span>
        <span>Selected {selected.label || selected.id}</span>
        <span className={hardCollisions.size > 0 ? "status-alert" : softCollisions.size > 0 ? "status-warn" : ""}>{collisionLabel}</span>
        <span>Export KiCad-ready JSON later; MVP exports layout JSON</span>
      </footer>
    </main>
  );
}
