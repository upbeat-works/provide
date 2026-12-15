// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { computePageOffsets, getActivePageIndex, getCardsPerView, getNavigationState } from './carousel-math.js';
import CaseStudiesCarousel from './CaseStudiesCarousel.svelte';

function makeStudies(count) {
  return Array.from({ length: count }, (_, i) => ({
    city: { uid: `city-${i + 1}`, label: `City ${i + 1}` },
    category: 'Adaptation',
    abstract: `Summary ${i + 1}`,
    imageUrl: `/img/projects/case-study-nassau.jpg`,
    href: `/case-studies/city-${i + 1}`,
    preserveTitleCase: true,
  }));
}

function mockCarouselLayout(container, { viewportWidth = 1400, clientWidth = 1224, cardWidth = 392, gap = 24 } = {}) {
  Object.defineProperty(window, 'innerWidth', { value: viewportWidth, configurable: true, writable: true });

  const scroller = container.querySelector('[class*="overflow-x-auto"]');
  const cards = Array.from(scroller.children);
  const step = cardWidth + gap;
  const scrollWidth = cards.length > 0 ? cards.length * cardWidth + (cards.length - 1) * gap : 0;

  let currentScrollLeft = 0;

  Object.defineProperty(scroller, 'clientWidth', { get: () => clientWidth, configurable: true });
  Object.defineProperty(scroller, 'scrollWidth', { get: () => scrollWidth, configurable: true });
  Object.defineProperty(scroller, 'scrollLeft', {
    get: () => currentScrollLeft,
    set: (val) => {
      const max = Math.max(0, scrollWidth - clientWidth);
      currentScrollLeft = Math.max(0, Math.min(max, val));
    },
    configurable: true,
  });

  scroller.scrollTo = vi.fn(({ left }) => {
    scroller.scrollLeft = left;
    scroller.dispatchEvent(new Event('scroll'));
  });

  cards.forEach((card, index) => {
    Object.defineProperty(card, 'offsetLeft', { get: () => index * step, configurable: true });
  });

  return { scroller, maxScroll: Math.max(0, scrollWidth - clientWidth), step };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('carousel-math', () => {
  test('resolves responsive cards per view breakpoints', () => {
    expect(getCardsPerView(390)).toBe(1);
    expect(getCardsPerView(767)).toBe(1);
    expect(getCardsPerView(768)).toBe(2);
    expect(getCardsPerView(1023)).toBe(2);
    expect(getCardsPerView(1024)).toBe(3);
    expect(getCardsPerView(1400)).toBe(3);
  });

  test('returns a single page when all cards fit in viewport', () => {
    expect(computePageOffsets([0, 416, 832], 0, 3)).toEqual([0]);
    expect(getNavigationState(0, [0], 0)).toEqual({
      totalPages: 1,
      currentIndex: 0,
      canGoPrev: false,
      canGoNext: false,
    });
  });

  test('handles non-multiple card counts (4 and 7 cards at 3 per view) with accurate end states', () => {
    // 4 cards at 3/view -> maxScroll = 1 card step (416)
    const offsets4 = computePageOffsets([0, 416, 832, 1248], 416, 3);
    expect(offsets4).toEqual([0, 416]);
    expect(getNavigationState(0, offsets4, 416)).toEqual({ totalPages: 2, currentIndex: 0, canGoPrev: false, canGoNext: true });
    expect(getNavigationState(416, offsets4, 416)).toEqual({ totalPages: 2, currentIndex: 1, canGoPrev: true, canGoNext: false });

    // 7 cards at 3/view -> 3 pages [0, 1248, 1664]; at maxScroll (1664), 3rd dot is active and Next is disabled
    const offsets7 = computePageOffsets([0, 416, 832, 1248, 1664, 2080, 2496], 1664, 3);
    expect(offsets7).toEqual([0, 1248, 1664]);
    expect(getActivePageIndex(0, offsets7, 1664)).toBe(0);
    expect(getActivePageIndex(1248, offsets7, 1664)).toBe(1);
    expect(getActivePageIndex(1664, offsets7, 1664)).toBe(2);
    expect(getNavigationState(1664, offsets7, 1664)).toEqual({ totalPages: 3, currentIndex: 2, canGoPrev: true, canGoNext: false });
  });
});

describe('CaseStudiesCarousel component', () => {
  test('hides pagination controls when there is nothing to scroll (3 cards on desktop)', async () => {
    const { container } = render(CaseStudiesCarousel, { caseStudies: makeStudies(3) });
    mockCarouselLayout(container, { viewportWidth: 1400, clientWidth: 1224, cardWidth: 392, gap: 24 });
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => {
      expect(screen.queryByRole('navigation', { name: 'Case studies pagination' })).toBeNull();
    });
  });

  test('disables end arrows, syncs dots on arrow clicks, dot clicks, and swipe/scroll (7 cards on desktop)', async () => {
    const { container } = render(CaseStudiesCarousel, { caseStudies: makeStudies(7) });
    const { scroller, maxScroll } = mockCarouselLayout(container, { viewportWidth: 1400, clientWidth: 1224, cardWidth: 392, gap: 24 });
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: 'Case studies pagination' })).toBeTruthy();
    });

    const prev = screen.getByRole('button', { name: 'Previous case studies' });
    const next = screen.getByRole('button', { name: 'Next case studies' });
    const dot1 = screen.getByRole('button', { name: 'Go to page 1 of 3' });
    const dot2 = screen.getByRole('button', { name: 'Go to page 2 of 3' });
    const dot3 = screen.getByRole('button', { name: 'Go to page 3 of 3' });

    // Start state: dot 1 active, prev disabled, next enabled
    expect(prev.disabled).toBe(true);
    expect(prev.getAttribute('aria-disabled')).toBe('true');
    expect(next.disabled).toBe(false);
    expect(dot1.getAttribute('aria-current')).toBe('true');
    expect(dot2.getAttribute('aria-current')).toBeNull();
    expect(dot3.getAttribute('aria-current')).toBeNull();

    // Step 1 -> page 2 (offset 1248)
    await fireEvent.click(next);
    expect(scroller.scrollLeft).toBe(1248);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(false);
    expect(dot2.getAttribute('aria-current')).toBe('true');

    // Step 2 -> page 3 (maxScroll 1664): dot 3 active, next disabled!
    await fireEvent.click(next);
    expect(scroller.scrollLeft).toBe(maxScroll);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(dot3.getAttribute('aria-current')).toBe('true');
    expect(dot2.getAttribute('aria-current')).toBeNull();

    // Dot click back to page 1
    await fireEvent.click(dot1);
    expect(scroller.scrollLeft).toBe(0);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(dot1.getAttribute('aria-current')).toBe('true');

    // Manual swipe/drag to the end updates dot 3 and disables next
    scroller.scrollLeft = maxScroll;
    await fireEvent.scroll(scroller);
    expect(dot3.getAttribute('aria-current')).toBe('true');
    expect(next.disabled).toBe(true);
    expect(prev.disabled).toBe(false);

    // Arrow key navigation on dot buttons
    await fireEvent.keyDown(dot3, { key: 'Home' });
    expect(scroller.scrollLeft).toBe(0);
    expect(dot1.getAttribute('aria-current')).toBe('true');

    await fireEvent.keyDown(dot1, { key: 'ArrowRight' });
    expect(scroller.scrollLeft).toBe(1248);
    expect(dot2.getAttribute('aria-current')).toBe('true');
  });

  test('updates dot count and syncs state when resizing between desktop and mobile', async () => {
    const { container } = render(CaseStudiesCarousel, { caseStudies: makeStudies(3) });
    mockCarouselLayout(container, { viewportWidth: 1400, clientWidth: 1224, cardWidth: 392, gap: 24 });
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => {
      expect(screen.queryByRole('navigation', { name: 'Case studies pagination' })).toBeNull();
    });

    // Resize to mobile 390px (1 card per view -> 3 pages)
    mockCarouselLayout(container, { viewportWidth: 390, clientWidth: 342, cardWidth: 342, gap: 24 });
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Go to page 1 of 3' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Go to page 3 of 3' })).toBeTruthy();
    });

    const next = screen.getByRole('button', { name: 'Next case studies' });
    await fireEvent.click(next);
    await fireEvent.click(next);
    expect(screen.getByRole('button', { name: 'Go to page 3 of 3' }).getAttribute('aria-current')).toBe('true');
    expect(next.disabled).toBe(true);
  });
});
