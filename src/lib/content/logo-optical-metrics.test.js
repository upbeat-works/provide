import { describe, expect, test } from 'vitest';
import { analyzeLogoPixels, computeLogoOpticalStyle, DEFAULT_LOGO_HEIGHT_EM, MAX_WIDTH_EM } from './logo-optical-metrics.js';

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
    expect(metrics.bandTop).toBeCloseTo(18 / 50, 2);
    expect(metrics.bandBottom).toBeCloseTo(45 / 50, 2);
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
    expect(metrics.bandTop).toBeCloseTo(28 / 50, 2);
    expect(metrics.bandBottom).toBeCloseTo(49 / 50, 2);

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
