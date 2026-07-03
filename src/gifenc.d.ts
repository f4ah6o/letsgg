declare module "gifenc" {
  export type RGBA = Uint8Array | Uint8ClampedArray;

  export function quantize(
    rgba: RGBA,
    maxColors: number,
    options?: Record<string, unknown>,
  ): number[][];

  export function applyPalette(
    rgba: RGBA,
    palette: number[][],
    format?: string,
  ): Uint8Array;

  export interface GIFEncoderInstance {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      opts?: { palette?: number[][]; delay?: number; repeat?: number; transparent?: boolean },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
    reset(): void;
  }

  export function GIFEncoder(opts?: Record<string, unknown>): GIFEncoderInstance;
}
