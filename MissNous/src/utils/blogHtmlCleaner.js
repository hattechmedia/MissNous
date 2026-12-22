/**
 * Normalizes blog HTML (especially rich content pasted from Google Docs or MS Word)
 * so headings, paragraphs, lists, and images render with clean spacing and brand typography.
 */
const BLOCK_TAGS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIALOG', 'DIV',
  'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2',
  'H3', 'H4', 'H5', 'H6', 'HEADER', 'HGROUP', 'HR', 'LI', 'MAIN', 'NAV', 'OL',
  'P', 'PRE', 'SECTION', 'TABLE', 'UL'
]);

const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

const GENERIC_IMAGE_NAME_RE =
  /^(img|image|photo|pic|picture|download|untitled|unnamed|blob|gpt|screenshot|screen[\s_-]*shot|whatsapp[\s_-]*image)[\s_\-()0-9]*$/i;

/**
 * Derives clean human-readable Alt text from an image filename or URL.
 */
export function filenameToAltText(input = '', fallback = '', { preserveAnyName = false } = {}) {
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

  if (!spaced) return fallback;

  if (preserveAnyName) {
    if (/^(blob|unnamed)$/i.test(spaced) || !/[a-z0-9]/i.test(spaced)) {
      return fallback;
    }
  } else if (!/[a-z]/i.test(spaced) || GENERIC_IMAGE_NAME_RE.test(spaced)) {
    return fallback;
  }

  return /^[a-z]/.test(spaced)
    ? spaced.charAt(0).toUpperCase() + spaced.slice(1)
    : spaced;
}

const findNearestHeadingText = (el, root) => {
  let anchor = el;
  while (anchor && anchor.parentElement && anchor.parentElement !== root && anchor.parentElement.tagName === 'P') {
    anchor = anchor.parentElement;
  }
  let next = anchor?.nextElementSibling;
  for (let i = 0; i < 3 && next; i++, next = next.nextElementSibling) {
    if (HEADING_TAGS.has(next.tagName)) {
      const txt = (next.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    }
    const innerH = next.querySelector?.('h1, h2, h3, h4, h5, h6');
    if (innerH) {
      const txt = (innerH.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    }
  }
  let prev = anchor?.previousElementSibling;
  for (let i = 0; i < 4 && prev; i++, prev = prev.previousElementSibling) {
    if (HEADING_TAGS.has(prev.tagName)) {
      const txt = (prev.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) return txt;
    }
  }
  return '';
};

const DEFAULT_PASTED_FONT_SIZES = new Set([
  '10pt', '10.5pt', '11pt', '11.5pt', '12pt',
  '13px', '13.3333px', '14px', '14.6667px', '14.67px', '15px', '16px',
  '19.2px', '1.2rem'
]);

const hasVisibleContent = (el) => {
  if (!el) return false;
  if (el.querySelector('img, video, iframe, svg, hr, table')) return true;
  const text = (el.textContent || '').replace(/[\u00A0\u200B\s]+/g, '');
  return text.length > 0;
};

const unwrapElement = (el) => {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
};

const cleanElementStyles = (el) => {
  if (el.hasAttribute('dir')) el.removeAttribute('dir');
  if (el.id && el.id.startsWith('docs-internal-guid-')) el.removeAttribute('id');

  if (!el.hasAttribute('style')) return;

  const isHeading = HEADING_TAGS.has(el.tagName) || Boolean(el.closest('h1,h2,h3,h4,h5,h6'));
  const style = el.style;

  // Preserve bold/italic/underline semantics before stripping span bloat
  const weight = style.fontWeight;
  const isBold = weight === '700' || weight === 'bold' || weight === '800' || weight === '900';
  const isItalic = style.fontStyle === 'italic';
  const isUnderline = (style.textDecoration || style.textDecorationLine || '').includes('underline');

  // Remove pasted formatting bloat
  style.removeProperty('font-family');
  style.removeProperty('line-height');
  style.removeProperty('margin-top');
  style.removeProperty('margin-bottom');
  style.removeProperty('margin-left');
  style.removeProperty('margin-right');
  style.removeProperty('padding-top');
  style.removeProperty('padding-bottom');
  style.removeProperty('font-variant');
  style.removeProperty('font-variant-numeric');
  style.removeProperty('font-variant-east-asian');
  style.removeProperty('font-variant-alternates');
  style.removeProperty('font-variant-position');
  style.removeProperty('vertical-align');
  style.removeProperty('white-space');
  style.removeProperty('text-decoration-skip-ink');

  const bg = (style.backgroundColor || '').trim().toLowerCase();
  if (bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' || bg === 'rgb(255, 255, 255)' || bg === '#ffffff') {
    style.removeProperty('background-color');
  }

  const color = (style.color || '').trim().toLowerCase();
  if (color === 'rgb(0, 0, 0)' || color === '#000000' || color === 'black' || color === '#000') {
    style.removeProperty('color');
  }

  const rawFontSize = (style.fontSize || '').trim().toLowerCase().replace(/\s+/g, '');
  if (isHeading || DEFAULT_PASTED_FONT_SIZES.has(rawFontSize)) {
    style.removeProperty('font-size');
  }

  // Strip font-weight: 400 / normal that Google Docs adds everywhere
  if (weight === '400' || weight === 'normal' || isHeading) {
    style.removeProperty('font-weight');
  }

  if (el.tagName === 'SPAN') {
    if (isBold && !isHeading && !el.closest('b, strong')) {
      style.removeProperty('font-weight');
      const strong = el.ownerDocument.createElement('strong');
      while (el.firstChild) strong.appendChild(el.firstChild);
      el.appendChild(strong);
    }
    if (isItalic && !el.closest('i, em')) {
      style.removeProperty('font-style');
      const em = el.ownerDocument.createElement('em');
      while (el.firstChild) em.appendChild(el.firstChild);
      el.appendChild(em);
    }
    if (isUnderline && !el.closest('u')) {
      style.removeProperty('text-decoration');
      style.removeProperty('text-decoration-line');
      const u = el.ownerDocument.createElement('u');
      while (el.firstChild) u.appendChild(el.firstChild);
      el.appendChild(u);
    }
  }

  if (!el.getAttribute('style') || !el.getAttribute('style').trim()) {
    el.removeAttribute('style');
  }
};

export function cleanBlogHtml(rawHtml = '', options = {}) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') return rawHtml;

  const doc = new DOMParser().parseFromString(`<div id="__blog_root__">${rawHtml}</div>`, 'text/html');
  const root = doc.getElementById('__blog_root__');
  if (!root) return rawHtml;

  // 1. Clean attributes/styles on all elements
  const allEls = Array.from(root.querySelectorAll('*'));
  allEls.forEach(cleanElementStyles);

  // 2. Fix invalid nesting: headings wrapped inside <p>, or <img> alone inside heading tags
  Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')).forEach((h) => {
    const imgs = h.querySelectorAll('img');
    const textOnly = (h.textContent || '').replace(/[\u00A0\u200B\s]+/g, '');
    if (imgs.length > 0 && !textOnly) {
      unwrapElement(h);
      return;
    }
    if (h.parentElement && h.parentElement.tagName === 'P') {
      const p = h.parentElement;
      const parent = p.parentNode;
      if (parent) {
        // Move heading before p cleanly, and keep remaining trailing text inside p
        parent.insertBefore(h, p);
        if (!hasVisibleContent(p)) {
          p.remove();
        }
      }
    }
  });

  // 3. Unwrap pointless attribute-less <span> elements (inner-most first)
  Array.from(root.querySelectorAll('span')).reverse().forEach((span) => {
    if (span.attributes.length === 0) {
      unwrapElement(span);
    }
  });

  // 4. Unwrap container <div>s that hold block elements, convert text-only <div>s to <p>
  Array.from(root.querySelectorAll('div')).reverse().forEach((div) => {
    const hasBlockChild = Array.from(div.children).some((c) => BLOCK_TAGS.has(c.tagName));
    if (hasBlockChild) {
      unwrapElement(div);
    } else if (hasVisibleContent(div)) {
      const p = doc.createElement('p');
      if (div.getAttribute('style')) p.setAttribute('style', div.getAttribute('style'));
      while (div.firstChild) p.appendChild(div.firstChild);
      div.replaceWith(p);
    } else {
      div.remove();
    }
  });

  // 5. Unwrap <p> directly inside <li> (common Google Docs list bloat)
  Array.from(root.querySelectorAll('li > p')).forEach((p) => {
    if (p.parentElement && p.parentElement.children.length === 1) {
      unwrapElement(p);
    }
  });

  // 6. Remove empty spacer blocks (<p><br></p>, empty <p>, empty headings) and stray leading/trailing <br>
  Array.from(root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote')).forEach((block) => {
    while (block.firstChild && block.firstChild.tagName === 'BR') {
      block.firstChild.remove();
    }
    while (block.lastChild && block.lastChild.tagName === 'BR') {
      block.lastChild.remove();
    }
    if (!hasVisibleContent(block)) {
      block.remove();
      return;
    }
    // Unwrap <p> wrappers that contain only a single image so spacing stays consistent
    if (block.tagName === 'P') {
      const imgs = block.querySelectorAll('img');
      const textOnly = (block.textContent || '').replace(/[\u00A0\u200B\s]+/g, '');
      if (imgs.length === 1 && !textOnly) {
        unwrapElement(block);
      }
    }
  });

  // Remove stray root <br> or empty whitespace nodes between blocks
  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType === 1 && node.tagName === 'BR') {
      node.remove();
    } else if (node.nodeType === 3 && !node.textContent.trim()) {
      node.remove();
    }
  });

  // Wrap stray top-level text/inline sequences into <p> tags for consistent spacing
  let inlineBuffer = [];
  const flushBuffer = (beforeNode) => {
    while (inlineBuffer.length && inlineBuffer[0].tagName === 'BR') inlineBuffer.shift();
    while (inlineBuffer.length && inlineBuffer[inlineBuffer.length - 1].tagName === 'BR') inlineBuffer.pop();
    const hasMeaningful = inlineBuffer.some((n) => {
      if (n.nodeType === 3) return n.textContent.replace(/[\u00A0\u200B\s]+/g, '').length > 0;
      return n.tagName !== 'IMG' && hasVisibleContent(n);
    });
    if (hasMeaningful) {
      const p = doc.createElement('p');
      root.insertBefore(p, beforeNode);
      inlineBuffer.forEach((n) => p.appendChild(n));
    }
    inlineBuffer = [];
  };

  Array.from(root.childNodes).forEach((child) => {
    const isBlockOrImg =
      child.nodeType === 1 && (BLOCK_TAGS.has(child.tagName) || child.tagName === 'IMG');
    if (isBlockOrImg) {
      flushBuffer(child);
    } else {
      inlineBuffer.push(child);
    }
  });
  flushBuffer(null);

  // 7. Ensure inline images preserve or derive clean Alt text from filename / context
  const { fallbackAlt = '', autoFillMissingAlt = false } = options || {};
  Array.from(root.querySelectorAll('img')).forEach((img, index) => {
    const currentAlt = (img.getAttribute('alt') || '').trim();
    if (currentAlt) return;

    const attrFallback = (img.getAttribute('title') || img.getAttribute('aria-label') || '').trim();
    if (attrFallback) {
      img.setAttribute('alt', attrFallback);
      return;
    }

    const fromFilenameAttr = filenameToAltText(img.getAttribute('data-filename') || '');
    if (fromFilenameAttr) {
      img.setAttribute('alt', fromFilenameAttr);
      return;
    }

    const fromSrc = filenameToAltText(img.getAttribute('src') || '');
    if (fromSrc) {
      img.setAttribute('alt', fromSrc);
      return;
    }

    if (autoFillMissingAlt) {
      const nearestHeading = index === 0 ? '' : findNearestHeadingText(img, root);
      const resolvedFallback = nearestHeading || fallbackAlt || '';
      if (resolvedFallback) {
        img.setAttribute('alt', resolvedFallback);
      }
    }
  });

  return root.innerHTML.trim();
}

export default cleanBlogHtml;
