import type maplibregl from 'maplibre-gl';

export const FACADE_TEXTURE_IDS = {
  routeLow: 'zill-facade-route-low',
  routeMid: 'zill-facade-route-mid',
  routeHigh: 'zill-facade-route-high',
  sgReachable: 'zill-facade-sg-reachable',
  sgLost: 'zill-facade-sg-lost',
  sgReconnected: 'zill-facade-sg-reconnected',
  sgTooFar: 'zill-facade-sg-toofar',
  sgNotCounted: 'zill-facade-sg-notcounted',
  sgNeutral: 'zill-facade-sg-neutral',
} as const;

type RGB = readonly [number, number, number];

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v: number): number {
  return Math.min(255, Math.max(0, Math.round(v)));
}

function shiftRgb(rgb: RGB, delta: number): string {
  return `rgb(${clampByte(rgb[0] + delta)}, ${clampByte(rgb[1] + delta)}, ${clampByte(rgb[2] + delta)})`;
}

function mixRgb(a: RGB, b: RGB, t: number): string {
  return `rgb(${clampByte(a[0] + (b[0] - a[0]) * t)}, ${clampByte(a[1] + (b[1] - a[1]) * t)}, ${clampByte(a[2] + (b[2] - a[2]) * t)})`;
}

/** Deterministic PRNG so facade pane variations never flicker across reloads. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function registerCanvasTexture(
  map: maplibregl.Map,
  id: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): void {
  if (map.hasImage(id)) return;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  draw(ctx, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  map.addImage(id, { width: size, height: size, data }, { pixelRatio: 2 });
}

/**
 * Limestone / architectural concrete floor slabs with recessed window bays for low/mid-rise.
 */
function drawLimestoneFacade(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  seed: number,
): void {
  const base = hexToRgb(baseHex);
  const coolDark: RGB = [26, 40, 48];
  const warmLight: RGB = [252, 248, 238];
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural stone aggregate grain.
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const delta = rand() > 0.5 ? 6 : -6;
    ctx.fillStyle = shiftRgb(base, delta);
    ctx.fillRect(x, y, 2, 1);
  }

  const rows = 8;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.round(r * rowH);
    // Floor slab ledge highlight + thin soffit shadow line.
    ctx.fillStyle = mixRgb(base, warmLight, 0.24);
    ctx.fillRect(0, y0, size, 1);
    ctx.fillStyle = mixRgb(base, coolDark, 0.14);
    ctx.fillRect(0, y0 + 2, size, 1);

    for (let c = 0; c < cols; c++) {
      const x0 = Math.round(c * colW);
      const wx = x0 + 3;
      const wy = y0 + 5;
      const ww = Math.max(4, Math.round(colW) - 6);
      const wh = Math.max(4, Math.round(rowH) - 8);
      const shade = 0.12 + rand() * 0.08;
      ctx.fillStyle = mixRgb(base, coolDark, shade);
      ctx.fillRect(wx, wy, ww, wh);
      // Slight sunlit reveal along top/left inside bay.
      ctx.fillStyle = mixRgb(base, warmLight, 0.14);
      ctx.fillRect(wx, wy + wh - 1, ww, 1);
    }
  }
}

/**
 * Curtain-wall high-rise glass facade with vertical mullions and subtle tonal pane variation.
 */
function drawCurtainWallFacade(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  seed: number,
): void {
  const base = hexToRgb(baseHex);
  const coolDark: RGB = [24, 42, 52];
  const warmLight: RGB = [255, 249, 236];
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 16;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.round(r * rowH);
    const isMechanicalBand = r === 7 || r === 15;

    for (let c = 0; c < cols; c++) {
      const x0 = Math.round(c * colW);
      if (isMechanicalBand) {
        ctx.fillStyle = mixRgb(base, coolDark, 0.22);
      } else {
        const v = rand();
        if (v < 0.28) {
          ctx.fillStyle = mixRgb(base, warmLight, 0.16 + v * 0.12);
        } else {
          ctx.fillStyle = mixRgb(base, coolDark, 0.08 + (v - 0.28) * 0.16);
        }
      }
      ctx.fillRect(x0 + 1, y0 + 1, Math.round(colW) - 1, Math.round(rowH) - 1);
    }

    // Spandrel horizontal band.
    ctx.fillStyle = mixRgb(base, coolDark, isMechanicalBand ? 0.28 : 0.16);
    ctx.fillRect(0, y0, size, 1);
  }

  // Crisp vertical curtain-wall mullions.
  for (let c = 0; c < cols; c++) {
    const x0 = Math.round(c * colW);
    ctx.fillStyle = mixRgb(base, warmLight, c % 4 === 0 ? 0.34 : 0.20);
    ctx.fillRect(x0, 0, 1, size);
  }
}

/**
 * Muted frosted architectural window-grid tinted to a Shade Gap semantic category hex.
 * Keeps category colors immediately unmistakable while adding human scale and texture.
 */
function drawFrostedCategoryFacade(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  contrast: number,
  seed: number,
): void {
  const base = hexToRgb(baseHex);
  const coolDark: RGB = [20, 34, 38];
  const warmLight: RGB = [252, 248, 240];
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.round(r * rowH);
    // Delicate horizontal slab line.
    ctx.fillStyle = mixRgb(base, warmLight, contrast * 0.85);
    ctx.fillRect(0, y0, size, 1);
    ctx.fillStyle = mixRgb(base, coolDark, contrast * 0.55);
    ctx.fillRect(0, y0 + 1, size, 1);

    for (let c = 0; c < cols; c++) {
      const x0 = Math.round(c * colW);
      const v = rand();
      const darkAmt = contrast * (0.65 + v * 0.55);
      ctx.fillStyle = mixRgb(base, coolDark, darkAmt);
      ctx.fillRect(x0 + 3, y0 + 4, Math.round(colW) - 6, Math.round(rowH) - 7);

      // Subtle frosted inner highlight pane.
      if (v > 0.68) {
        ctx.fillStyle = mixRgb(base, warmLight, contrast * 0.55);
        ctx.fillRect(x0 + 4, y0 + 5, 2, Math.round(rowH) - 9);
      }
    }
  }
}

/**
 * Registers all procedural architectural facade textures on the MapLibre instance.
 * Safe to call repeatedly across `style.load` events and offline fallback transitions.
 */
export function ensureFacadeTextures(map: maplibregl.Map): void {
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.routeLow, 128, (ctx, s) =>
    drawLimestoneFacade(ctx, s, '#E3D5BD', 101),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.routeMid, 128, (ctx, s) =>
    drawLimestoneFacade(ctx, s, '#D2CAB9', 202),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.routeHigh, 128, (ctx, s) =>
    drawCurtainWallFacade(ctx, s, '#B3C6C8', 303),
  );

  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgReachable, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#2F7563', 0.22, 404),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgLost, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#B8664A', 0.22, 505),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgReconnected, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#E2AE48', 0.18, 606),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgTooFar, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#D5CDBB', 0.14, 707),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgNotCounted, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#EAE5D9', 0.08, 808),
  );
  registerCanvasTexture(map, FACADE_TEXTURE_IDS.sgNeutral, 128, (ctx, s) =>
    drawFrostedCategoryFacade(ctx, s, '#DDD6C7', 0.12, 909),
  );
}
