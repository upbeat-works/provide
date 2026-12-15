const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

function isSafeRootRelativePath(value) {
  return value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\');
}

/**
 * Return true when `value` uses an explicit `http:` or `https:` URL scheme.
 */
export function isExternalHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed) || !/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Allow only explicit http(s) URLs, safe root-relative paths (rejecting `//` and `/\`),
 * or optional `#fragment` anchors. Rejects `javascript:`, `data:`, `vbscript:`, etc.
 */
export function sanitizeUrl(value, { allowHash = true } = {}) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return '';
  if (isSafeRootRelativePath(trimmed)) return trimmed;
  if (allowHash && trimmed.startsWith('#')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Resolve a CMS media URL or static asset path to a safe `http(s):` URL or root-relative path.
 */
export function resolveMediaUrl(url, cmsUrl) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
      return null;
    }
  }

  if (typeof cmsUrl === 'string' && cmsUrl.trim()) {
    try {
      const parsed = new URL(trimmed, cmsUrl.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
      return null;
    }
  }

  return isSafeRootRelativePath(trimmed) ? trimmed : null;
}

/**
 * Return `target="_blank"` and `rel="noopener noreferrer"` only for external `http(s)` URLs.
 */
export function externalLinkAttrs(href) {
  return isExternalHttpUrl(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
}
