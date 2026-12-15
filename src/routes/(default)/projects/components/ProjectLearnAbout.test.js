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
  test('applies measured optical height, vertical offset, and white-matte blending on load', async () => {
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
    await fireEvent.load(img);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(img, '/img/provide-logo.png');
      expect(img.getAttribute('style')).toContain('height: 1.28em');
      expect(img.getAttribute('style')).toContain('translateY(-0.15em)');
      expect(img.className).toContain('mix-blend-multiply');
    });
  });

  test('handles Strapi upload URLs and re-measures when logoSrc changes across projects', async () => {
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
    await fireEvent.load(img);

    await waitFor(() => {
      expect(img.getAttribute('style')).toContain('height: 1.51em');
      expect(img.getAttribute('style')).toContain('translateY(-0.41em)');
      expect(img.className).not.toContain('mix-blend-multiply');
    });

    await rerender({
      heading: 'Learn about',
      logoSrc: 'https://cms.example.test/uploads/rescue_logo.svg',
      logoAlt: 'RESCUE',
      intro: { html: '<p>RESCUE overview</p>', link: null },
    });
    await fireEvent.load(img);

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
      expect(img.getAttribute('style')).toContain('height: 1.6em');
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
