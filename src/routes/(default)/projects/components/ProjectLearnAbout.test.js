// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as logoMetrics from '$lib/content/logo-optical-metrics.js';
import ProjectLearnAbout from './ProjectLearnAbout.svelte';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ProjectLearnAbout', () => {
  test('applies measured optical height, vertical offset, and white-matte blending inside a fixed-height slot', async () => {
    const spy = vi.spyOn(logoMetrics, 'measureLogoElement').mockResolvedValue({
      heightEm: 1.28,
      offsetYEm: -0.15,
      isWhiteBg: true,
    });

    render(ProjectLearnAbout, {
      props: {
        heading: 'Learn about',
        logoSrc: '/img/provide-logo.png',
        logoAlt: 'PROVIDE',
        intro: { html: '<p>PROVIDE overview</p>', link: null },
      },
    });

    const img = screen.getByRole('img', { name: 'PROVIDE' });
    expect(img.parentElement.className).toContain('h-[1.3em]');
    expect(img.parentElement.className).toContain('overflow-visible');

    await fireEvent.load(img);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(img, '/img/provide-logo.png');
      expect(img.getAttribute('style')).toContain('height: 1.28em');
      expect(img.getAttribute('style')).toContain('translateY(-0.15em)');
      expect(img.className).toContain('mix-blend-multiply');
    });
  });

  test('does not measure stale previous image before DOM commit when logoSrc changes', async () => {
    const spy = vi
      .spyOn(logoMetrics, 'measureLogoElement')
      .mockResolvedValueOnce({ heightEm: 1.51, offsetYEm: -0.41, isWhiteBg: false })
      .mockResolvedValueOnce({ heightEm: 1.6, offsetYEm: 0, isWhiteBg: false });

    const { rerender } = render(ProjectLearnAbout, {
      props: {
        heading: 'Learn about',
        logoSrc: 'https://cms.example.test/uploads/sparccle_logo.svg',
        logoAlt: 'SPARCCLE',
        intro: { html: '<p>SPARCCLE overview</p>', link: null },
      },
    });

    const img = screen.getByRole('img', { name: 'SPARCCLE' });
    // Simulate logo A already loaded in browser (`complete === true`, `naturalWidth > 0`, `currentSrc === A`)
    Object.defineProperty(img, 'complete', { value: true, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: 183, configurable: true });
    Object.defineProperty(img, 'currentSrc', {
      value: 'https://cms.example.test/uploads/sparccle_logo.svg',
      configurable: true,
      writable: true,
    });

    await fireEvent.load(img);
    await waitFor(() => {
      expect(img.getAttribute('style')).toContain('height: 1.51em');
    });

    // Switch prop to logo B while `currentSrc` still holds logo A (before browser finishes loading B)
    await rerender({
      heading: 'Learn about',
      logoSrc: 'https://cms.example.test/uploads/rescue_logo.svg',
      logoAlt: 'RESCUE',
      intro: { html: '<p>RESCUE overview</p>', link: null },
    });

    // Must NOT have measured logo A under logo B's key
    expect(spy).toHaveBeenCalledTimes(1);

    // Now simulate browser completing load of logo B
    img.currentSrc = 'https://cms.example.test/uploads/rescue_logo.svg';
    await fireEvent.load(img);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenLastCalledWith(img, 'https://cms.example.test/uploads/rescue_logo.svg');
      expect(img.getAttribute('style')).toContain('height: 1.6em');
      expect(img.getAttribute('style')).toContain('translateY(0em)');
    });
  });

  test('suppresses upward translateY when the logo wraps onto a second line on narrow screens', async () => {
    vi.spyOn(logoMetrics, 'measureLogoElement').mockResolvedValue({
      heightEm: 1.51,
      offsetYEm: -0.41,
      isWhiteBg: false,
    });

    render(ProjectLearnAbout, {
      props: {
        heading: 'Learn about',
        logoSrc: '/img/projects/sparccle-logo.svg',
        logoAlt: 'SPARCCLE',
        intro: { html: '<p>SPARCCLE overview</p>', link: null },
      },
    });

    const headingText = screen.getByText('Learn about');
    const img = screen.getByRole('img', { name: 'SPARCCLE' });
    const slot = img.parentElement;

    Object.defineProperty(headingText, 'offsetTop', { value: 0, configurable: true });
    Object.defineProperty(slot, 'offsetTop', { value: 48, configurable: true });

    await fireEvent.load(img);

    await waitFor(() => {
      expect(img.getAttribute('style')).toContain('height: 1.51em');
      expect(img.getAttribute('style')).toContain('translateY(0em)');
    });
  });

  test('hides section completely when both intro and highlights are absent', () => {
    const { container } = render(ProjectLearnAbout, {
      props: {
        heading: 'Learn about',
        logoSrc: '/img/provide-logo.png',
        logoAlt: 'PROVIDE',
        intro: null,
        highlights: null,
      },
    });

    expect(container.querySelector('section')).toBeNull();
  });
});
