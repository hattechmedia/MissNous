import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SITE_DOMAIN = 'https://missnous.com';
const API_URL = process.env.VITE_API_URL
  ? `${process.env.VITE_API_URL.replace(/\/$/, '').replace(/\/api$/, '')}/api/blogs`
  : 'https://miss-nous-backend.vercel.app/api/blogs';

// Safe DNS fallback on Windows/local environments where OS DNS may refuse vercel.app
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {}

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escapeXml = (str = '') =>
  escapeHtml(str).replace(/'/g, '&apos;');

const stripTags = (html = '') =>
  String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const toIsoDate = (val) => {
  const d = new Date(val || Date.now());
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

/**
 * Strips inline base64 data URIs from prerendered HTML so crawler snapshots stay
 * small and fast while preserving full article text, headings, links, and alt text.
 */
const stripHeavyBase64ForPrerender = (html = '') =>
  String(html)
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/src="data:image\/[^"]+"/gi, 'data-prerender-img="true"')
    .replace(/src='data:image\/[^']+'/gi, 'data-prerender-img="true"');

async function fetchBlogs() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(API_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } finally {
    clearTimeout(timer);
  }
}

function replaceMeta(html, attr, key, content) {
  const re = new RegExp(`<meta\\s+[^>]*${attr}="${key}"[^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function buildBlogHtml(baseHtml, blog) {
  const slug = String(blog.slug || '').trim().toLowerCase();
  const canonicalUrl = `${SITE_DOMAIN}/blog/${slug}/`;
  const title = (blog.metaTitle && blog.metaTitle.trim()) || `${blog.title} | Miss Nous`;
  const description =
    (blog.metaDescription && blog.metaDescription.trim()) ||
    (blog.excerpt && blog.excerpt.trim()) ||
    stripTags(blog.content || '').slice(0, 158);
  const keywords = (blog.keywords || '').trim();
  const robots = (blog.robots || 'index, follow').trim();
  const isNoIndex = robots.toLowerCase().includes('noindex');
  const ogImage =
    blog.coverImage && !String(blog.coverImage).startsWith('data:')
      ? (String(blog.coverImage).startsWith('http') ? blog.coverImage : `${SITE_DOMAIN}${blog.coverImage}`)
      : `${SITE_DOMAIN}/logo-bg.png`;

  let html = baseHtml;

  // Title
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);

  // Description, keywords, robots
  html = replaceMeta(html, 'name', 'description', description);
  if (keywords) {
    html = replaceMeta(html, 'name', 'keywords', keywords);
  }
  html = replaceMeta(html, 'name', 'robots', robots);

  // Open Graph & Twitter
  html = replaceMeta(html, 'property', 'og:type', 'article');
  html = replaceMeta(html, 'property', 'og:url', canonicalUrl);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'property', 'og:image', ogImage);
  html = replaceMeta(html, 'name', 'twitter:url', canonicalUrl);
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = replaceMeta(html, 'name', 'twitter:image', ogImage);

  // Canonical (omit on noindex)
  html = html.replace(/<link\s+[^>]*rel="canonical"[^>]*>\s*/i, '');
  if (!isNoIndex) {
    html = html.replace(
      '</head>',
      `    <link id="canonical-tag" rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n  </head>`
    );
  }

  // JSON-LD BlogPosting
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description,
    image: ogImage,
    author: { '@type': 'Person', name: blog.author || 'Miss Nous Team' },
    publisher: {
      '@type': 'Organization',
      name: 'Miss Nous',
      logo: { '@type': 'ImageObject', url: `${SITE_DOMAIN}/logo-bg.png` }
    },
    datePublished: toIsoDate(blog.date || blog.createdAt),
    dateModified: toIsoDate(blog.updatedAt || blog.date || blog.createdAt),
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl }
  };
  const safeSchema = JSON.stringify(schema).replace(/</g, '\\u003c');
  html = html.replace(
    '</head>',
    `    <script id="schema-ld-json" type="application/ld+json">${safeSchema}</script>\n  </head>`
  );

  // Prerendered article body inside <div id="root"> for instant Googlebot crawlability
  const safeContent = stripHeavyBase64ForPrerender(blog.content || '');
  const articleMarkup = `<article class="min-h-screen bg-[#FDF2F5]" style="padding:120px 24px 64px;max-width:768px;margin:0 auto;">
      <a href="/blog/">Back to Articles</a>
      <h1>${escapeHtml(blog.title || '')}</h1>
      <p>${escapeHtml(blog.author || 'Miss Nous Team')}</p>
      ${blog.excerpt ? `<p>${escapeHtml(blog.excerpt)}</p>` : ''}
      <div class="blog-article-content">${safeContent}</div>
    </article>`;

  html = html.replace('<div id="root"></div>', `<div id="root">${articleMarkup}</div>`);
  return html;
}

function buildBlogIndexHtml(baseHtml, blogs) {
  const canonicalUrl = `${SITE_DOMAIN}/blog/`;
  const title = 'Intimate Wellness Blog & Botanical Care Guides | Miss Nous';
  const description =
    'Read expert tips, ingredient deep dives, and wellness advice on water-based lubricants, pH balance, and organic intimate care.';

  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = replaceMeta(html, 'name', 'description', description);
  html = replaceMeta(html, 'name', 'robots', 'index, follow');
  html = replaceMeta(html, 'property', 'og:url', canonicalUrl);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'name', 'twitter:url', canonicalUrl);
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = html.replace(
    /<link\s+[^>]*rel="canonical"[^>]*>/i,
    `<link id="canonical-tag" rel="canonical" href="${canonicalUrl}" />`
  );

  const linksHtml = blogs
    .filter((b) => b.slug)
    .map(
      (b) =>
        `<li><a href="/blog/${escapeHtml(b.slug)}/">${escapeHtml(b.title || b.slug)}</a>${
          b.excerpt ? `<p>${escapeHtml(b.excerpt)}</p>` : ''
        }</li>`
    )
    .join('\n');

  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"><main style="padding:120px 24px 64px;max-width:960px;margin:0 auto;"><h1>Stories of Wellness &amp; Care</h1><ul>${linksHtml}</ul></main></div>`
  );
  return html;
}

function buildBlogSitemapXml(blogs) {
  const indexable = blogs.filter(
    (b) => b.slug && !String(b.robots || '').toLowerCase().includes('noindex')
  );
  const latest = indexable[0]?.updatedAt || indexable[0]?.date || indexable[0]?.createdAt;
  const entries = [
    `  <url>\n    <loc>${SITE_DOMAIN}/blog/</loc>\n    <lastmod>${toIsoDate(latest)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
    ...indexable.map(
      (b) =>
        `  <url>\n    <loc>${SITE_DOMAIN}/blog/${escapeXml(b.slug)}/</loc>\n    <lastmod>${toIsoDate(b.updatedAt || b.date || b.createdAt)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`
    )
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

async function main() {
  const baseHtmlPath = path.join(DIST_DIR, 'index.html');
  const baseHtml = await fs.readFile(baseHtmlPath, 'utf8');

  let blogs = [];
  try {
    blogs = await fetchBlogs();
  } catch (err) {
    console.warn(`[prerender-blogs] Warning: could not fetch blogs from ${API_URL}: ${err.message}. Skipping prerender.`);
    return;
  }

  const published = blogs.filter((b) => b.status !== 'Draft' && b.slug);
  if (published.length === 0) {
    console.log('[prerender-blogs] No published blogs found.');
    return;
  }

  // Prerender /blog/ index
  const blogIndexDir = path.join(DIST_DIR, 'blog');
  await fs.mkdir(blogIndexDir, { recursive: true });
  await fs.writeFile(path.join(blogIndexDir, 'index.html'), buildBlogIndexHtml(baseHtml, published), 'utf8');

  // Prerender each /blog/<slug>/index.html
  for (const blog of published) {
    const slug = String(blog.slug).trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    if (!slug || slug.includes('..') || slug.includes('/')) continue;
    const outDir = path.join(blogIndexDir, slug);
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, 'index.html'), buildBlogHtml(baseHtml, blog), 'utf8');
  }

  // Update dist/blog-sitemap.xml
  await fs.writeFile(path.join(DIST_DIR, 'blog-sitemap.xml'), buildBlogSitemapXml(published), 'utf8');

  console.log(`[prerender-blogs] Prerendered ${published.length} blog pages and updated dist/blog-sitemap.xml`);
}

main().catch((err) => {
  console.warn(`[prerender-blogs] Non-fatal error: ${err.message}`);
});
