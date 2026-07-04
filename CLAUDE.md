# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

letsgg — a browser tool for designing "Grin"-style curved keyboard layouts (the alpha rows sit on circular arcs instead of a flat grid). It takes a flat keyboard layout (e.g. Vault35, a 65% JIS board) and bends each row into a mathematically-derived curve controlled by a single "dip" parameter, while keeping the outer/fixed keys (Tab, Shift, Enter, thumb cluster edges, etc.) snapped flush against the curved row.

No backend, no persistence beyond browser state — everything lives in React state and is recomputed on every render via `useMemo`.

## Commands

- `pnpm dev` — Vite dev server (`--host 127.0.0.1`)
- `pnpm build` — `tsc -b && vite build` (type-checks as part of the build)
- `pnpm typecheck` — `tsc -b` only, no bundling
- `pnpm lint` — Oxlint over the repository
- `pnpm format` — Oxfmt writes formatting changes
- `pnpm check` — typecheck, lint, and production build
- `pnpm preview` — serve the production build
- `pnpm deploy` — build and deploy the static frontend to Cloudflare Workers with Wrangler

There is no test suite. When validating a change, run `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `npx wrangler deploy --dry-run`; then manually exercise the layout in the dev server (switch presets, drag the dip slider, toggle collision view).

## Architecture

The app is a single-page, three-file core (`src/types.ts`, `src/layout.ts`, `src/geometry.ts`) plus one large component (`src/App.tsx`). The interesting logic is entirely in `geometry.ts`; `App.tsx` is state plumbing and SVG rendering.

### Data flow (per render)

```
presets[presetId].keys (KeySpec[], flat layout data)
        │
        ▼
deriveArcs(keys, grin, overrides) → ArcConfig   (geometry.ts)
        │
        ▼
transformKeys(keys, arcs, overrides) → TransformedKey[]
        │
        ▼
detectCollisionPairs / detectCollisions (hard | soft)
        │
        ▼
SVG render (App.tsx) + statusbar collision summary
```

`grin: GrinParams` (currently just `{ dip, centerXOffset }`) is the only user-tunable input to the curve; everything else (radii, arc centers, per-side easing) is _derived_, not stored.

### Key concepts

- **`KeySpec`** (`types.ts`) — one flat-layout key: grid position (`x`, `y` in mm), size, `zone` (`leftOuter` / `centerGrin` / `rightOuter` / `thumb` / `arrowCluster`), and `state` (`fixed` / `semiFixed` / `grin` / `ignored`). Only `state: "grin"` keys with `zone: "centerGrin"` (or `zone: "thumb"` on the thumb row) actually ride the curve; everything else is a flat/snapped anchor point.
- **Presets** (`layout.ts`) — `vault35` and `grin65` are hand-authored `KeySpec[]` arrays built with three helpers: `alphaKey` (grin-riding, 1u), `outerKey` (fixed-width anchor key like Tab/Enter/Shift, snapped to the curve's edge), `thumbKey` (thumb-row grin key). Row IDs are `num | top | home | bottom | thumb`.
- **The curve is a four-center oval spline, not a single circle** (`geometry.ts`). Each row has a shared apex point; the left half and right half of the row are each their _own_ independently-solved circular arc (`SideArc`) that meets the apex with matching position and tangent (0° slope) but not necessarily matching curvature. This lets both the near and far edges of an asymmetric row land flat on the grid — a single shared radius can only do that for one side.
  - Within each `SideArc`, the outer ~1.5 key-pitches (`EDGE_EASE_ARC`) peel off onto a second, tangent-continuous "easing arc" whose center sits _below_ the key line, so the outermost key's tangent unwinds smoothly to exactly 0° instead of stopping abruptly mid-curve.
  - `solveRadiusForDip` bisection-solves for the radius that makes the composite main-arc + easing-arc rise equal the target `dip` over a given arc-length span — this is the core numerical routine; if you touch the curve math, this is where correctness lives.
  - All rows share one center-X axis (anchored to the `top` row's key-block center by default), so the rows stay visually aligned. `grin.centerXOffset[row]` lets a row's axis be nudged independently — needed because a short/narrow row (like `thumb`) can have wildly different left/right spans relative to the shared axis, which produces an absurd arc if left uncorrected (see the comment on `grin65`'s thumb `centerXOffset: -26` in `layout.ts` for a worked example).
- **Non-grin keys snap to the curve's edge, not onto it.** In `transformKeys`, after grin keys are placed on the arc, `leftOuter`/`rightOuter` keys are walked outward from the outermost grin key's rotated edge so they always sit flush regardless of dip/curve changes — never edit their positions as if they were on a circle.
- **Collision detection** (`rectCorners`, `detectCollisionPairs`, `detectCollisions`) uses separating-axis theorem on rotated rectangles, at two sizes: `"hard"` (a stricter box, e.g. switch/plate cutout) and `"soft"` (the visual keycap size). `detectCollisionPairs` retains which rows a colliding pair belongs to, which is what powers the "cross-row" collision count in the status bar — don't reduce this back to `detectCollisions`'s `Set<string>` if you need per-pair row info.
- **`maxSafeDip`** brute-forces the largest dip (0.5mm steps) that produces zero hard collisions for the current preset/overrides; this backs the "Safe dip" toggle in the UI, which clamps the dip slider to that value.
- **`overrides: KeyOverrides`** (per-key `state`/`nudgeX`/`nudgeY`/`rotationFollowsTangent`) is separate from the base `KeySpec[]` — it's how the UI's Paint/Nudge tools apply manual per-key adjustments on top of the derived layout without mutating preset data.

### Adding a new preset

Add a `KeySpec[]` to `layout.ts` using the `alphaKey`/`outerKey`/`thumbKey` helpers (coordinates are in `UNIT` multiples, i.e. keycap-widths, converted to mm internally), then register it in `presets` with a `GrinParams` default. If a row's key block is off-center relative to the shared axis (common for a thumb cluster), expect to tune `centerXOffset` for that row — check the Derived-values panel in the UI (`Radius L/R`, `Transition L/R`) for signs of a degenerate one-sided arc.
