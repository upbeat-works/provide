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
  let peakRow = 0;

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
    if (rowSum > peakRow) peakRow = rowSum;
  }

  if (maxY < minY || peakRow <= 0) return null;

  const threshold = peakRow * BAND_PEAK_RATIO;
  const bridgeGap = h >= 20 ? 1 : 0;

  let bestBand = null;
  let current = null;
  let gapRows = 0;

  for (let y = minY; y <= maxY; y++) {
    if (rowWeights[y] >= threshold) {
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
        if (!bestBand || current.mass > bestBand.mass) bestBand = current;
        current = null;
        gapRows = 0;
      }
    }
  }
  if (current && (!bestBand || current.mass > bestBand.mass)) {
    bestBand = current;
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

function loadCorsProbe(src) {
  return new Promise((resolve) => {
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
      try {
        resolve(sampleImageToStyle(probe));
      } catch {
        resolve(null);
      }
    };
    probe.onerror = () => resolve(null);
    probe.src = src;
  });
}

export function clearLogoOpticalCache() {
  styleCache.clear();
}

/**
 * Measure a loaded `<img>` element in the browser and cache its optical style.
 * Works for same-origin static assets as well as CORS-enabled Strapi uploads,
 * and falls back gracefully when pixel access is blocked by CORS or unavailable.
 */
export async function measureLogoElement(imgEl, src) {
  if (typeof document === 'undefined' || !imgEl || !src) return null;
  if (styleCache.has(src)) return styleCache.get(src);

  const naturalWidth = imgEl.naturalWidth || 0;
  const naturalHeight = imgEl.naturalHeight || 0;
  const fallbackAspect = naturalWidth && naturalHeight ? naturalWidth / naturalHeight : 3;

  try {
    const style = sampleImageToStyle(imgEl);
    if (style) {
      styleCache.set(src, style);
      return style;
    }
  } catch {
    // Cross-origin image without CORS on the displayed <img>; probe separately
    // so we never break rendering of the visible image if the host omits CORS.
    const corsStyle = await loadCorsProbe(src);
    if (corsStyle) {
      styleCache.set(src, corsStyle);
      return corsStyle;
    }
  }

  const fallback = computeLogoOpticalStyle(null, { aspectRatio: fallbackAspect });
  styleCache.set(src, fallback);
  return fallback;
}
