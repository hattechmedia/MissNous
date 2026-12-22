const GENERIC_IMAGE_NAME_RE =
  /^(img|image|photo|pic|picture|download|untitled|unnamed|blob|gpt|screenshot|screen[\s_-]*shot|whatsapp[\s_-]*image)[\s_\-()0-9]*$/i;

const escapeHtmlAttr = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const decodeBasicEntities = (str = '') =>
  String(str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');

/**
 * Derives clean human-readable Alt text from an image filename or URL.
 */
function filenameToAltText(input = '', fallback = '') {
  if (!input || typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (!trimmed || trimmed.startsWith('data:')) return fallback;

  const noQuery = trimmed.split(/[?#]/)[0];
  const lastSegment = noQuery.split(/[\\/]/).pop() || '';
  let decoded = lastSegment;
  try {
    decoded = decodeURIComponent(lastSegment);
  } catch (e) {}

  const withoutExt = decoded
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/\s*\(\d+\)\s*$/, '');
  const spaced = withoutExt
    .replace(/[-_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!spaced || !/[a-z]/i.test(spaced) || GENERIC_IMAGE_NAME_RE.test(spaced)) {
    return fallback;
  }

  return /^[a-z]/.test(spaced)
    ? spaced.charAt(0).toUpperCase() + spaced.slice(1)
    : spaced;
}

const getAttr = (attrs, name) => {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(re);
  if (!m) return '';
  return decodeBasicEntities(m[1] ?? m[2] ?? m[3] ?? '').trim();
};

const stripTags = (html = '') =>
  decodeBasicEntities(String(html).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

const findNearestHeading = (html, offset, length) => {
  // Check next up to 700 chars (before next image) for a heading immediately following the image
  const afterRaw = html.slice(offset + length, offset + length + 800);
  const nextImgIdx = afterRaw.search(/<img\b/i);
  const afterWindow = nextImgIdx >= 0 ? afterRaw.slice(0, nextImgIdx) : afterRaw;
  const afterMatch = afterWindow.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (afterMatch) {
    const text = stripTags(afterMatch[1]);
    if (text) return text;
  }

  // Otherwise check preceding HTML for the latest heading
  const beforeRaw = html.slice(Math.max(0, offset - 2500), offset);
  const headingMatches = [...beforeRaw.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)];
  for (let i = headingMatches.length - 1; i >= 0; i--) {
    const text = stripTags(headingMatches[i][1]);
    if (text) return text;
  }
  return '';
};

/**
 * Ensures every <img> inside blog HTML content has a clean non-empty alt attribute.
 */
function enrichBlogImagesAlt(html = '', fallbackAlt = '') {
  if (!html || typeof html !== 'string' || !/<img\b/i.test(html)) return html;

  let imgIndex = 0;
  return html.replace(/<img\b([^>]*)>/gi, (fullMatch, attrs = '', offset) => {
    const currentIndex = imgIndex++;
    const existingAlt = getAttr(attrs, 'alt');
    if (existingAlt) {
      return fullMatch;
    }

    const fromAttr =
      getAttr(attrs, 'title') ||
      getAttr(attrs, 'aria-label') ||
      filenameToAltText(getAttr(attrs, 'data-filename')) ||
      filenameToAltText(getAttr(attrs, 'src'));

    let resolvedAlt = fromAttr;
    if (!resolvedAlt) {
      const nearestHeading = currentIndex === 0 ? '' : findNearestHeading(html, offset, fullMatch.length);
      resolvedAlt = nearestHeading || fallbackAlt || '';
    }

    if (!resolvedAlt) {
      return fullMatch;
    }

    const safeAlt = escapeHtmlAttr(resolvedAlt);
    if (/(?:^|\s)alt\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/i.test(attrs)) {
      const updatedAttrs = attrs.replace(
        /(^|\s)alt\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/i,
        `$1alt="${safeAlt}"`
      );
      return `<img${updatedAttrs}>`;
    }

    return `<img alt="${safeAlt}"${attrs}>`;
  });
}

function enrichBlogDocument(blog) {
  if (!blog || typeof blog !== 'object') return blog;
  const obj = typeof blog.toObject === 'function' ? blog.toObject() : { ...blog };
  const resolvedCoverAlt =
    (obj.coverImageAlt || '').trim() ||
    filenameToAltText(obj.coverImage) ||
    (obj.title || '').trim();

  if (resolvedCoverAlt && !(obj.coverImageAlt || '').trim()) {
    obj.coverImageAlt = resolvedCoverAlt;
  }

  if (typeof obj.content === 'string' && obj.content) {
    obj.content = enrichBlogImagesAlt(obj.content, resolvedCoverAlt);
  }
  return obj;
}

module.exports = {
  filenameToAltText,
  enrichBlogImagesAlt,
  enrichBlogDocument
};
