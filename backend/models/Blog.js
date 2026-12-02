const mongoose = require('mongoose');

const blogSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Blog title is required'],
    trim: true
  },
  slug: {
    type: String,
    required: [true, 'Blog slug is required'],
    unique: true,
    trim: true,
    lowercase: true
  },
  excerpt: {
    type: String,
    trim: true,
    default: ''
  },
  content: {
    type: String,
    required: [true, 'Blog content is required']
  },
  coverImage: {
    type: String,
    default: '/gpt-8.jpeg'
  },
  coverImageAlt: {
    type: String,
    default: '',
    trim: true
  },
  category: {
    type: String,
    default: 'Wellness',
    trim: true
  },
  categorySlug: {
    type: String,
    default: 'wellness',
    trim: true,
    lowercase: true
  },
  tags: {
    type: [String],
    default: []
  },
  author: {
    type: String,
    default: 'Miss Nous Team',
    trim: true
  },
  readTime: {
    type: String,
    default: '5 min read'
  },
  date: {
    type: String,
    default: () => new Date().toISOString()
  },
  status: {
    type: String,
    enum: ['Published', 'Draft'],
    default: 'Published'
  },
  featured: {
    type: Boolean,
    default: false
  },
  metaTitle: {
    type: String,
    default: ''
  },
  metaDescription: {
    type: String,
    default: ''
  },
  keywords: {
    type: String,
    default: ''
  },
  robots: {
    type: String,
    enum: ['index, follow', 'noindex, nofollow', 'index, nofollow', 'noindex, follow'],
    default: 'index, follow'
  },
  ctaEnabled: {
    type: Boolean,
    default: true
  },
  ctaBadge: {
    type: String,
    default: 'Miss Nous Wellness',
    trim: true
  },
  ctaTitle: {
    type: String,
    default: '',
    trim: true
  },
  ctaDescription: {
    type: String,
    default: '',
    trim: true
  },
  ctaButtonText: {
    type: String,
    default: '',
    trim: true
  },
  ctaButtonLink: {
    type: String,
    default: '/shop/',
    trim: true
  }
}, {
  timestamps: true
});

// Performance Indexes
blogSchema.index({ createdAt: -1 });
blogSchema.index({ status: 1 });

module.exports = mongoose.model('Blog', blogSchema);
