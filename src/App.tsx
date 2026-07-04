import { useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Brush,
  Check,
  ClipboardCopy,
  Download,
  Film,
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
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import {
  compositePosition,
  deriveArcs,
  detectCollisionPairs,
  detectCollisions,
  cycleState,
  maxSafeDip,
  rectCorners,
  transformKeys,
} from "./geometry";
import { presets, UNIT } from "./layout";
import type {
  ArcConfig,
  ArcRowId,
  GrinParams,
  KeyOverrides,
  KeyState,
  PresetId,
  RowId,
  ToolMode,
  TransformedKey,
} from "./types";

const presetOrder: PresetId[] = ["vault35", "grin65"];

const stateLabels: Record<KeyState, string> = {
  fixed: "固定",
  semiFixed: "半固定",
  grin: "カーブ",
  ignored: "無視",
};

const rowLabels: Record<RowId, string> = {
  num: "数字段",
  top: "上段",
  home: "ホーム段",
  bottom: "下段",
  thumb: "親指段",
  edge: "端キー",
};

const tools: { id: ToolMode; label: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "選択", icon: MousePointer2 },
  { id: "paint", label: "塗り分け", icon: Brush },
  { id: "arc", label: "円弧", icon: RadioTower },
  { id: "nudge", label: "微調整", icon: Move },
  { id: "mirror", label: "ミラー", icon: FlipHorizontal2 },
  { id: "collision", label: "干渉", icon: TriangleAlert },
  { id: "export", label: "書き出し", icon: Download },
];

const editableRows: ArcRowId[] = ["num", "top", "home", "bottom", "thumb"];

function setOverride(overrides: KeyOverrides, keyId: string, next: KeyOverrides[string]) {
  return {
    ...overrides,
    [keyId]: {
      ...overrides[keyId],
      ...next,
    },
  };
}

function arcPath(row: ArcRowId, arcs: ArcConfig) {
  const arc = arcs[row];
  const leftReach = (arc.left?.spanArcLen ?? UNIT * 4) + UNIT * 0.75;
  const rightReach = (arc.right?.spanArcLen ?? UNIT * 4) + UNIT * 0.75;
  const steps = 64;
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = -leftReach + ((leftReach + rightReach) * i) / steps;
    const pos = compositePosition(arc, s);
    points.push(`${pos.x},${pos.y}`);
  }
  return (
    `M ${points[0]} ` +
    points
      .slice(1)
      .map((p) => `L ${p}`)
      .join(" ")
  );
}

function easeCenter(arc: ArcConfig[ArcRowId], sideKey: "left" | "right") {
  const side = arc[sideKey];
  if (!side) return null;
  const sign = sideKey === "right" ? 1 : -1;
  const reach = side.radius + side.r2;
  return {
    x: arc.centerX + sign * reach * Math.sin(side.thetaT),
    y: side.centerY + reach * Math.cos(side.thetaT),
  };
}

function keyClass(key: TransformedKey, selectedId: string, collisions: Set<string>) {
  return [
    "key",
    `state-${key.effectiveState}`,
    key.id === selectedId ? "is-selected" : "",
    collisions.has(key.id) ? "has-collision" : "",
  ]
    .filter(Boolean)
    .join(" ");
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
      ]
        .filter(Boolean)
        .join(" ")}
      transform={`translate(${keySpec.transformedX} ${keySpec.transformedY}) rotate(${keySpec.transformedRotation})`}
      onClick={() => onClick(keySpec)}
      role="button"
      tabIndex={0}
    >
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="2.4" />
      <text textAnchor="middle" dominantBaseline="middle">
        {keySpec.label}
      </text>
    </g>
  );
}

function GhostKey({ keySpec }: { keySpec: TransformedKey }) {
  const width = keySpec.visualWidth;
  const height = keySpec.visualHeight;
  return (
    <g
      className="ghost-key"
      transform={`translate(${keySpec.originalX} ${keySpec.originalY}) rotate(${keySpec.rotation})`}
    >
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
  const [gifStatus, setGifStatus] = useState<"" | "copied" | "saved" | "fail">("");
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState<ToolMode>("select");
  const [selectedId, setSelectedId] = useState("F");
  const [activeRow, setActiveRow] = useState<ArcRowId>("home");
  const [presetId, setPresetId] = useState<PresetId>("vault35");
  const [grin, setGrin] = useState<GrinParams>(presets.vault35.grin);
  const [overrides, setOverrides] = useState<KeyOverrides>({});
  const [collisionMargin, setCollisionMargin] = useState(0);
  const [showCollisions, setShowCollisions] = useState(false);
  const [safeDipMode, setSafeDipMode] = useState(false);
  const keys = presets[presetId].keys;
  const arcs = useMemo(() => deriveArcs(keys, grin, overrides), [keys, grin, overrides]);
  const transformed = useMemo(() => transformKeys(keys, arcs, overrides), [keys, arcs, overrides]);
  const selected = transformed.find((key) => key.id === selectedId) ?? transformed[0];
  const hardPairs = useMemo(
    () => detectCollisionPairs(transformed, "hard", collisionMargin),
    [collisionMargin, transformed],
  );
  const hardCollisions = useMemo(() => {
    const ids = new Set<string>();
    for (const [a, b] of hardPairs) {
      ids.add(a.id);
      ids.add(b.id);
    }
    return ids;
  }, [hardPairs]);
  const crossRowHardCount = useMemo(
    () => hardPairs.filter(([a, b]) => a.row !== b.row).length,
    [hardPairs],
  );
  const softCollisions = useMemo(
    () => detectCollisions(transformed, "soft", collisionMargin),
    [collisionMargin, transformed],
  );
  const maxDip = useMemo(() => maxSafeDip(keys, grin, overrides), [keys, grin, overrides]);

  const counts = useMemo(() => {
    return transformed.reduce<Record<KeyState, number>>(
      (acc, key) => {
        acc[key.effectiveState] += 1;
        return acc;
      },
      { fixed: 0, semiFixed: 0, grin: 0, ignored: 0 },
    );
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
    const crossRowNote = crossRowHardCount > 0 ? ` (段またぎ ${crossRowHardCount})` : "";
    if (hardCollisions.size > 0) {
      return `ハード干渉 ${hardCollisions.size}件${crossRowNote}: ${hardLabels}`;
    }
    return softCollisions.size > 0
      ? `ハード干渉 0件 / ソフト警告 ${softCollisions.size}件: ${softLabels}`
      : "ハード干渉 0件 / ソフト警告 0件";
  }, [hardCollisions, softCollisions, crossRowHardCount, transformed]);

  function updateDip(value: number) {
    const clamped = safeDipMode ? Math.min(value, maxDip) : value;
    setGrin((current) => ({ ...current, dip: clamped }));
  }

  function toggleSafeDipMode(enabled: boolean) {
    setSafeDipMode(enabled);
    if (enabled) {
      setGrin((current) => ({ ...current, dip: Math.min(current.dip, maxDip) }));
    }
  }

  function updateCenterXOffset(row: typeof activeRow, value: number) {
    setGrin((current) => ({
      ...current,
      centerXOffset: { ...current.centerXOffset, [row]: value },
    }));
  }

  function selectPreset(id: PresetId) {
    setPresetId(id);
    setGrin(presets[id].grin);
    setOverrides({});
    setSelectedId(presets[id].keys[0]?.id ?? "");
  }

  function updateSelected(patch: KeyOverrides[string]) {
    setOverrides((current) => setOverride(current, selected.id, patch));
  }

  const snapshotCanvas = useCallback((scale: number): Promise<HTMLCanvasElement> => {
    const svg = svgRef.current;
    if (!svg) return Promise.reject(new Error("canvas not found"));
    return new Promise((resolve, reject) => {
      try {
        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone
          .querySelectorAll(".ghost-layer, .arc-guides, .collision-polygons, .is-selected rect")
          .forEach((el) => {
            if (el.classList.contains("is-selected")) {
              (el as SVGElement).style.strokeWidth = "1.15";
              (el as SVGElement).style.stroke = "";
            } else {
              el.remove();
            }
          });
        const styles = document.querySelectorAll("style, link[rel='stylesheet']");
        const cssText = Array.from(styles)
          .map((s) => (s instanceof HTMLStyleElement ? s.textContent : ""))
          .join("\n");
        const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
        styleEl.textContent = cssText;
        clone.prepend(styleEl);
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", "-45");
        rect.setAttribute("y", "-35");
        rect.setAttribute("width", "340");
        rect.setAttribute("height", "200");
        rect.setAttribute("fill", "#f8fafb");
        clone.prepend(rect);
        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(clone);
        const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 340 * scale;
          canvas.height = 200 * scale;
          const ctx = canvas.getContext("2d")!;
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, 340, 200);
          URL.revokeObjectURL(url);
          resolve(canvas);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("failed to rasterize canvas"));
        };
        img.src = url;
      } catch (err) {
        reject(err);
      }
    });
  }, []);

  const copyToClipboard = useCallback(async () => {
    try {
      const canvas = await snapshotCanvas(4);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!pngBlob) throw new Error("failed to rasterize canvas");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
      setCopyStatus("ok");
    } catch {
      setCopyStatus("fail");
    } finally {
      setTimeout(() => setCopyStatus(""), 1500);
    }
  }, [snapshotCanvas]);

  const recordGif = useCallback(async () => {
    if (recording) return;
    setRecording(true);
    setGifStatus("");
    const startDip = grin.dip;
    try {
      const targetDip = Math.max(startDip, 10);
      const steps = 12;
      const up = Array.from({ length: steps + 1 }, (_, i) => (targetDip * i) / steps);
      const down = [...up].reverse().slice(1, -1);
      const sequence = [...up, ...down];

      const encoder = GIFEncoder();
      const width = 340 * 2;
      const height = 200 * 2;

      for (const dipValue of sequence) {
        flushSync(() => setGrin((current) => ({ ...current, dip: dipValue })));
        // eslint-disable-next-line no-await-in-loop
        const canvas = await snapshotCanvas(2);
        const ctx = canvas.getContext("2d")!;
        const { data } = ctx.getImageData(0, 0, width, height);
        const palette = quantize(data, 256);
        const index = applyPalette(data, palette);
        encoder.writeFrame(index, width, height, { palette, delay: 90 });
      }
      encoder.finish();
      const gifBytes = encoder.bytes();
      const gifBlob = new Blob([new Uint8Array(gifBytes)], { type: "image/gif" });

      let copied = false;
      const ClipboardItemCtor = (window as unknown as { ClipboardItem?: typeof ClipboardItem })
        .ClipboardItem;
      if (ClipboardItemCtor && ClipboardItemCtor.supports?.("image/gif")) {
        try {
          await navigator.clipboard.write([new ClipboardItemCtor({ "image/gif": gifBlob })]);
          copied = true;
        } catch {
          copied = false;
        }
      }

      if (!copied) {
        const url = URL.createObjectURL(gifBlob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "letsgg-dip-sweep.gif";
        link.click();
        URL.revokeObjectURL(url);
      }

      setGifStatus(copied ? "copied" : "saved");
    } catch {
      setGifStatus("fail");
    } finally {
      setGrin((current) => ({ ...current, dip: startDip }));
      setRecording(false);
      setTimeout(() => setGifStatus(""), 1500);
    }
  }, [grin.dip, recording, snapshotCanvas]);

  function handleKeyClick(key: TransformedKey) {
    setSelectedId(key.id);
    if (editableRows.includes(key.row as typeof activeRow)) {
      setActiveRow(key.row as typeof activeRow);
    }
    if (mode === "paint") {
      setOverrides((current) =>
        setOverride(current, key.id, { state: cycleState(key.effectiveState) }),
      );
    }
  }

  function exportJson() {
    const payload = {
      unit: "mm",
      unitSize: UNIT,
      preset: presetId,
      grin,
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
        original: {
          x: key.originalX,
          y: key.originalY,
          rotation: key.rotation,
          w: key.w * UNIT,
          h: key.h * UNIT,
        },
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
    link.download = "letsgg-layout.json";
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
          <div className="brand-mark">
            <LocateFixed size={18} />
          </div>
          <div>
            <h1>letsgg</h1>
            <p>ゾーン単位で曲線キーボード配列を設計</p>
          </div>
        </div>
        <nav className="tools" aria-label="編集ツール">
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
            <span>キーボード</span>
          </div>
          <div className="segmented">
            {presetOrder.map((id) => (
              <button
                key={id}
                className={presetId === id ? "active" : ""}
                onClick={() => selectPreset(id)}
              >
                {presets[id].label}
              </button>
            ))}
          </div>
          <div className="panel-title">
            <span>レイヤー</span>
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
                  onClick={() =>
                    editableRows.includes(row as typeof activeRow) &&
                    setActiveRow(row as typeof activeRow)
                  }
                >
                  <span>{rowLabels[row]}</span>
                  <em>{rowCount}</em>
                </button>
              );
            })}
          </div>
          <div className="hint">
            <Brush size={15} />
            <span>塗り分けモードでは、固定、半固定、カーブ、無視を順に切り替えます。</span>
          </div>
        </aside>

        <section className="canvas-panel">
          <div className="canvas-header">
            <div>
              <strong>キャンバス</strong>
              <span>1u = 19.05mm</span>
            </div>
            <div className="header-actions">
              <button onClick={copyToClipboard}>
                <ClipboardCopy size={14} />{" "}
                {copyStatus === "ok" ? "コピーしました" : copyStatus === "fail" ? "失敗" : "コピー"}
              </button>
              <button onClick={recordGif} disabled={recording}>
                <Film size={14} />
                {recording
                  ? "記録中..."
                  : gifStatus === "copied"
                    ? "GIFをコピーしました"
                    : gifStatus === "saved"
                      ? "GIFを保存しました"
                      : gifStatus === "fail"
                        ? "失敗"
                        : "GIF"}
              </button>
              <button onClick={() => setOverrides({})}>
                <RotateCcw size={14} /> キーをリセット
              </button>
              <button onClick={() => setShowCollisions((value) => !value)}>
                {showCollisions ? <Check size={14} /> : <ScanSearch size={14} />}
                干渉
              </button>
            </div>
          </div>
          <svg
            ref={svgRef}
            className="canvas"
            viewBox="-45 -35 340 200"
            aria-label="キーボード配列エディタ"
          >
            <defs>
              <pattern id="grid" width="9.525" height="9.525" patternUnits="userSpaceOnUse">
                <path d="M 9.525 0 L 0 0 0 9.525" fill="none" stroke="#d9e0e6" strokeWidth="0.18" />
              </pattern>
            </defs>
            <rect x="-45" y="-35" width="340" height="200" fill="url(#grid)" />
            <g className="ghost-layer">
              {transformed.map((key) => (
                <GhostKey key={key.id} keySpec={key} />
              ))}
            </g>
            <g className="arc-guides">
              {editableRows.map((row) => (
                <g key={row} className={`arc-guide arc-${row}`}>
                  <path d={arcPath(row, arcs)} />
                  <circle cx={arcs[row].centerX} cy={arcs[row].apexY} r="1.4" />
                  {(["left", "right"] as const).map((sideKey) => {
                    const center = easeCenter(arcs[row], sideKey);
                    return (
                      center && (
                        <circle
                          key={sideKey}
                          cx={center.x}
                          cy={center.y}
                          r="1.1"
                          strokeDasharray="1.5 1"
                          fill="none"
                        />
                      )
                    );
                  })}
                </g>
              ))}
            </g>
            <g className="collision-polygons">
              {showCollisions &&
                transformed
                  .filter((key) => softCollisions.has(key.id))
                  .map((key) => (
                    <polygon
                      className={hardCollisions.has(key.id) ? "hard" : "soft"}
                      key={`collision-${key.id}`}
                      points={rectCorners(
                        key,
                        hardCollisions.has(key.id) ? "hard" : "soft",
                        collisionMargin,
                      )
                        .map((point) => `${point.x},${point.y}`)
                        .join(" ")}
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
            <span>選択中</span>
            <strong>{selected.id}</strong>
          </div>
          <label className="field">
            <span>キー状態</span>
            <select
              value={selected.effectiveState}
              onChange={(event) => updateSelected({ state: event.target.value as KeyState })}
            >
              {(Object.keys(stateLabels) as KeyState[]).map((state) => (
                <option key={state} value={state}>
                  {stateLabels[state]}
                </option>
              ))}
            </select>
          </label>
          <label className="toggle-row">
            <span>接線に合わせて回転</span>
            <input
              type="checkbox"
              checked={selected.rotationFollowsTangent}
              onChange={(event) => updateSelected({ rotationFollowsTangent: event.target.checked })}
            />
          </label>
          <NumberInput
            label="X方向の微調整"
            value={selected.nudgeX}
            min={-18}
            max={18}
            step={0.5}
            onChange={(value) => updateSelected({ nudgeX: value })}
          />
          <NumberInput
            label="Y方向の微調整"
            value={selected.nudgeY}
            min={-18}
            max={18}
            step={0.5}
            onChange={(value) => updateSelected({ nudgeY: value })}
          />

          <div className="section-label">段の円弧</div>
          <div className="segmented">
            {editableRows.map((row) => (
              <button
                key={row}
                className={activeRow === row ? "active" : ""}
                onClick={() => setActiveRow(row)}
              >
                {rowLabels[row]}
              </button>
            ))}
          </div>
          <NumberInput
            label="沈み込み量 (中央, mm)"
            value={grin.dip}
            min={0}
            max={25}
            step={0.5}
            onChange={updateDip}
          />
          <label className="toggle-row">
            <span>安全な沈み込み量に制限</span>
            <input
              type="checkbox"
              checked={safeDipMode}
              onChange={(event) => toggleSafeDipMode(event.target.checked)}
            />
          </label>
          <NumberInput
            label="中心Xオフセット"
            value={grin.centerXOffset[activeRow]}
            min={-40}
            max={40}
            step={0.5}
            onChange={(value) => updateCenterXOffset(activeRow, value)}
          />
          <div className="section-label">計算値 (読み取り専用)</div>
          <div className="derived-values">
            <span>最大安全沈み込み {maxDip.toFixed(1)}mm</span>
            <span>中心X {arcs[activeRow].centerX.toFixed(1)}mm</span>
            <span>
              半径 L {arcs[activeRow].left ? `${arcs[activeRow].left!.radius.toFixed(1)}mm` : "—"} /
              R {arcs[activeRow].right ? `${arcs[activeRow].right!.radius.toFixed(1)}mm` : "—"}
            </span>
            <span>
              緩和半径 r2 L{" "}
              {arcs[activeRow].left ? `${arcs[activeRow].left!.r2.toFixed(1)}mm` : "—"} / R{" "}
              {arcs[activeRow].right ? `${arcs[activeRow].right!.r2.toFixed(1)}mm` : "—"}
            </span>
            <span>
              遷移角 L{" "}
              {arcs[activeRow].left
                ? `${((arcs[activeRow].left!.thetaT * 180) / Math.PI).toFixed(1)}°`
                : "—"}{" "}
              / R{" "}
              {arcs[activeRow].right
                ? `${((arcs[activeRow].right!.thetaT * 180) / Math.PI).toFixed(1)}°`
                : "—"}
            </span>
          </div>
          <div className="section-label">干渉</div>
          <NumberInput
            label="干渉マージン"
            value={collisionMargin}
            min={0}
            max={4}
            step={0.1}
            onChange={setCollisionMargin}
          />
        </aside>
      </section>

      <footer className="statusbar">
        <span>表示倍率 100%</span>
        <span>単位 mm</span>
        <span>選択中 {selected.label || selected.id}</span>
        <span
          className={
            hardCollisions.size > 0 ? "status-alert" : softCollisions.size > 0 ? "status-warn" : ""
          }
        >
          {collisionLabel}
        </span>
        <span>現時点では配列JSONを書き出します。KiCad向けJSONは今後対応予定です。</span>
      </footer>
    </main>
  );
}
