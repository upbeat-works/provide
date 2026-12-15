/**
 * Optical sizing and vertical alignment metrics for inline project logos next to
 * display text (e.g. "Learn about <logo>").
 *
 * Different project logos vary widely in aspect ratio, transparent padding,
 * top flourishes/arcs (PROVIDE), stacked taglines above the wordmark (SPARCCLE),
 * or opaque white mattes. Analyzing the loaded image pixels lets us isolate the
 * primary dense ink band (wordmark / core mark) and align it optically with the
 * heading's cap-height center in `em` units — without per-project hard-coding.
 */

export const DEFAULT_LOGO_HEIGHT_EM = 1.25;
export const TARGET_BAND_HEIGHT_EM = 0.71;
export const MIN_INK_HEIGHT_EM = 0.85;
export const MIN_COMPACT_INK_HEIGHT_EM = 1.05;
export const MAX_INK_HEIGHT_EM = 1.48;
export const MAX_IMG_HEIGHT_EM = 3.2;
export const MAX_WIDTH_EM = 6.2;
export const MAX_OFFSET_EM = 0.55;

const SAMPLE_MAX_DIM = 240;
const INK_PIXEL_THRESHOLD = 0.05;
const BAND_PEAK_RATIO = 0.32;
const MIN_PRIMARY_BAND_INK_SHARE = 0.08;

const styleCache = new Map();

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isOpaqueWhiteCorner(data, width, x, y) {
  const idx = (y * width + x) * 4;
  return data[idx + 3] > 200 && data[idx] > 240 && data[idx + 1] > 240 && data[idx + 2] > 240;
}

function smoothRowWeights(rowWeights, minY, maxY) {
  const height = rowWeights.length;
  if (height < 12) return rowWeights;
  const smoothed = new Float64Array(height);
  for (let y = minY; y <= maxY; y++) {
    const prev = y > 0 ? rowWeights[y - 1] : 0;
    const next = y + 1 < height ? rowWeights[y + 1] : 0;
    smoothed[y] = (prev + rowWeights[y] + next) / 3;
  }
  return smoothed;
}

/**
 * Pure pixel analyzer for RGBA image buffers.
 * Returns normalized [0..1] ink bounding box, primary dense ink band, and
 * whether the image sits on an opaque white matte background.
 */
export function analyzeLogoPixels(rgbaData, width, height) {
  if (!rgbaData || !Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return null;
  }
  const w = Math.floor(width);
  const h = Math.floor(height);
  if (rgbaData.length < w * h * 4) return null;

  const whiteCorners = [
    isOpaqueWhiteCorner(rgbaData, w, 0, 0),
    isOpaqueWhiteCorner(rgbaData, w, w - 1, 0),
    isOpaqueWhiteCorner(rgbaData, w, 0, h - 1),
    isOpaqueWhiteCorner(rgbaData, w, w - 1, h - 1),
  ].filter(Boolean).length;
  const isWhiteBg = whiteCorners >= 3;

  const rowWeights = new Float64Array(h);
  let minY = h;
  let maxY = -1;
  let minX = w;
  let maxX = -1;
  let totalInk = 0;

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const alpha = rgbaData[idx + 3] / 255;
      if (alpha <= 0.02) continue;
      const luminance = (0.299 * rgbaData[idx] + 0.587 * rgbaData[idx + 1] + 0.114 * rgbaData[idx + 2]) / 255;
      const ink = isWhiteBg ? alpha * (1 - luminance) : alpha * (0.2 + 0.8 * (1 - luminance));
      if (ink > INK_PIXEL_THRESHOLD) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        rowSum += ink;
      }
    }
    rowWeights[y] = rowSum;
    totalInk += rowSum;
  }

  if (maxY < minY || totalInk <= 0) return null;

  // Apply a 3-row moving average so thin 1-2px full-width decorative rules do
  // not dominate peakRow and starve lighter wordmark rows.
  const smoothed = smoothRowWeights(rowWeights, minY, maxY);
  let peakRow = 0;
  for (let y = minY; y <= maxY; y++) {
    if (smoothed[y] > peakRow) peakRow = smoothed[y];
  }
  if (peakRow <= 0) return null;

  const threshold = peakRow * BAND_PEAK_RATIO;
  const bridgeGap = h >= 20 ? 1 : 0;
  const bands = [];
  let current = null;
  let gapRows = 0;

  for (let y = minY; y <= maxY; y++) {
    if (smoothed[y] >= threshold) {
      if (!current) {
        current = { top: y, bottom: y, mass: rowWeights[y] };
      } else {
        current.bottom = y;
        current.mass += rowWeights[y];
      }
      gapRows = 0;
    } else if (current) {
      gapRows += 1;
      if (gapRows > bridgeGap) {
        bands.push(current);
        current = null;
        gapRows = 0;
      }
    }
  }
  if (current) {
    bands.push(current);
  }

  // Trim any smoothed halo rows at the ends of each band whose raw ink is negligible
  const rawFloor = peakRow * 0.12;
  const trimmedBands = bands.map((band) => {
    let top = band.top;
    let bottom = band.bottom;
    while (top < bottom && rowWeights[top] < rawFloor) top += 1;
    while (bottom > top && rowWeights[bottom] < rawFloor) bottom -= 1;
    let mass = 0;
    for (let y = top; y <= bottom; y++) mass += rowWeights[y];
    return { top, bottom, mass, heightPx: bottom - top + 1 };
  });

  const inkHeightPx = maxY - minY + 1;
  const minBandPx = Math.max(1, Math.floor(inkHeightPx * MIN_PRIMARY_BAND_INK_SHARE));
  const substantialBands = trimmedBands.filter((b) => b.heightPx >= minBandPx);
  const candidates = substantialBands.length ? substantialBands : trimmedBands;

  let bestBand = null;
  for (const band of candidates) {
    if (!bestBand || band.mass > bestBand.mass) bestBand = band;
  }

  const bandTopPx = bestBand ? bestBand.top : minY;
  const bandBottomPx = bestBand ? bestBand.bottom : maxY;

  const inkTop = minY / h;
  const inkBottom = (maxY + 1) / h;
  const inkLeft = minX / w;
  const inkRight = (maxX + 1) / w;
  const bandTop = bandTopPx / h;
  const bandBottom = (bandBottomPx + 1) / h;

  return {
    inkTop,
    inkBottom,
    inkHeight: inkBottom - inkTop,
    inkCenter: (inkTop + inkBottom) / 2,
    inkLeft,
    inkRight,
    inkWidth: inkRight - inkLeft,
    bandTop,
    bandBottom,
    bandHeight: bandBottom - bandTop,
    bandCenter: (bandTop + bandBottom) / 2,
    isWhiteBg,
  };
}

/**
 * Convert normalized pixel metrics into responsive `em`-based height and
 * vertical optical shift so the primary visual band matches the heading's
 * cap-height and optical midline across breakpoints.
 */
export function computeLogoOpticalStyle(metrics, { aspectRatio = 3 } = {}) {
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 3;

  if (!metrics) {
    const fallbackHeight = Math.min(DEFAULT_LOGO_HEIGHT_EM, MAX_WIDTH_EM / safeAspect);
    return {
      heightEm: round3(fallbackHeight),
      offsetYEm: 0,
      isWhiteBg: false,
    };
  }

  const bandHeight = Math.max(metrics.bandHeight, 0.15);
  const inkHeight = Math.max(metrics.inkHeight, 0.15);
  const inkWidth = Math.max(metrics.inkWidth ?? 1, 0.1);
  const visualAspect = (safeAspect * inkWidth) / inkHeight;

  let heightEm = TARGET_BAND_HEIGHT_EM / bandHeight;
  const minInkEm = visualAspect < 1.6 ? MIN_COMPACT_INK_HEIGHT_EM : MIN_INK_HEIGHT_EM;
  const clampedInkEm = clamp(heightEm * inkHeight, minInkEm, MAX_INK_HEIGHT_EM);
  heightEm = Math.min(clampedInkEm / inkHeight, MAX_IMG_HEIGHT_EM);

  if (heightEm * safeAspect > MAX_WIDTH_EM) {
    heightEm = MAX_WIDTH_EM / safeAspect;
  }

  const rawOffsetEm = (0.5 - metrics.bandCenter) * heightEm;
  const offsetYEm = clamp(rawOffsetEm, -MAX_OFFSET_EM, MAX_OFFSET_EM);

  return {
    heightEm: round3(heightEm),
    offsetYEm: round3(offsetYEm),
    isWhiteBg: Boolean(metrics.isWhiteBg),
  };
}

function sampleImageToStyle(image) {
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  if (!naturalWidth || !naturalHeight) return null;

  const scale = Math.min(1, SAMPLE_MAX_DIM / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(image, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const metrics = analyzeLogoPixels(imageData.data, width, height);
  return computeLogoOpticalStyle(metrics, { aspectRatio: naturalWidth / naturalHeight });
}

function isSecurityOrTaintError(error) {
  if (!error) return false;
  if (error.name === 'SecurityError') return true;
  return /tainted|cross-origin|insecure/i.test(String(error.message || ''));
}

function isCrossOriginSrc(src) {
  if (typeof window === 'undefined' || !src) return false;
  try {
    const resolved = new URL(src, window.location.href);
    return resolved.origin !== window.location.origin;
  } catch {
    return false;
  }
}

async function loadCorsProbe(src) {
  if (typeof fetch !== 'function' || typeof URL?.createObjectURL !== 'function') return null;

  let objectUrl = null;
  try {
    // Bypass any non-CORS disk cache entry written by the visible <img> (which
    // omits crossorigin so images still render when a host lacks CORS headers)
    // without mutating signed query-string URLs.
    const response = await fetch(src, { mode: 'cors', cache: 'reload' });
    if (!response.ok) return null;
    const blob = await response.blob();
    objectUrl = URL.createObjectURL(blob);

    const probe = new Image();
    const loaded = await new Promise((resolve) => {
      probe.onload = () => resolve(true);
      probe.onerror = () => resolve(false);
      probe.src = objectUrl;
    });
    if (!loaded) return null;
    return sampleImageToStyle(probe);
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function clearLogoOpticalCache() {
  styleCache.clear();
}

/**
 * Measure a loaded `<img>` element in the browser and cache its optical style.
 * Works for same-origin static assets as well as CORS-enabled Strapi uploads,
 * and falls back gracefully without poisoning the cache when unloaded or when
 * pixel access fails.
 */
export async function measureLogoElement(imgEl, src) {
  if (typeof document === 'undefined' || !imgEl || !src) return null;

  const naturalWidth = imgEl.naturalWidth || imgEl.width || 0;
  const naturalHeight = imgEl.naturalHeight || imgEl.height || 0;
  if (!naturalWidth || !naturalHeight) {
    return computeLogoOpticalStyle(null, { aspectRatio: 3 });
  }

  if (styleCache.has(src)) return styleCache.get(src);

  const fallbackAspect = naturalWidth / naturalHeight;

  try {
    const style = sampleImageToStyle(imgEl);
    if (style) {
      styleCache.set(src, style);
      return style;
    }
  } catch (error) {
    if (isSecurityOrTaintError(error) || isCrossOriginSrc(src)) {
      const corsStyle = await loadCorsProbe(src);
      if (corsStyle) {
        styleCache.set(src, corsStyle);
        return corsStyle;
      }
    }
  }

  // Return an aspect-aware fallback without caching so transient failures or
  // canvas unavailability do not permanently poison future measurements.
  return computeLogoOpticalStyle(null, { aspectRatio: fallbackAspect });
}
