/** @template T @typedef {{ status: 'ready', data: T } | { status: 'unavailable' }} ContentBlock */

/**
 * @template T
 * @param {string} name
 * @param {() => T | Promise<T>} load
 * @returns {Promise<ContentBlock<T>>}
 */
export async function loadContentBlock(name, load) {
  try {
    return { status: 'ready', data: await load() };
  } catch (reason) {
    if (reason?.name === 'AbortError') throw reason;
    console.warn('Content block unavailable', { block: name, status: reason?.status, errorType: reason?.name });
    return { status: 'unavailable' };
  }
}

export async function loadContentValue(name, load, fallback) {
  const block = await loadContentBlock(name, load);
  if (block.status === 'unavailable') return fallback;
  return block.data;
}
