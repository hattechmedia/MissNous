import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, ArrowRight, User, ChevronLeft, Calendar, BookOpen, Tag } from 'lucide-react';
import { BLOG_POSTS } from '../data/blogPosts';
import NewsletterSection from '../components/NewsletterSection';
import api from '../services/api';
import DOMPurify from 'dompurify';
import { cleanBlogHtml, filenameToAltText } from '../utils/blogHtmlCleaner';

export default function BlogPage({
  blogs = [],
  blogSlug = null,
  activePostFromParent = null,
  products = [],
  onSelectPost,
  onClearPost,
  onViewProduct,
  onNavigate
}) {
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [loadingSingle, setLoadingSingle] = useState(() => Boolean(blogSlug));
  const [fetchedPost, setFetchedPost] = useState(null);
  const [notFoundSlug, setNotFoundSlug] = useState(null);

  // Local blogs list synchronized with props, API & storage
  const [blogList, setBlogList] = useState(() => {
    try {
      const cached = localStorage.getItem('missnous_published_blogs');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter(p => p.id !== 'post-ph-balance' && p.id !== 'post-water-vs-silicone');
          if (filtered.length > 0) return filtered;
        }
      }
    } catch (e) {}
    return Array.isArray(blogs) && blogs.length > 0 ? blogs : [];
  });

  useEffect(() => {
    const timer = setTimeout(() => setHeroLoaded(true), 100);
    return () => clearTimeout(timer);
  }, []);

  // Sync when blogs prop updates
  useEffect(() => {
    if (Array.isArray(blogs) && blogs.length > 0) {
      setBlogList(blogs);
    }
  }, [blogs]);

  // Fetch lightweight blog summaries for listing view & listen to BroadcastChannel + localStorage
  useEffect(() => {
    const fetchBlogsFromApi = async () => {
      try {
        const data = await api.get('/blogs?summary=true');
        if (Array.isArray(data)) {
          setBlogList(data);
          try { localStorage.setItem('missnous_published_blogs', JSON.stringify(data)); } catch (e) {}
        }
      } catch (err) {
        try {
          const cached = localStorage.getItem('missnous_published_blogs');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) {
              setBlogList(parsed.filter(p => p.id !== 'post-ph-balance' && p.id !== 'post-water-vs-silicone'));
            }
          }
        } catch (e) {}
      }
    };

    // On deep-linked article pages, prioritize the single article fetch instead of the list payload
    if (!blogSlug) {
      fetchBlogsFromApi();
    }

    let bc;
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('missnous_channel');
      bc.onmessage = (event) => {
        if (event.data?.type === 'SYNC_BLOGS' && Array.isArray(event.data.blogs)) {
          setBlogList(event.data.blogs.filter(b => b.status !== 'Draft'));
        }
      };
    }

    const handleStorageChange = (e) => {
      if (e.key === 'missnous_published_blogs' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setBlogList(parsed.filter(b => b.status !== 'Draft'));
          }
        } catch (err) {}
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [blogSlug]);

  // Fetch single post directly if deep-linked by URL slug
  useEffect(() => {
    if (!blogSlug) {
      setFetchedPost(null);
      setNotFoundSlug(null);
      setLoadingSingle(false);
      return;
    }

    const norm = blogSlug.toLowerCase().replace(/\/+$/, '');
    const inList = blogList.find(b => b.slug && b.slug.toLowerCase() === norm && b.content);
    if (inList) {
      setFetchedPost(inList);
      setNotFoundSlug(null);
      setLoadingSingle(false);
      return;
    }
    if (activePostFromParent && activePostFromParent.slug?.toLowerCase() === norm && activePostFromParent.content) {
      setFetchedPost(activePostFromParent);
      setNotFoundSlug(null);
      setLoadingSingle(false);
      return;
    }

    let cancelled = false;
    setLoadingSingle(true);
    setNotFoundSlug(null);
    api.get(`/blogs/${encodeURIComponent(norm)}`)
      .then((data) => {
        if (!cancelled) {
          if (data && data.slug) {
            setFetchedPost(data);
            setNotFoundSlug(null);
          } else {
            setNotFoundSlug(norm);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotFoundSlug(norm);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSingle(false);
      });

    return () => { cancelled = true; };
  }, [blogSlug, blogList, activePostFromParent]);

  // Filter only Published posts
  const publishedPosts = blogList.filter(p => p.status !== 'Draft');

  // Resolve active single post when URL is /blog/<slug>/ (prefer entries that include full content)
  const selectedPost = useMemo(() => {
    if (!blogSlug) return null;
    const norm = blogSlug.toLowerCase().replace(/\/+$/, '');
    const fromParent =
      activePostFromParent && activePostFromParent.slug?.toLowerCase() === norm
        ? activePostFromParent
        : null;
    const fromFetched =
      fetchedPost && fetchedPost.slug?.toLowerCase() === norm ? fetchedPost : null;
    const fromList = blogList.find(b => b.slug && b.slug.toLowerCase() === norm) || null;

    return (
      (fromFetched && fromFetched.content ? fromFetched : null) ||
      (fromParent && fromParent.content ? fromParent : null) ||
      (fromList && fromList.content ? fromList : null) ||
      null
    );
  }, [blogSlug, blogList, activePostFromParent, fetchedPost]);

  const selectedCoverAlt = useMemo(() => {
    if (!selectedPost) return '';
    return (
      (selectedPost.coverImageAlt || '').trim() ||
      filenameToAltText(selectedPost.coverImage) ||
      selectedPost.title ||
      ''
    );
  }, [selectedPost]);

  const cleanedArticleHtml = useMemo(() => {
    if (!selectedPost?.content) return '';
    if (Array.isArray(selectedPost.content)) return '';
    return cleanBlogHtml(selectedPost.content, {
      fallbackAlt: selectedCoverAlt,
      autoFillMissingAlt: true
    });
  }, [selectedPost, selectedCoverAlt]);

  const handleOpenPost = (post) => {
    if (onSelectPost) {
      onSelectPost(post);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleBackToList = () => {
    if (onClearPost) {
      onClearPost();
    } else if (onNavigate) {
      onNavigate('blog');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleCtaNavigation = (e, rawLink) => {
    const link = (rawLink || '/shop/').trim();
    if (/^https?:\/\//i.test(link)) {
      if (link.includes('missnous.com')) {
        try {
          const parsed = new URL(link);
          rawLink = parsed.pathname || '/shop/';
        } catch (err) {
          return;
        }
      } else {
        return; // Let external link open normally
      }
    }

    const cleanPath = (rawLink || '/shop/').toLowerCase().replace(/\/+$/, '') || '/';
    if (!onNavigate) return;
    e.preventDefault();

    if (cleanPath === '/' || cleanPath === '') {
      onNavigate('home');
    } else if (cleanPath === '/shop' || cleanPath === '/products') {
      onNavigate('shop');
    } else if (cleanPath === '/about' || cleanPath === '/about-us') {
      onNavigate('about');
    } else if (cleanPath === '/contact' || cleanPath === '/contact-us') {
      onNavigate('contact');
    } else if (cleanPath === '/blog' || cleanPath === '/blogs') {
      handleBackToList();
    } else if (cleanPath.startsWith('/blog/')) {
      onNavigate('blog', cleanPath.slice('/blog/'.length));
    } else if (cleanPath === '/locations') {
      onNavigate('locations');
    } else if (cleanPath.startsWith('/locations/')) {
      onNavigate('location-city', cleanPath.slice('/locations/'.length));
    } else if (cleanPath.includes('pineapple') && onViewProduct) {
      const match = products.find(p => (p.name || '').toLowerCase().includes('pineapple'));
      if (match) onViewProduct(match);
      else onNavigate('shop');
    } else if (cleanPath.includes('strawberry') && onViewProduct) {
      const match = products.find(p => (p.name || '').toLowerCase().includes('strawberry'));
      if (match) onViewProduct(match);
      else onNavigate('shop');
    } else {
      onNavigate('shop');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Format date
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recently';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Normalized current slug for loading/not-found gating
  const normalizedSlug = blogSlug ? blogSlug.toLowerCase().replace(/\/+$/, '') : null;

  // Loading state for deep-linked blog URL (never flash "Article Not Found" before API confirms 404)
  if (blogSlug && !selectedPost && (loadingSingle || notFoundSlug !== normalizedSlug)) {
    return (
      <div className="min-h-screen bg-[#FDF2F5] pt-36 pb-20 px-4">
        <div className="max-w-3xl mx-auto space-y-6 animate-pulse">
          <div className="h-8 w-40 bg-[#F7D6DF]/70 rounded-full"></div>
          <div className="h-12 w-3/4 bg-[#F7D6DF]/70 rounded-2xl"></div>
          <div className="h-64 w-full bg-[#F7D6DF]/50 rounded-3xl"></div>
          <div className="space-y-3">
            <div className="h-4 w-full bg-[#F7D6DF]/60 rounded"></div>
            <div className="h-4 w-5/6 bg-[#F7D6DF]/60 rounded"></div>
            <div className="h-4 w-4/6 bg-[#F7D6DF]/60 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  // Not found state only after API confirms the slug does not exist
  if (blogSlug && !selectedPost && notFoundSlug === normalizedSlug) {
    return (
      <div className="min-h-screen bg-[#FDF2F5] pt-36 pb-20 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full text-center p-8 sm:p-10 rounded-3xl bg-white border border-[#F7D6DF] shadow-luxury space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FDF2F5] border border-[#F7D6DF] flex items-center justify-center text-[#9E3F5C]">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="font-sans text-2xl font-bold text-[#2B2225]">Article Not Found</h1>
          <p className="font-sans text-base text-[#5A4B50]">
            The article you are looking for may have been moved or is no longer published.
          </p>
          <button
            onClick={handleBackToList}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#9E3F5C] hover:bg-[#7C2F47] text-white text-sm font-bold transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to All Articles
          </button>
        </div>
      </div>
    );
  }

  // ────────────────────────────────────────────────────
  //   SINGLE POST DETAIL VIEW
  // ────────────────────────────────────────────────────
  if (selectedPost) {
    const showCustomCta = selectedPost.ctaEnabled !== false;
    const ctaBadge = selectedPost.ctaBadge || 'Miss Nous Wellness';
    const ctaTitle = selectedPost.ctaTitle || 'Experience Pure Botanical Intimate Care';
    const ctaDescription =
      selectedPost.ctaDescription ||
      'Explore our organic, pH 4.5 balanced water-based lubricants crafted for gentle comfort.';
    const ctaButtonText = selectedPost.ctaButtonText || 'Shop Miss Nous';
    const ctaButtonLink = (selectedPost.ctaButtonLink || '/shop/').trim();

    return (
      <article className="min-h-screen bg-[#FDF2F5]">
        {/* Post Hero */}
        <div className="relative w-full min-h-[380px] sm:min-h-[440px] lg:min-h-[520px] flex items-end overflow-hidden bg-[#2B2225]">
          <img
            src={selectedPost.coverImage || '/gpt-8.jpeg'}
            alt={selectedCoverAlt}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-65"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#2B2225]/95 via-[#2B2225]/50 to-[#2B2225]/30"></div>
          <div className="relative z-10 max-w-4xl mx-auto w-full px-4 sm:px-8 pb-10 sm:pb-14 pt-32 space-y-4">
            <a
              href="/blog/"
              onClick={(e) => { e.preventDefault(); handleBackToList(); }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#F7D6DF] text-[#9E3F5C] text-xs font-bold hover:bg-white transition-all shadow-md cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Articles
            </a>
            <div className="flex flex-wrap items-center gap-3 text-[#FFF9F5]/80 text-xs font-sans font-medium">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDate(selectedPost.date || selectedPost.createdAt)}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[#FFF9F5] border border-white/30 text-[11px] font-semibold">
                <Tag className="w-3 h-3" />
                {selectedPost.category || 'Wellness'}
              </span>
            </div>
            <h1 className="font-sans text-2xl sm:text-3xl lg:text-5xl font-semibold text-[#FFF9F5] tracking-tight leading-[1.15] drop-shadow-md">
              {selectedPost.title}
            </h1>
            <p className="micro-text font-sans text-xs sm:text-sm text-[#E8D3A5] font-medium flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              {selectedPost.author || 'Miss Nous Team'}
            </p>
          </div>
        </div>

        {/* Post Body */}
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-10 sm:py-16 space-y-8">
          {selectedPost.excerpt && (
            <p className="font-sans text-lg sm:text-xl text-[#5A4B50] leading-relaxed font-medium italic border-l-4 border-[#D4AF6A] pl-5 py-2.5 bg-[#FFF9F5] rounded-r-2xl">
              {selectedPost.excerpt}
            </p>
          )}

          {/* Post Content: Clean Editorial Typography */}
          {Array.isArray(selectedPost.content) ? (
            <div className="blog-article-content">
              {selectedPost.content.map((paragraph, i) => (
                <p key={i}>
                  {paragraph}
                </p>
              ))}
            </div>
          ) : (
            <div
              className="blog-article-content"
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(cleanedArticleHtml, { ADD_ATTR: ['alt', 'title'] })
              }}
            />
          )}

          {/* Author Card */}
          <div className="mt-10 p-6 sm:p-8 rounded-3xl bg-[#FFF9F5] border border-[#F7D6DF] shadow-luxury flex flex-col sm:flex-row items-center gap-5">
            <div className="w-14 h-14 rounded-full bg-[#9E3F5C] text-white flex items-center justify-center text-xl font-bold font-sans shadow-pink-glow flex-shrink-0">
              {(selectedPost.author || 'M').charAt(0)}
            </div>
            <div className="text-center sm:text-left">
              <p className="micro-text font-sans text-sm sm:text-base font-bold text-[#2B2225]">
                {selectedPost.author || 'Miss Nous Team'}
              </p>
              <p className="micro-text font-sans text-xs sm:text-sm text-[#76646A] mt-0.5 leading-relaxed">
                Contributing writer at Miss Nous — passionate about clean beauty, intimate wellness, and empowering self-care conversations.
              </p>
            </div>
          </div>

          {/* Custom Bottom CTA Section (Configurable per-blog in Admin) */}
          {showCustomCta && (
            <div className="mt-10 relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#2B2225] via-[#3B232D] to-[#9E3F5C] p-7 sm:p-10 text-white shadow-luxury border border-[#E8D3A5]/35">
              <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#D4AF6A]/15 blur-2xl pointer-events-none"></div>
              <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="space-y-3 max-w-xl">
                  {ctaBadge && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-[#E8D3A5]/40 text-[11px] font-bold uppercase tracking-widest text-[#E8D3A5]">
                      <Sparkles className="w-3 h-3 text-[#D4AF6A]" />
                      {ctaBadge}
                    </span>
                  )}
                  <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#FFF9F5] leading-tight">
                    {ctaTitle}
                  </h2>
                  {ctaDescription && (
                    <p className="micro-text font-sans text-sm sm:text-base text-[#F7D6DF] leading-relaxed">
                      {ctaDescription}
                    </p>
                  )}
                </div>

                {ctaButtonText && (
                  <a
                    href={ctaButtonLink}
                    onClick={(e) => handleCtaNavigation(e, ctaButtonLink)}
                    target={/^https?:\/\//i.test(ctaButtonLink) && !ctaButtonLink.includes('missnous.com') ? '_blank' : undefined}
                    rel={/^https?:\/\//i.test(ctaButtonLink) && !ctaButtonLink.includes('missnous.com') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FFF9F5] hover:bg-white text-[#9E3F5C] font-sans text-sm font-bold shadow-lg transition-all duration-300 hover:-translate-y-0.5 flex-shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <span>{ctaButtonText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }

  // ────────────────────────────────────────────────────
  //   BLOG LISTING VIEW
  // ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#FDF2F5]">

      {/* ──── HERO SECTION (Height, gpt-8.jpeg image & overlay matching About Us page) ──── */}
      <section className="relative min-h-[440px] sm:min-h-[500px] lg:min-h-[560px] pt-28 sm:pt-32 pb-16 sm:pb-20 px-4 sm:px-8 lg:px-16 text-center overflow-hidden border-b border-[#F7D6DF]/60 bg-[#2B2225] flex items-center justify-center">

        {/* Background Image /gpt-8.jpeg with About Us page opacity overlay */}
        <div className="absolute inset-0 z-0">
          <img
            src="/gpt-8.jpeg"
            alt="Miss Nous Journal"
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#2B2225]/60 via-[#2B2225]/25 to-[#2B2225]/40"></div>
        </div>

        {/* Text Overlay */}
        <div className={`relative z-10 max-w-4xl mx-auto space-y-4 transition-all duration-1000 ${heroLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          
          {/* Eyebrow Badge (matching About Us page style) */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#F7D6DF] shadow-md">
            <Sparkles className="w-3.5 h-3.5 text-[#9E3F5C] animate-pulse" />
            <span className="font-sans text-xs sm:text-sm font-bold uppercase tracking-[0.25em] text-[#9E3F5C]">
              Our Journal
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="font-sans text-4xl sm:text-5xl lg:text-6xl font-medium text-[#FFF9F5] tracking-tight leading-[1.15] drop-shadow-md">
            Stories of Wellness & Care
          </h1>

          {/* Description */}
          <p className="font-sans text-[18px] text-[#F7D6DF] max-w-2xl mx-auto font-light leading-relaxed drop-shadow-sm">
            Discover expert insights, ingredient deep-dives, and self-care rituals crafted to elevate your intimate wellness journey.
          </p>
        </div>
      </section>


      {/* ──── ARTICLES SECTION ──── */}
      <section id="blog-posts" className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-16 py-14 sm:py-20">
        {publishedPosts.length === 0 ? (
          <div className="max-w-xl mx-auto text-center py-16 sm:py-20 px-6 sm:px-10 bg-white rounded-[2.5rem] border border-[#F7D6DF] shadow-luxury space-y-4 reveal-up">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#FDF2F5] border border-[#F7D6DF] flex items-center justify-center text-[#9E3F5C] shadow-sm">
              <BookOpen className="w-7 h-7 stroke-[1.8]" />
            </div>
            <h2 className="font-sans text-2xl sm:text-3xl font-bold text-[#2B2225]">
              Articles Coming Soon
            </h2>
            <p className="font-sans text-sm sm:text-base text-[#A09095] leading-relaxed max-w-md mx-auto">
              We are currently preparing thoughtful stories, guides, and expert wellness insights. Check back soon for our latest publications!
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Section Header */}
            <div className="space-y-3 reveal-up text-center">
              <span className="font-sans text-xs font-bold uppercase tracking-[0.25em] text-[#D4AF6A]">Our Journal</span>
              <h2 className="font-sans text-2xl sm:text-3xl lg:text-4xl font-bold text-[#2B2225] tracking-tight">
                Latest Articles & Insights
              </h2>
            </div>

            {/* Posts Grid: Uniform Card Heights and Consistent Aspect Ratios */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 items-stretch">
              {publishedPosts.map((post, index) => (
                <a
                  key={post._id || post.id || post.slug}
                  href={`/blog/${post.slug}/`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleOpenPost(post);
                  }}
                  className="group text-left rounded-3xl overflow-hidden bg-white border border-[#F7D6DF]/80 shadow-luxury hover:shadow-pink-glow transition-all duration-500 hover:-translate-y-2 flex flex-col justify-between h-full cursor-pointer"
                  style={{ transitionDelay: `${index * 80}ms` }}
                >
                  {/* Top: Card Cover Image with Consistent Aspect Ratio */}
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#2B2225]">
                      <img
                        src={post.coverImage || '/gpt-8.jpeg'}
                        alt={(post.coverImageAlt || '').trim() || filenameToAltText(post.coverImage) || post.title}
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#2B2225]/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                    </div>

                    {/* Card Content */}
                    <div className="p-5 sm:p-6 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[#A09095] text-[11px] font-sans font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3 h-3" />
                          <span>{formatDate(post.date || post.createdAt)}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDF2F5] text-[#9E3F5C] text-[10px] font-bold border border-[#F7D6DF]/80">
                          <Tag className="w-2.5 h-2.5" />
                          {post.category || 'Wellness'}
                        </span>
                      </div>

                      <h3 className="font-sans text-base sm:text-lg font-bold text-[#2B2225] leading-snug group-hover:text-[#9E3F5C] transition-colors duration-300 line-clamp-2">
                        {post.title}
                      </h3>

                      <p className="micro-text font-sans text-xs sm:text-sm text-[#5A4B50] leading-relaxed line-clamp-2">
                        {post.excerpt || (typeof post.content === 'string' ? post.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) : '')}
                      </p>
                    </div>
                  </div>

                  {/* Bottom: Card Footer */}
                  <div className="p-5 sm:p-6 pt-0">
                    <div className="flex items-center justify-between pt-3 border-t border-[#F7D6DF]/60">
                      <p className="micro-text font-sans text-[11px] text-[#A09095] font-medium flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {post.author || 'Miss Nous Team'}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[#9E3F5C] font-sans text-[11px] font-bold group-hover:gap-2 transition-all">
                        Read
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ──── NEWSLETTER CTA (Exact same CTA from Homepage) ──── */}
      <NewsletterSection />

    </div>
  );
}
