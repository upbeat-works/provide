// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { analyzeLogoPixels, clearLogoOpticalCache, computeLogoOpticalStyle, DEFAULT_LOGO_HEIGHT_EM, MAX_WIDTH_EM, measureLogoElement } from './logo-optical-metrics.js';

function makeImageBuffer(width, height, { bg = [0, 0, 0, 0], rects = [] } = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = bg[3];
  }
  for (const { x0, y0, x1, y1, color } of rects) {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const idx = (y * width + x) * 4;
        data[idx] = color[0];
        data[idx + 1] = color[1];
        data[idx + 2] = color[2];
        data[idx + 3] = color[3];
      }
    }
  }
  return data;
}

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

afterEach(() => {
  clearLogoOpticalCache();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('logo-optical-metrics', () => {
  test('isolates lower wordmark below a top flourish and detects opaque white matte (PROVIDE-like)', () => {
    const w = 180;
    const h = 50;
    const data = makeImageBuffer(w, h, {
      bg: [255, 255, 255, 255],
      rects: [
        // Thin arc/flourish in top 30%
        { x0: 75, y0: 4, x1: 115, y1: 15, color: [160, 40, 80, 255] },
        // Dense wordmark in bottom 55% (rows 18..45)
        { x0: 4, y0: 18, x1: 176, y1: 45, color: [25, 35, 80, 255] },
      ],
    });

    const metrics = analyzeLogoPixels(data, w, h);
    expect(metrics.isWhiteBg).toBe(true);
    expect(metrics.bandTop).toBeCloseTo(18 / 50, 1);
    expect(metrics.bandBottom).toBeCloseTo(45 / 50, 1);
    expect(metrics.bandCenter).toBeGreaterThan(0.6);

    const style = computeLogoOpticalStyle(metrics, { aspectRatio: w / h });
    expect(style.isWhiteBg).toBe(true);
    expect(style.offsetYEm).toBeLessThan(-0.1);
    expect(style.heightEm).toBeGreaterThan(1.1);
    expect(style.heightEm).toBeLessThan(1.5);
  });

  test('isolates lower wordmark below a separated tagline and lifts it optically (SPARCCLE-like)', () => {
    const w = 180;
    const h = 50;
    const data = makeImageBuffer(w, h, {
      rects: [
        // Left icon full height
        { x0: 2, y0: 2, x1: 30, y1: 48, color: [200, 80, 20, 255] },
        // Thin lighter tagline above with gap
        { x0: 45, y0: 14, x1: 145, y1: 20, color: [245, 160, 20, 255] },
        // Heavy wordmark in lower half (rows 28..49)
        { x0: 40, y0: 28, x1: 176, y1: 49, color: [36, 36, 34, 255] },
      ],
    });

    const metrics = analyzeLogoPixels(data, w, h);
    expect(metrics.isWhiteBg).toBe(false);
    expect(metrics.bandTop).toBeCloseTo(28 / 50, 1);
    expect(metrics.bandBottom).toBeCloseTo(49 / 50, 1);

    const style = computeLogoOpticalStyle(metrics, { aspectRatio: w / h });
    expect(style.isWhiteBg).toBe(false);
    expect(style.offsetYEm).toBeLessThan(-0.3);
  });

  test('keeps vertically centered wordmark centered while compensating for symmetric transparent padding (RESCUE-like)', () => {
    const w = 170;
    const h = 50;
    const data = makeImageBuffer(w, h, {
      rects: [
        // Centered icon with 10% top/bottom transparent padding
        { x0: 6, y0: 5, x1: 44, y1: 45, color: [32, 91, 78, 255] },
        // Centered wordmark (rows 14..36)
        { x0: 52, y0: 14, x1: 164, y1: 36, color: [32, 91, 78, 255] },
      ],
    });

    const metrics = analyzeLogoPixels(data, w, h);
    expect(metrics.isWhiteBg).toBe(false);
    expect(metrics.bandCenter).toBeCloseTo(0.5, 2);
    expect(metrics.inkHeight).toBeCloseTo(0.8, 2);

    const style = computeLogoOpticalStyle(metrics, { aspectRatio: w / h });
    expect(Math.abs(style.offsetYEm)).toBeLessThan(0.01);
    expect(style.heightEm).toBeGreaterThan(1.4);
  });

  test('ignores a thin full-width horizontal rule so lighter wordmarks remain the primary band', () => {
    const w = 180;
    const h = 50;
    const data = makeImageBuffer(w, h, {
      rects: [
        // Lighter/narrower wordmark strokes in rows 10..30
        { x0: 20, y0: 10, x1: 70, y1: 30, color: [20, 40, 70, 255] },
        // Solid 1px full-width decorative underline at row 42
        { x0: 0, y0: 42, x1: 180, y1: 43, color: [0, 0, 0, 255] },
      ],
    });

    const metrics = analyzeLogoPixels(data, w, h);
    expect(metrics.bandTop).toBeCloseTo(10 / 50, 1);
    expect(metrics.bandBottom).toBeCloseTo(30 / 50, 1);
    expect(metrics.bandCenter).toBeCloseTo(20 / 50, 1);
  });

  test('compensates for asymmetric transparent padding inside an uploaded logo file', () => {
    const w = 160;
    const h = 80;
    const data = makeImageBuffer(w, h, {
      rects: [
        // Wordmark placed low inside a tall transparent canvas (40px top padding, 10px bottom padding)
        { x0: 10, y0: 40, x1: 150, y1: 70, color: [10, 40, 60, 255] },
      ],
    });

    const metrics = analyzeLogoPixels(data, w, h);
    expect(metrics.bandCenter).toBeCloseTo(55 / 80, 2);

    const style = computeLogoOpticalStyle(metrics, { aspectRatio: w / h });
    expect(style.offsetYEm).toBeLessThan(-0.25);
    expect(style.heightEm).toBeGreaterThan(1.8);
  });

  test('keeps tightly cropped wordmarks proportional to cap-height and caps ultra-wide aspect ratios', () => {
    const cropped = makeImageBuffer(180, 40, {
      rects: [{ x0: 0, y0: 1, x1: 180, y1: 39, color: [0, 60, 91, 255] }],
    });
    const croppedStyle = computeLogoOpticalStyle(analyzeLogoPixels(cropped, 180, 40), { aspectRatio: 4.5 });
    expect(croppedStyle.heightEm).toBeLessThan(1.0);

    const ultraWide = makeImageBuffer(240, 20, {
      rects: [{ x0: 0, y0: 2, x1: 240, y1: 18, color: [0, 60, 91, 255] }],
    });
    const wideStyle = computeLogoOpticalStyle(analyzeLogoPixels(ultraWide, 240, 20), { aspectRatio: 12 });
    expect(wideStyle.heightEm * 12).toBeLessThanOrEqual(MAX_WIDTH_EM + 0.02);
  });

  test('returns safe fallback style for blank images or null metrics', () => {
    const blank = makeImageBuffer(40, 20);
    expect(analyzeLogoPixels(blank, 40, 20)).toBeNull();
    expect(computeLogoOpticalStyle(null, { aspectRatio: 3 })).toEqual({
      heightEm: DEFAULT_LOGO_HEIGHT_EM,
      offsetYEm: 0,
      isWhiteBg: false,
    });
  });
});

describe('measureLogoElement', () => {
  function mockCanvas(getImageDataImpl) {
    const drawImage = vi.fn();
    const getImageData = vi.fn(getImageDataImpl);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
      getImageData,
    });
    return { drawImage, getImageData };
  }

  test('measures same-origin image pixels and caches successful measurements', async () => {
    const buffer = makeImageBuffer(180, 50, {
      bg: [255, 255, 255, 255],
      rects: [{ x0: 10, y0: 20, x1: 170, y1: 45, color: [20, 30, 70, 255] }],
    });
    const { getImageData } = mockCanvas(() => ({ data: buffer }));

    const img = { naturalWidth: 180, naturalHeight: 50 };
    const first = await measureLogoElement(img, '/img/provide-logo.png');
    const second = await measureLogoElement(img, '/img/provide-logo.png');

    expect(first.isWhiteBg).toBe(true);
    expect(first.offsetYEm).toBeLessThan(-0.1);
    expect(second).toEqual(first);
    expect(getImageData).toHaveBeenCalledTimes(1);
  });

  test('returns fallback without caching when image has zero dimensions or canvas 2d context is unavailable', async () => {
    const zeroImg = { naturalWidth: 0, naturalHeight: 0 };
    const zeroResult = await measureLogoElement(zeroImg, '/img/late-logo.png');
    expect(zeroResult).toEqual({ heightEm: DEFAULT_LOGO_HEIGHT_EM, offsetYEm: 0, isWhiteBg: false });

    // Unavailable 2D context returns fallback without caching
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValueOnce(null);
    const loadedImg = { naturalWidth: 180, naturalHeight: 50 };
    const noCtxResult = await measureLogoElement(loadedImg, '/img/late-logo.png');
    expect(noCtxResult).toEqual({ heightEm: DEFAULT_LOGO_HEIGHT_EM, offsetYEm: 0, isWhiteBg: false });

    // Subsequent call succeeds because earlier failures were not cached
    const buffer = makeImageBuffer(180, 50, {
      rects: [{ x0: 10, y0: 25, x1: 170, y1: 48, color: [20, 30, 70, 255] }],
    });
    mockCanvas(() => ({ data: buffer }));
    const measured = await measureLogoElement(loadedImg, '/img/late-logo.png');
    expect(measured.offsetYEm).toBeLessThan(-0.1);
  });

  test('recovers from CORS canvas taint using cache-reloaded fetch + object URL and revokes object URL', async () => {
    const buffer = makeImageBuffer(180, 50, {
      rects: [{ x0: 10, y0: 28, x1: 170, y1: 49, color: [36, 36, 34, 255] }],
    });
    let calls = 0;
    mockCanvas(() => {
      calls += 1;
      if (calls === 1) {
        const err = new Error('The canvas has been tainted by cross-origin data.');
        err.name = 'SecurityError';
        throw err;
      }
      return { data: buffer };
    });

    const fetchMock = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['fake']) }));
    const createObjectURL = vi.fn(() => 'blob:probe-1');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    class FakeImage {
      constructor() {
        this.naturalWidth = 180;
        this.naturalHeight = 50;
      }
      set src(value) {
        this._src = value;
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);

    const img = { naturalWidth: 180, naturalHeight: 50 };
    const result = await measureLogoElement(img, 'https://cms.example.test/uploads/sparccle.svg');

    expect(fetchMock).toHaveBeenCalledWith('https://cms.example.test/uploads/sparccle.svg', {
      mode: 'cors',
      cache: 'reload',
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:probe-1');
    expect(result.offsetYEm).toBeLessThan(-0.2);

    // Cached after successful probe
    const cached = await measureLogoElement(img, 'https://cms.example.test/uploads/sparccle.svg');
    expect(cached).toEqual(result);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('does not probe on non-SecurityError same-origin failures and does not cache failed CORS probes', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false }));
    vi.stubGlobal('fetch', fetchMock);
    URL.createObjectURL = vi.fn(() => 'blob:unused');
    URL.revokeObjectURL = vi.fn();

    // Same-origin non-security error should NOT trigger fetch probe
    mockCanvas(() => {
      throw new Error('Unexpected canvas failure');
    });
    const img = { naturalWidth: 180, naturalHeight: 50 };
    const sameOriginFallback = await measureLogoElement(img, '/img/local-logo.png');
    expect(sameOriginFallback).toEqual({ heightEm: DEFAULT_LOGO_HEIGHT_EM, offsetYEm: 0, isWhiteBg: false });
    expect(fetchMock).not.toHaveBeenCalled();

    // Failed CORS probe should not be cached permanently
    mockCanvas(() => {
      const err = new Error('Tainted canvas');
      err.name = 'SecurityError';
      throw err;
    });
    const corsFallback = await measureLogoElement(img, 'https://cms.example.test/uploads/blocked.png');
    expect(corsFallback).toEqual({ heightEm: DEFAULT_LOGO_HEIGHT_EM, offsetYEm: 0, isWhiteBg: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await measureLogoElement(img, 'https://cms.example.test/uploads/blocked.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
