import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import BlogPage from './pages/BlogPage';
import TermsOfUsePage from './pages/TermsOfUsePage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import LocationsPage from './pages/LocationsPage';
import LocationCityPage from './pages/LocationCityPage';
import SitemapPage from './pages/SitemapPage';
import { getLocationSlugFromPath, getLocationBySlug } from './data/locations';
import UserPanel from './components/UserPanel';
import AuthModal from './components/AuthModal';
import AuthPage from './pages/AuthPage';
import NotFoundPage from './pages/NotFoundPage';
import Footer from './components/Footer';
import SearchModal from './components/SearchModal';
import WishlistDrawer from './components/WishlistDrawer';
import CartDrawer from './components/CartDrawer';
import { PRODUCTS, CATEGORIES } from './data/products';
import api from './services/api';



// Map browser pathname to app page state
const getPageFromPath = () => {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '' || path === '/') return 'home';
  if (path === '/about' || path === '/about-us') return 'about';
  if (path === '/contact' || path === '/contact-us') return 'contact';
  if (path === '/shop' || path === '/products') return 'shop';
  if (path === '/blog' || path === '/blogs' || path.startsWith('/blog/') || path.startsWith('/blogs/')) return 'blog';
  if (path === '/locations') return 'locations';
  if (path.startsWith('/locations/')) return 'location-city';
  if ( 
    path === '/product-detail' ||
    path.startsWith('/product/') ||         
    path.startsWith('/product-detail') ||
    path.includes('strawberry') ||
    path.includes('pineapple') ||
    path.includes('lubricant')
  ) return 'product-detail';   
  if (path === '/checkout') return 'checkout';
  if (path === '/account' || path === '/account-orders' || path === '/admin') return 'account';
  if (path === '/terms' || path === '/terms-of-use' || path === '/terms-of-service') return 'terms-of-use';
  if (path === '/privacy' || path === '/privacy-policy') return 'privacy-policy';
  if (path === '/sitemap' || path === '/sitemap/' || path === '/sitemap-html' || path === '/sitemap.html') return 'sitemap';
  if (path === '/login' || path === '/signin') return 'login';
  if (path === '/register' || path === '/signup') return 'register';
  return 'not-found';
};

// Helper to get slug for products
export const getProductSlug = (prod) => {
  if (!prod) return 'miss-nous-strawberry-intimate-lubricant';
  const name = (prod.name || '').toLowerCase();
  if (name.includes('pineapple')) return 'miss-nous-pineapple-intimate-lubricant';
  if (name.includes('strawberry')) return 'miss-nous-strawberry-intimate-lubricant';
  return (prod.slug || prod.id || 'miss-nous-strawberry-intimate-lubricant').toLowerCase();
};

// Helper to extract blog slug from /blog/<slug>/ or /blogs/<slug>/
export const getBlogSlugFromPath = (pathname = typeof window !== 'undefined' ? window.location.pathname : '') => {
  const clean = (pathname || '').toLowerCase().replace(/\/+$/, '');
  if (clean.startsWith('/blog/') && clean.length > '/blog/'.length) {
    return decodeURIComponent(clean.slice('/blog/'.length)).replace(/\/+$/, '');
  }
  if (clean.startsWith('/blogs/') && clean.length > '/blogs/'.length) {
    return decodeURIComponent(clean.slice('/blogs/'.length)).replace(/\/+$/, '');
  }
  return null;
};

// Map app page state to browser URL path (with trailing slash)
const getPathForPage = (page, prod = null, locationSlug = null, blogSlug = null) => {
  switch (page) {
    case 'about': return '/about/';
    case 'contact': return '/contact/';
    case 'shop': return '/shop/';
    case 'blog':
      return blogSlug ? `/blog/${blogSlug}/` : '/blog/';
    case 'locations': return '/locations/';
    case 'location-city':
      return locationSlug ? `/locations/${locationSlug}/` : '/locations/';
    case 'product-detail': {
      const slug = getProductSlug(prod);
      return `/${slug}/`;
    }
    case 'checkout': return '/checkout/';
    case 'account': return '/account/';
    case 'terms-of-use': return '/terms-of-use/';
    case 'privacy-policy': return '/privacy-policy/';
    case 'sitemap': return '/sitemap/';
    case 'login': return '/login/';
    case 'register': return '/register/';
    case 'not-found': return window.location.pathname;
    case 'home':
    default: return '/';
  }
};

const syncBrowserUrl = (page, replace = false, prod = null, locationSlug = null, blogSlug = null) => {
  if (typeof window === 'undefined') return;
  const targetPath = getPathForPage(page, prod, locationSlug, blogSlug);
  const targetWithSearch = targetPath + (window.location.search || '');
  if (window.location.pathname !== targetPath) {
    if (replace) {
      window.history.replaceState(
        { page, productSlug: getProductSlug(prod), locationSlug, blogSlug },
        '',
        targetWithSearch
      );
    } else {
      window.history.pushState(
        { page, productSlug: getProductSlug(prod), locationSlug, blogSlug },
        '',
        targetWithSearch
      );
    }
  }
};


export default function App() {
  const [currentPage, setCurrentPage] = useState(() => getPageFromPath());
  const [selectedBlogSlug, setSelectedBlogSlug] = useState(() => getBlogSlugFromPath());
  const [directBlogPost, setDirectBlogPost] = useState(null);

  // Load user from localStorage (token-based session)
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('missnous_current_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) { return null; }
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('login');
  const [userPanelTab, setUserPanelTab] = useState('dashboard');

  // Products & Categories from Local Cache/Fallback and synced with API
  const [products, setProducts] = useState(() => {
    try {
      const cached = localStorage.getItem('missnous_cached_products');
      if (cached) {
        const parsed = JSON.parse(cached);
        // Bust stale cache: if it still contains the old fake Hydrating Serum, clear it
        const hasStaleSerum = Array.isArray(parsed) && parsed.some(p => p._id === 'prod-2' || p.id === 'prod-2');
        if (hasStaleSerum) {
          localStorage.removeItem('missnous_cached_products');
          return PRODUCTS;
        }
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return PRODUCTS;
  });


  const [categories, setCategories] = useState(() => {
    try {
      const cached = localStorage.getItem('missnous_cached_categories');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return CATEGORIES;
  });

  const [blogs, setBlogs] = useState(() => {
    try {
      const local = localStorage.getItem('missnous_published_blogs');
      return local ? JSON.parse(local) : [];
    } catch (e) {
      return [];
    }
  });
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Orders from API
  const [orders, setOrders] = useState([]);

  // Cart & Wishlist (session-only, no DB needed)
  const [cartItems, setCartItems] = useState([]);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const path = window.location.pathname.toLowerCase();
        const search = window.location.search.toLowerCase();
        const combined = path + ' ' + search;
        if (combined.includes('pineapple')) {
          const match = PRODUCTS.find(p => (p.name || '').toLowerCase().includes('pineapple'));
          if (match) return match;
        } else if (combined.includes('strawberry')) {
          const match = PRODUCTS.find(p => (p.name || '').toLowerCase().includes('strawberry'));
          if (match) return match;
        }
      }
      const stored = localStorage.getItem('missnous_selected_product');
      return stored ? JSON.parse(stored) : PRODUCTS[0] || null;
    } catch (e) {
      return PRODUCTS[0] || null;
    }
  });

  // Drawer states
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Fetch products, categories & lightweight blog summaries from API on mount
  const fetchPublicData = useCallback(async () => {
    try {
      const [prods, cats, blgs] = await Promise.all([
        api.get('/products').catch(() => []),
        api.get('/categories').catch(() => []),
        api.get('/blogs?summary=true').catch(() => null)
      ]);
      if (Array.isArray(prods) && prods.length > 0) {
        setProducts(prods);
        try { localStorage.setItem('missnous_cached_products', JSON.stringify(prods)); } catch (e) {}
      }
      if (Array.isArray(cats) && cats.length > 0) {
        setCategories(cats);
        try { localStorage.setItem('missnous_cached_categories', JSON.stringify(cats)); } catch (e) {}
      }
      if (Array.isArray(blgs)) {
        setBlogs(blgs);
        try { localStorage.setItem('missnous_published_blogs', JSON.stringify(blgs)); } catch (e) {}
      }
    } catch (err) {
      console.error('Failed to load data:', err.message);
    }
  }, []);

  // Fetch on mount
  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  // Sync blogs via BroadcastChannel & localStorage
  useEffect(() => {
    let bc;
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('missnous_channel');
      bc.onmessage = (event) => {
        if (event.data?.type === 'SYNC_BLOGS' && Array.isArray(event.data.blogs)) {
          setBlogs(event.data.blogs);
        }
      };
    }

    const handleStorageEvent = (e) => {
      if (e.key === 'missnous_published_blogs' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setBlogs(parsed);
          }
        } catch (err) {}
      }
    };

    window.addEventListener('storage', handleStorageEvent);
    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  // Re-fetch products & categories every time user visits the shop or blog page
  useEffect(() => {
    if (currentPage === 'shop' || currentPage === 'blog') {
      fetchPublicData();
    }
  }, [currentPage, fetchPublicData]);

  // Fetch user orders when logged in
  const fetchUserOrders = useCallback(async () => {
    if (!currentUser) { setOrders([]); return; }
    try {
      const data = await api.get('/orders');
      setOrders(data);
    } catch (err) {
      console.error('Failed to fetch orders:', err.message);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchUserOrders();
  }, [fetchUserOrders]);

  // Scroll to top on mount and disable browser scroll restoration
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

    // Sync initial URL with history state
    const initialPage = getPageFromPath();
    if (initialPage === 'product-detail') {
      try {
        const path = window.location.pathname.toLowerCase();
        const search = window.location.search.toLowerCase();
        const combined = path + ' ' + search;
        let match = null;
        if (combined.includes('pineapple')) {
          match = products.find(p => (p.name || '').toLowerCase().includes('pineapple'));
        } else if (combined.includes('strawberry')) {
          match = products.find(p => (p.name || '').toLowerCase().includes('strawberry'));
        }
        if (!match) {
          const stored = localStorage.getItem('missnous_selected_product');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && (parsed.id || parsed._id)) match = parsed;
          }
        }
        if (!match && products && products.length > 0) {
          match = products[0];
        }
        if (match) {
          setSelectedProduct(match);
          try { localStorage.setItem('missnous_selected_product', JSON.stringify(match)); } catch (e) {}
          syncBrowserUrl(initialPage, true, match);
        } else {
          syncBrowserUrl(initialPage, true);
        }
      } catch (err) {
        syncBrowserUrl(initialPage, true);
      }
    } else if (initialPage === 'blog') {
      syncBrowserUrl(initialPage, true, null, null, getBlogSlugFromPath(window.location.pathname));
    } else if (initialPage === 'location-city') {
      syncBrowserUrl(initialPage, true, null, getLocationSlugFromPath(window.location.pathname));
    } else {
      syncBrowserUrl(initialPage, true);
    }
  }, []);

  // Sync browser back/forward buttons (popstate) with current page
  useEffect(() => {
    const handlePopState = (e) => {
      const pageFromUrl = (e.state && e.state.page) || getPageFromPath();
      if (pageFromUrl === 'blog') {
        const slugFromUrl = (e.state && e.state.blogSlug !== undefined)
          ? e.state.blogSlug
          : getBlogSlugFromPath(window.location.pathname);
        setSelectedBlogSlug(slugFromUrl || null);
      } else {
        setSelectedBlogSlug(null);
      }
      if (pageFromUrl === 'product-detail') {
        try {
          const path = window.location.pathname.toLowerCase();
          const search = window.location.search.toLowerCase();
          const combined = path + ' ' + search;
          let match = null;
          if (combined.includes('pineapple')) {
            match = products.find(p => (p.name || '').toLowerCase().includes('pineapple'));
          } else if (combined.includes('strawberry')) {
            match = products.find(p => (p.name || '').toLowerCase().includes('strawberry'));
          }
          if (!match) {
            const stored = localStorage.getItem('missnous_selected_product');
            if (stored) {
              const parsed = JSON.parse(stored);
              if (parsed && (parsed.id || parsed._id)) match = parsed;
            }
          }
          if (match) {
            setSelectedProduct(match);
          }
        } catch (err) {}
      }
      setCurrentPage(pageFromUrl);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [products]);

  // Resolve active blog post for URL/SEO sync
  const activeBlogPost = selectedBlogSlug
    ? (
        blogs.find(b => b.slug && b.slug.toLowerCase() === selectedBlogSlug.toLowerCase()) ||
        (directBlogPost && directBlogPost.slug && directBlogPost.slug.toLowerCase() === selectedBlogSlug.toLowerCase()
          ? directBlogPost
          : null)
      )
    : null;

  // Fetch single blog post by slug on direct URL visit if not already in memory with full content
  useEffect(() => {
    if (currentPage !== 'blog' || !selectedBlogSlug) {
      setDirectBlogPost(null);
      return;
    }
    const existing = blogs.find(b => b.slug && b.slug.toLowerCase() === selectedBlogSlug.toLowerCase());
    if (existing && existing.content) {
      setDirectBlogPost(existing);
      return;
    }
    let cancelled = false;
    api.get(`/blogs/${encodeURIComponent(selectedBlogSlug)}`)
      .then((data) => {
        if (!cancelled && data && data.slug) {
          setDirectBlogPost(data);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentPage, selectedBlogSlug, blogs]);

  // Dynamic Canonical Tag, Document Title & Meta Robots Updater for SEO (missnous.com)
  useEffect(() => {
    const domain = 'https://missnous.com';

    // Private pages that should NOT be indexed by Google
    const privatePages = ['checkout', 'account', 'login', 'register', 'not-found'];
    const isPrivate = privatePages.includes(currentPage);

    // --- Canonical Tag ---
    let link = document.querySelector("link[rel='canonical']");
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }

    let path = '/';
    let pageTitle = 'Organic Water-Based Intimate Lubricant | Miss Nous';
    let pageDesc = 'Shop Miss Nous water-based intimate lubricants made with organic botanicals. pH-balanced, non-sticky, in pineapple and strawberry for everyday comfort.';
    let pageKeywords = '';
    let pageRobots = isPrivate ? 'noindex, nofollow' : 'index, follow';
    let ogType = 'website';
    let ogImage = 'https://missnous.com/logo-bg.png';

    switch (currentPage) {
      case 'not-found':
        path = window.location.pathname;
        pageTitle = 'Page Not Found | Miss Nous';
        pageDesc = 'The page you requested could not be found on Miss Nous. Explore our organic water-based intimate lubricants and wellness essentials.';
        break;
      case 'about':
        path = '/about/';
        pageTitle = 'About Us | Miss Nous - Pure Botanical Wellness';
        pageDesc = 'Learn about Miss Nous and our mission to create pure, organic, pH-balanced intimate wellness essentials crafted for comfort and gentle daily care.';
        break;
      case 'contact':
        path = '/contact/';
        pageTitle = 'Contact Us | Miss Nous Support & Customer Care';
        pageDesc = 'Have questions about Miss Nous lubricants or your order? Get in touch with our customer support team.';
        break;
      case 'shop':
        path = '/shop/';
        pageTitle = 'Shop Organic Water-Based Lubricants | Miss Nous';
        pageDesc = 'Explore Miss Nous organic water-based intimate lubricants in Pineapple and Strawberry flavors. pH 4.5 balanced, non-sticky, and body-safe.';
        break;
      case 'blog':
        if (selectedBlogSlug) {
          path = `/blog/${activeBlogPost?.slug || selectedBlogSlug}/`;
          ogType = 'article';
          if (activeBlogPost) {
            pageTitle = (activeBlogPost.metaTitle && activeBlogPost.metaTitle.trim())
              ? activeBlogPost.metaTitle.trim()
              : `${activeBlogPost.title} | Miss Nous`;
            const plainTextFallback = typeof activeBlogPost.content === 'string'
              ? activeBlogPost.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 158)
              : '';
            pageDesc = (activeBlogPost.metaDescription && activeBlogPost.metaDescription.trim())
              ? activeBlogPost.metaDescription.trim()
              : (activeBlogPost.excerpt?.trim() || plainTextFallback || pageDesc);
            pageKeywords = (activeBlogPost.keywords || '').trim();
            pageRobots = activeBlogPost.robots || 'index, follow';
            if (activeBlogPost.coverImage && !activeBlogPost.coverImage.startsWith('data:')) {
              ogImage = activeBlogPost.coverImage.startsWith('http')
                ? activeBlogPost.coverImage
                : `${domain}${activeBlogPost.coverImage}`;
            }
          } else {
            pageTitle = 'Article | Miss Nous Blog';
          }
        } else {
          path = '/blog/';
          pageTitle = 'Intimate Wellness Blog & Botanical Care Guides | Miss Nous';
          pageDesc = 'Read expert tips, ingredient deep dives, and wellness advice on water-based lubricants, pH balance, and organic intimate care.';
        }
        break;
      case 'locations':
        path = '/locations/';
        pageTitle = 'Locations & Service Areas | Miss Nous Newark, NJ';
        pageDesc =
          'Miss Nous serves Newark and nearby cities including East Newark, Kearny, Elizabeth, Bayonne, East Orange, Hillside, and North Arlington.';
        break;
      case 'location-city': {
        const locSlug = getLocationSlugFromPath(window.location.pathname);
        const loc = getLocationBySlug(locSlug);
        path = locSlug ? `/locations/${locSlug}/` : '/locations/';
        pageTitle = loc
          ? `Order Intimate Lubricants in ${loc.name}, NJ | Miss Nous`
          : 'Local Delivery | Miss Nous';
        pageDesc = loc
          ? `Shop Miss Nous Strawberry & Pineapple lubricants with discreet delivery in ${loc.name}, New Jersey.`
          : pageDesc;
        break;
      }
      case 'product-detail': {
        const prodName = (selectedProduct?.name || '').toLowerCase();
        if (prodName.includes('pineapple')) {
          path = '/miss-nous-pineapple-intimate-lubricant/';
          pageTitle = 'Miss Nous Pineapple Intimate Lubricant | Organic & Water-Based';
          pageDesc = 'Buy Miss Nous Pineapple Flavored Intimate Lubricant (100ml). Water-based, pH 4.5 calibrated, gentle glycerin base for sensitive skin.';
        } else if (prodName.includes('strawberry')) {
          path = '/miss-nous-strawberry-intimate-lubricant/';
          pageTitle = 'Miss Nous Strawberry Intimate Lubricant | Organic & Water-Based';
          pageDesc = 'Buy Miss Nous Strawberry Flavored Intimate Lubricant (100ml). 100% organic water-based formula, non-sticky, body-safe intimacy.';
        } else {
          path = '/miss-nous-strawberry-intimate-lubricant/';
          pageTitle = `${selectedProduct?.name || 'Organic Intimate Lubricant'} | Miss Nous`;
        }
        break;
      }
      case 'terms-of-use':
        path = '/terms-of-use/';
        pageTitle = 'Terms of Use | Miss Nous';
        pageDesc = 'Review the official terms of use and purchase conditions for Miss Nous products and online store.';
        break;
      case 'privacy-policy':
        path = '/privacy-policy/';
        pageTitle = 'Privacy Policy | Miss Nous';
        pageDesc = 'Learn how Miss Nous collects, safeguards, and respects your personal privacy and customer data.';
        break;
      case 'sitemap':
        path = '/sitemap/';
        pageTitle = 'HTML Sitemap & URL Directory | Miss Nous';
        pageDesc = 'Comprehensive sitemap of Miss Nous featuring products, local delivery city guides, articles, and wellness resources.';
        break;
      case 'home':
      default:
        path = '/';
        pageTitle = 'Organic Water-Based Intimate Lubricant | Miss Nous';
        pageDesc = 'Shop Miss Nous water-based intimate lubricants made with organic botanicals. pH-balanced, non-sticky, in pineapple and strawberry for everyday comfort.';
        break;
    }

    const isNoIndexPage = isPrivate || (pageRobots && pageRobots.toLowerCase().includes('noindex'));

    if (isNoIndexPage) {
      // Remove canonical from private or noindex pages
      link.remove();
    } else {
      link.setAttribute('href', `${domain}${path}`);
    }

    document.title = pageTitle;

    // Helper to create/update meta tags cleanly
    const setMetaTag = (attr, key, content) => {
      let el = document.querySelector(`meta[${attr}='${key}']`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    if (pageDesc) {
      setMetaTag('name', 'description', pageDesc);
    }

    let keywordsMeta = document.querySelector("meta[name='keywords']");
    if (pageKeywords) {
      setMetaTag('name', 'keywords', pageKeywords);
    } else if (keywordsMeta) {
      keywordsMeta.remove();
    }

    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:title', pageTitle);
    setMetaTag('property', 'og:description', pageDesc);
    setMetaTag('property', 'og:url', `${domain}${path}`);
    setMetaTag('property', 'og:image', ogImage);
    setMetaTag('name', 'twitter:title', pageTitle);
    setMetaTag('name', 'twitter:description', pageDesc);
    setMetaTag('name', 'twitter:url', `${domain}${path}`);
    setMetaTag('name', 'twitter:image', ogImage);

    // --- Schema.org Structured Data (JSON-LD) ---
    let script = document.getElementById('schema-ld-json');
    if (!script) {
      script = document.createElement('script');
      script.id = 'schema-ld-json';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    let schemaData = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Miss Nous',
      url: 'https://missnous.com',
      logo: 'https://missnous.com/logo-bg.png',
      description: 'Organic water-based intimate lubricants calibrated to pH 4.5.',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'care@missnous.com'
      }
    };

    if (currentPage === 'blog' && activeBlogPost) {
      schemaData = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: activeBlogPost.metaTitle || activeBlogPost.title,
        description: pageDesc,
        image: ogImage,
        author: {
          '@type': 'Person',
          name: activeBlogPost.author || 'Miss Nous Team'
        },
        publisher: {
          '@type': 'Organization',
          name: 'Miss Nous',
          logo: {
            '@type': 'ImageObject',
            url: 'https://missnous.com/logo-bg.png'
          }
        },
        datePublished: activeBlogPost.date || activeBlogPost.createdAt,
        dateModified: activeBlogPost.updatedAt || activeBlogPost.date || activeBlogPost.createdAt,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': `${domain}${path}`
        }
      };
    } else if (currentPage === 'product-detail') {
      const prodName = selectedProduct?.name || 'Miss Nous Strawberry Intimate Lubricant';
      const prodPrice = selectedProduct?.price || 31.99;
      const prodImg = selectedProduct?.image
        ? (selectedProduct.image.startsWith('http') ? selectedProduct.image : `https://missnous.com${selectedProduct.image}`)
        : 'https://missnous.com/images/strawberry.jpg';

      schemaData = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: prodName,
        image: [prodImg],
        description: pageDesc,
        brand: {
          '@type': 'Brand',
          name: 'Miss Nous'
        },
        offers: {
          '@type': 'Offer',
          url: `${domain}${path}`,
          priceCurrency: 'USD',
          price: Number(prodPrice).toFixed(2),
          availability: 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition'
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.9',
          reviewCount: '128'
        }
      };
    }

    script.textContent = JSON.stringify(schemaData);

    // --- Meta Robots Tag (Explicitly tracks Index / Noindex on blogs and private pages) ---
    let robotsMeta = document.querySelector("meta[name='robots']");
    if (isNoIndexPage) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', pageRobots || 'noindex, nofollow');
    } else if (currentPage === 'blog') {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', pageRobots || 'index, follow');
    } else {
      if (robotsMeta) {
        robotsMeta.remove();
      }
    }
  }, [currentPage, selectedProduct, selectedBlogSlug, activeBlogPost]);


  // Scroll to top instantly on page change
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [currentPage, currentUser, selectedBlogSlug]);

  // Global Scroll Reveal Observer
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) entry.target.classList.add('is-visible');
      });
    }, { threshold: 0.01, rootMargin: '250px 0px 100px 0px' });

    const observeAll = () => {
      document.querySelectorAll('.reveal-left, .reveal-right, .reveal-up, .reveal-scale, .reveal-down')
        .forEach(el => observer.observe(el));
    };
    observeAll();

    const mutObs = new MutationObserver(observeAll);
    mutObs.observe(document.body, { childList: true, subtree: true });

    return () => { observer.disconnect(); mutObs.disconnect(); };
  }, [currentPage]);

  // Navigation Handler with Route Protection and URL Synchronization
  const handleNavigate = (page, tab = 'dashboard', scrollTarget = null) => {
    if (page === 'account' || page === 'account-orders' || page === 'admin') {
      if (!currentUser) {
        handleOpenAuthModal('login');
        return;
      }
      setCurrentPage('account');
      setUserPanelTab(page === 'account-orders' ? 'orders' : tab);
      syncBrowserUrl('account');
    } else if (page === 'faq') {
      setCurrentPage('home');
      syncBrowserUrl('home');
      setTimeout(() => {
        const el = document.getElementById('faq');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
      return;
    } else if (page === 'blog') {
      const targetBlogSlug = tab && tab !== 'dashboard' ? tab : null;
      setSelectedBlogSlug(targetBlogSlug);
      setCurrentPage('blog');
      syncBrowserUrl('blog', false, null, null, targetBlogSlug);
    } else if (page === 'location-city') {
      const locationSlug = tab && tab !== 'dashboard' ? tab : null;
      if (!locationSlug) {
        setCurrentPage('locations');
        syncBrowserUrl('locations');
      } else {
        setCurrentPage('location-city');
        syncBrowserUrl('location-city', false, null, locationSlug);
      }
    } else {
      setSelectedBlogSlug(null);
      if (page === 'product-detail') {
        let prodToSync = selectedProduct;
        try {
          const stored = localStorage.getItem('missnous_selected_product');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && (parsed.id || parsed._id)) {
              prodToSync = parsed;
              setSelectedProduct(parsed);
            }
          }
        } catch (e) {}
        setCurrentPage(page);
        syncBrowserUrl(page, false, prodToSync);
      } else {
        setCurrentPage(page);
        syncBrowserUrl(page);
      }
    }
    if (scrollTarget) {
      setTimeout(() => {
        const el = document.getElementById(scrollTarget);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  };

  const handleOpenAuthModal = (tab = 'login') => {
    const targetPage = (tab === 'register' || tab === 'signup') ? 'register' : 'login';
    setCurrentPage(targetPage);
    syncBrowserUrl(targetPage);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const handleViewProduct = (product) => {
    setSelectedProduct(product);
    try {
      localStorage.setItem('missnous_selected_product', JSON.stringify(product));
    } catch (e) {}
    setCurrentPage('product-detail');
    syncBrowserUrl('product-detail', false, product);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  // Called by AuthModal after successful login/signup via API
  const handleLoginSuccess = (userData) => {
    setCurrentUser(userData);
    try {
      localStorage.setItem('missnous_current_user', JSON.stringify(userData));
    } catch (e) {}
    setIsAuthModalOpen(false);
    if (currentPage === 'product-detail' || (cartItems && cartItems.length > 0)) {
      setCurrentPage('checkout');
      syncBrowserUrl('checkout');
    } else {
      setCurrentPage('account');
      setUserPanelTab('dashboard');
      syncBrowserUrl('account');
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setOrders([]);
    try { localStorage.removeItem('missnous_current_user'); } catch (e) {}
    setCurrentPage('home');
    syncBrowserUrl('home');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  const handleUpdateUser = (updatedUser) => {
    const merged = { ...currentUser, ...updatedUser };
    setCurrentUser(merged);
    try {
      localStorage.setItem('missnous_current_user', JSON.stringify(merged));
    } catch (e) {}
  };

  // Called after checkout: add new order to local list + trigger re-fetch
  const handleAddNewOrder = (newOrder) => {
    setOrders(prev => [newOrder, ...prev]);
  };

  // Product CRUD (admin-only, refreshes product list from API)
  const handleAddProduct = async (newProd) => {
    try {
      const created = await api.post('/products', newProd);
      setProducts(prev => [created, ...prev]);
    } catch (err) { console.error(err); }
  };

  const handleUpdateProduct = async (updatedProd) => {
    try {
      const { _id, ...rest } = updatedProd;
      const updated = await api.put(`/products/${_id}`, rest);
      setProducts(prev => prev.map(p => p._id === updated._id ? updated : p));
    } catch (err) { console.error(err); }
  };

  const handleDeleteProduct = async (id) => {
    try {
      await api.delete(`/products/${id}`);
      setProducts(prev => prev.filter(p => p._id !== id));
    } catch (err) { console.error(err); }
  };

  // Cart Operations
  const handleAddToCart = (product, quantityToAdd = 1, openCart = true, setExactQty = false) => {
    setCartItems(prev => {
      const pId = product._id || product.id;
      const existing = prev.find(item => (item._id || item.id) === pId);
      if (existing) {
        return prev.map(item =>
          (item._id || item.id) === pId 
            ? { ...item, ...product, quantity: setExactQty ? (quantityToAdd || 1) : (item.quantity + (quantityToAdd || 1)) } 
            : item
        );
      }
      return [...prev, { ...product, quantity: quantityToAdd || 1 }];
    });
    if (openCart) {
      setIsCartOpen(true);
    }
  };

  const handleUpdateCartQty = (id, delta) => {
    setCartItems(prev => prev.map(item => {
      if ((item._id || item.id) === id) {
        const newQty = item.quantity + delta;
        return newQty > 0 ? { ...item, quantity: newQty } : item;
      }
      return item;
    }));
  };

  const handleRemoveFromCart = (id) => {
    setCartItems(prev => prev.filter(item => (item._id || item.id) !== id));
  };

  const handleClearCart = () => setCartItems([]);

  // Wishlist Operations
  const handleToggleWishlist = (product) => {
    setWishlistItems(prev => {
      const exists = prev.some(item => item._id === product._id);
      return exists ? prev.filter(item => item._id !== product._id) : [...prev, product];
    });
  };

  const handleRemoveFromWishlist = (id) => {
    setWishlistItems(prev => prev.filter(item => item._id !== id));
  };

  const handleMoveToCart = (product) => {
    handleAddToCart(product);
    handleRemoveFromWishlist(product._id);
  };

  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);


  return (
    <div className="min-h-screen bg-[#FDF2F5] text-[#2B2225] font-sans antialiased selection:bg-[#F7D6DF] selection:text-[#9E3F5C]">

      {/* Accessibility: Skip to Content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-[#9E3F5C] focus:text-[#FFF9F5] focus:rounded-full focus:shadow-pink-glow focus:outline-none font-sans text-xs font-bold uppercase tracking-wider"
      >
        Skip to content
      </a>

      <Navbar
        onNavigate={handleNavigate}
        currentPage={currentPage}
        cartCount={totalCartCount}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        currentUser={currentUser}
        onOpenAuthModal={handleOpenAuthModal}
        onLogout={handleLogout}
      />

      <div id="main-content">

      {currentPage === 'home' && (
        <HomePage
          onNavigate={handleNavigate}
          onAddToCart={handleAddToCart}
          onToggleWishlist={handleToggleWishlist}
          wishlistItems={wishlistItems}
          products={products}
          onViewProduct={handleViewProduct}
        />
      )}

      {currentPage === 'about' && (
        <main><AboutPage onNavigate={handleNavigate} onViewProduct={handleViewProduct} /></main>
      )}

      {currentPage === 'shop' && (
        <main>
          <ShopPage
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
            wishlistItems={wishlistItems}
            onNavigate={handleNavigate}
            products={products}
            categories={categories}
            onViewProduct={handleViewProduct}
          />
        </main>
      )}

      {currentPage === 'product-detail' && (
        <main>
          <ProductDetailPage
            product={selectedProduct || products[0]}
            products={products}
            onAddToCart={handleAddToCart}
            onNavigate={handleNavigate}
            onViewProduct={handleViewProduct}
            onToggleWishlist={handleToggleWishlist}
            wishlistItems={wishlistItems}
            currentUser={currentUser}
            onOpenAuthModal={handleOpenAuthModal}
          />
        </main>
      )}

      {currentPage === 'blog' && (
        <main>
          <BlogPage
            blogs={blogs}
            blogSlug={selectedBlogSlug}
            activePostFromParent={activeBlogPost}
            products={products}
            onSelectPost={(post) => {
              if (!post?.slug) return;
              setDirectBlogPost(post);
              setSelectedBlogSlug(post.slug);
              setCurrentPage('blog');
              syncBrowserUrl('blog', false, null, null, post.slug);
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }}
            onClearPost={() => {
              setSelectedBlogSlug(null);
              setDirectBlogPost(null);
              setCurrentPage('blog');
              syncBrowserUrl('blog', false, null, null, null);
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            }}
            onViewProduct={handleViewProduct}
            onNavigate={handleNavigate}
          />
        </main>
      )}

      {currentPage === 'contact' && (
        <main><ContactPage onNavigate={handleNavigate} /></main>
      )}

      {currentPage === 'locations' && (
        <main>
          <LocationsPage
            onNavigate={handleNavigate}
            products={products}
            onAddToCart={handleAddToCart}
            onViewProduct={handleViewProduct}
          />
        </main>
      )}

      {currentPage === 'location-city' && (
        <main>
          <LocationCityPage
            slug={getLocationSlugFromPath(window.location.pathname)}
            products={products}
            onNavigate={handleNavigate}
            onViewProduct={handleViewProduct}
            onAddToCart={handleAddToCart}
          />
        </main>
      )}

      {currentPage === 'terms-of-use' && (
        <main><TermsOfUsePage onNavigate={handleNavigate} /></main>
      )}

      {currentPage === 'privacy-policy' && (
        <main><PrivacyPolicyPage onNavigate={handleNavigate} /></main>
      )}

      {currentPage === 'sitemap' && (
        <main><SitemapPage blogs={blogs} onNavigate={handleNavigate} onViewProduct={handleViewProduct} /></main>
      )}

      {(currentPage === 'login' || currentPage === 'register') && (
        <main>
          <AuthPage
            initialTab={currentPage === 'register' ? 'register' : 'login'}
            onLoginSuccess={(user) => {
              setCurrentUser(user);
              handleNavigate('account');
            }}
            onNavigate={handleNavigate}
            currentUser={currentUser}
          />
        </main>
      )}

      {currentPage === 'checkout' && (
        <main>
          <CheckoutPage
            cartItems={cartItems}
            onNavigate={handleNavigate}
            onClearCart={handleClearCart}
            onAddNewOrder={handleAddNewOrder}
            currentUser={currentUser}
            onOpenAuthModal={handleOpenAuthModal}
            onUpdateUser={handleUpdateUser}
            fetchUserOrders={fetchUserOrders}
          />
        </main>
      )}

      {currentPage === 'account' && currentUser && (
        <main>
          <UserPanel
            currentUser={currentUser}
            onLogout={handleLogout}
            onUpdateUser={handleUpdateUser}
            orders={orders}
            onNavigate={handleNavigate}
            activeTab={userPanelTab}
            onRefreshOrders={fetchUserOrders}
          />
        </main>
      )}

      {currentPage === 'not-found' && (
        <main>
          <NotFoundPage
            onNavigate={handleNavigate}
            onOpenSearch={() => setIsSearchOpen(true)}
          />
        </main>
      )}

      </div>

      <Footer onNavigate={handleNavigate} />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        initialTab={authModalTab}
      />

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
        wishlistItems={wishlistItems}
        products={products}
        categories={categories}
        onViewProduct={handleViewProduct}
      />

      <WishlistDrawer
        isOpen={isWishlistOpen}
        onClose={() => setIsWishlistOpen(false)}
        wishlistItems={wishlistItems}
        onRemoveFromWishlist={handleRemoveFromWishlist}
        onMoveToCart={handleMoveToCart}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveFromCart={handleRemoveFromCart}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          if (!currentUser) {
            handleOpenAuthModal('login');
          } else {
            setCurrentPage('checkout');
            syncBrowserUrl('checkout');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
      />
    </div>
  );
}