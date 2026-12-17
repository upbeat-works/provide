const EDGE_TOLERANCE_PX = 2;

export function getCardsPerView(viewportWidth) {
  if (!Number.isFinite(viewportWidth)) return 3;
  if (viewportWidth < 768) return 1;
  if (viewportWidth < 1024) return 2;
  return 3;
}

/**
 * Compute strictly increasing scrollLeft offsets for whole-page carousel steps
 * from actual card DOM offsets and container maxScroll.
 *
 * Returns `[0]` when all cards fit in the viewport (`maxScroll <= 2px` or
 * `cardOffsets.length <= cardsPerView`), signalling that pagination controls
 * should stay hidden.
 */
export function computePageOffsets(cardOffsets, maxScroll, cardsPerView) {
  const safeMaxScroll = Math.max(0, Math.round(Number.isFinite(maxScroll) ? maxScroll : 0));
  const safePerView = Math.max(1, Math.floor(Number.isFinite(cardsPerView) ? cardsPerView : 1));

  if (!Array.isArray(cardOffsets) || cardOffsets.length <= safePerView || safeMaxScroll <= EDGE_TOLERANCE_PX) {
    return [0];
  }

  const totalPages = Math.ceil(cardOffsets.length / safePerView);
  const baseOffset = Number.isFinite(cardOffsets[0]) ? cardOffsets[0] : 0;
  const offsets = [];

  for (let page = 0; page < totalPages; page++) {
    let target;
    if (page === 0) {
      target = 0;
    } else if (page === totalPages - 1) {
      target = safeMaxScroll;
    } else {
      const cardIndex = Math.min(page * safePerView, cardOffsets.length - 1);
      const raw = (Number.isFinite(cardOffsets[cardIndex]) ? cardOffsets[cardIndex] : 0) - baseOffset;
      target = Math.max(0, Math.min(safeMaxScroll, Math.round(raw)));
    }

    const prev = offsets[offsets.length - 1];
    if (prev === undefined || target - prev > EDGE_TOLERANCE_PX) {
      offsets.push(target);
    } else if (page === totalPages - 1 && offsets.length > 0) {
      offsets[offsets.length - 1] = safeMaxScroll;
    }
  }

  return offsets.length ? offsets : [0];
}

/**
 * Resolve the active page index for a given scrollLeft, snapping cleanly to
 * the first and last pages when at either scrollable boundary.
 */
export function getActivePageIndex(scrollLeft, pageOffsets, maxScroll, edgeTolerance = EDGE_TOLERANCE_PX) {
  if (!Array.isArray(pageOffsets) || pageOffsets.length <= 1) return 0;

  const safeScroll = Math.max(0, Number.isFinite(scrollLeft) ? scrollLeft : 0);
  const safeMax = Math.max(0, Number.isFinite(maxScroll) ? maxScroll : pageOffsets[pageOffsets.length - 1]);

  if (safeScroll <= edgeTolerance) return 0;
  if (safeScroll >= safeMax - edgeTolerance) return pageOffsets.length - 1;

  let bestIndex = 0;
  let bestDistance = Math.abs(pageOffsets[0] - safeScroll);

  for (let i = 1; i < pageOffsets.length; i++) {
    const distance = Math.abs(pageOffsets[i] - safeScroll);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Derive complete carousel pagination state from live scroll metrics.
 */
export function getNavigationState(scrollLeft, pageOffsets, maxScroll, edgeTolerance = EDGE_TOLERANCE_PX) {
  const safeOffsets = Array.isArray(pageOffsets) && pageOffsets.length ? pageOffsets : [0];
  const safeMax = Math.max(0, Number.isFinite(maxScroll) ? maxScroll : safeOffsets[safeOffsets.length - 1]);
  const safeScroll = Math.max(0, Number.isFinite(scrollLeft) ? scrollLeft : 0);
  const totalPages = safeOffsets.length;
  const currentIndex = getActivePageIndex(safeScroll, safeOffsets, safeMax, edgeTolerance);

  return {
    totalPages,
    currentIndex,
    canGoPrev: totalPages > 1 && currentIndex > 0 && safeScroll > edgeTolerance,
    canGoNext: totalPages > 1 && currentIndex < totalPages - 1 && safeScroll < safeMax - edgeTolerance,
  };
}
