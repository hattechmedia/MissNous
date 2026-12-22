import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Image as ImageIcon,
  Undo,
  Redo,
  RemoveFormatting,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Type,
  Sparkles,
  Wand2
} from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';
import { cleanBlogHtml, filenameToAltText } from '../utils/blogHtmlCleaner';

const escapeHtmlAttr = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const BLOCK_OPTIONS = [
  { value: 'p', label: 'Paragraph (P)', tagDisplay: 'P' },
  { value: 'h1', label: 'Heading 1 (H1)', tagDisplay: 'H1' },
  { value: 'h2', label: 'Heading 2 (H2)', tagDisplay: 'H2' },
  { value: 'h3', label: 'Heading 3 (H3)', tagDisplay: 'H3' },
  { value: 'h4', label: 'Heading 4 (H4)', tagDisplay: 'H4' },
  { value: 'blockquote', label: 'Quote Box', tagDisplay: 'QUOTE' }
];

const FONT_SIZES = [
  { value: '2', label: 'Small (13px)' },
  { value: '3', label: 'Normal (16px)' },
  { value: '4', label: 'Medium (18px)' },
  { value: '5', label: 'Large (24px)' },
  { value: '6', label: 'Extra Large (32px)' },
  { value: '7', label: 'Huge (40px)' }
];

export default function RichEditor({
  value = '',
  onChange,
  placeholder = 'Write your article here...',
  minHeight = '360px',
  fallbackAlt = ''
}) {
  const editorRef = useRef(null);
  const fileInputRef = useRef(null);
  const savedRangeRef = useRef(null);

  // Formatting state
  const [currentBlock, setCurrentBlock] = useState('p');
  const [currentFontSize, setCurrentFontSize] = useState('3');
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isStrike, setIsStrike] = useState(false);
  const [isListUl, setIsListUl] = useState(false);
  const [isListOl, setIsListOl] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [inlineImages, setInlineImages] = useState([]);
  const [selectedImgIndex, setSelectedImgIndex] = useState(null);
  const [lastAutoImgNotice, setLastAutoImgNotice] = useState('');

  // Sync list of inline images & their alt attributes for live inspection/editing
  const syncInlineImages = useCallback(() => {
    if (!editorRef.current) return;
    const imgs = Array.from(editorRef.current.querySelectorAll('img')).map((img, index) => ({
      index,
      src: img.getAttribute('src') || '',
      alt: img.getAttribute('alt') || ''
    }));
    setInlineImages((prev) => {
      if (
        prev.length === imgs.length &&
        prev.every((p, i) => p.src === imgs[i].src && p.alt === imgs[i].alt)
      ) {
        return prev;
      }
      return imgs;
    });
  }, []);

  // Sync incoming value to editor contentEditable
  useEffect(() => {
    if (editorRef.current) {
      const targetHtml = value || '';
      const currentHtml = editorRef.current.innerHTML;
      if (currentHtml !== targetHtml) {
        if (!currentHtml || document.activeElement !== editorRef.current) {
          editorRef.current.innerHTML = targetHtml;
        }
      }
      syncInlineImages();
    }
  }, [value, syncInlineImages]);

  // Save current selection range so buttons/prompts never drop cursor
  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const node = sel.anchorNode;
      if (node && editorRef.current.contains(node)) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      }
    }
  }, []);

  // Restore saved selection
  const restoreSelection = useCallback(() => {
    if (savedRangeRef.current && editorRef.current) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  // Detect selection format, block tag, active styles, and text stats
  const detectSelection = useCallback(() => {
    if (!editorRef.current) return;

    // Word & char count
    const text = editorRef.current.innerText || '';
    setCharCount(text.length);
    const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
    setWordCount(words);
    syncInlineImages();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const node = sel.anchorNode;
    if (!node || !editorRef.current.contains(node)) return;

    // Save range
    saveSelection();

    // Determine enclosing block tag
    let block = 'p';
    let el = node.nodeType === 3 ? node.parentElement : node;
    while (el && el !== editorRef.current) {
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (['h1', 'h2', 'h3', 'h4', 'blockquote', 'p', 'pre', 'ul', 'ol', 'li'].includes(tag)) {
        if (tag === 'li') {
          block = el.parentElement?.tagName.toLowerCase() || 'ul';
        } else {
          block = tag;
        }
        break;
      }
      el = el.parentElement;
    }
    setCurrentBlock(block);

    // Inline command states
    try {
      setIsBold(document.queryCommandState('bold'));
      setIsItalic(document.queryCommandState('italic'));
      setIsUnderline(document.queryCommandState('underline'));
      setIsStrike(document.queryCommandState('strikeThrough'));
      setIsListUl(document.queryCommandState('insertUnorderedList'));
      setIsListOl(document.queryCommandState('insertOrderedList'));
    } catch (e) {}
  }, [saveSelection, syncInlineImages]);

  // Insert HTML safely at current/saved caret or end of editor
  const insertHtmlAtCaret = useCallback((html) => {
    if (!editorRef.current || !html) return;
    editorRef.current.focus();

    const sel = window.getSelection();
    if (
      savedRangeRef.current &&
      editorRef.current.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else if (!sel || sel.rangeCount === 0 || !editorRef.current.contains(sel.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    let executed = false;
    try {
      executed = document.execCommand('insertHTML', false, html);
    } catch (err) {}

    if (!executed && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const frag = range.createContextualFragment(html);
      range.deleteContents();
      range.insertNode(frag);
    }

    if (onChange) {
      onChange(editorRef.current.innerHTML);
    }
    saveSelection();
    detectSelection();
  }, [onChange, saveSelection, detectSelection]);

  // Compress uploaded/dropped/pasted image file and auto-fetch Alt text from its filename
  const insertImageFile = useCallback(async (file, { fromClipboardPaste = false } = {}) => {
    if (!file || !file.type?.startsWith('image/')) return;
    const base64 = await compressImage(file, 1200, 1200, 0.75);
    const isAnonClipboardName = fromClipboardPaste && /^(image|blob)\.[a-z0-9]+$/i.test((file.name || '').trim());
    const autoAlt = filenameToAltText(file.name, fallbackAlt || '', {
      preserveAnyName: !isAnonClipboardName
    });
    const markerAttr = `data-img-insert="${Date.now()}-${Math.random().toString(36).slice(2, 7)}"`;
    const imgHtml = `<img src="${base64}" alt="${escapeHtmlAttr(autoAlt)}" ${markerAttr} />`;
    insertHtmlAtCaret(imgHtml);

    if (editorRef.current) {
      const imgs = Array.from(editorRef.current.querySelectorAll('img'));
      const insertedIdx = imgs.findIndex(el => el.hasAttribute('data-img-insert'));
      imgs.forEach(el => el.removeAttribute('data-img-insert'));
      if (insertedIdx >= 0) {
        setSelectedImgIndex(insertedIdx);
        if (onChange) onChange(editorRef.current.innerHTML);
        syncInlineImages();
      }
      if (autoAlt) {
        setLastAutoImgNotice(`Auto-generated from "${file.name}": "${autoAlt}"`);
      }
    }
  }, [fallbackAlt, insertHtmlAtCaret, onChange, syncInlineImages]);

  // Intercept paste from clipboard (image files or Google Docs/Word HTML)
  const handlePaste = async (e) => {
    const clipboardFiles = Array.from(e.clipboardData?.files || []).filter(f => f.type?.startsWith('image/'));
    const htmlData = e.clipboardData?.getData('text/html') || '';
    const htmlWithoutSingleImg = htmlData.replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, '').trim();

    if (clipboardFiles.length > 0 && !htmlWithoutSingleImg) {
      e.preventDefault();
      try {
        for (const f of clipboardFiles) {
          await insertImageFile(f, { fromClipboardPaste: true });
        }
      } catch (err) {
        console.error('Clipboard image paste error:', err);
      }
      return;
    }

    if (
      htmlData &&
      (htmlData.includes('docs-internal-guid') ||
        htmlData.includes('11pt') ||
        htmlData.includes('mso-') ||
        /<img/i.test(htmlData))
    ) {
      e.preventDefault();
      const cleaned = cleanBlogHtml(htmlData, { fallbackAlt });
      insertHtmlAtCaret(cleaned);
    }
  };

  // Intercept drag-and-drop image files and fetch Alt text from filename
  const handleDrop = async (e) => {
    const files = Array.from(e.dataTransfer?.files || []).filter(f => f.type?.startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    try {
      for (const f of files) {
        await insertImageFile(f);
      }
    } catch (err) {
      console.error('Drop image error:', err);
    }
  };

  // Document-level selectionchange listener
  useEffect(() => {
    const handleSelectionChange = () => {
      detectSelection();
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [detectSelection]);

  // Central command executor with focus retention
  const execCommand = (command, arg = null) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();

    try {
      document.execCommand(command, false, arg);
    } catch (err) {
      console.warn('execCommand warning:', err);
    }

    if (onChange) {
      onChange(editorRef.current.innerHTML);
    }
    saveSelection();
    detectSelection();
  };

  // Apply Block Format (Paragraph, Heading 1, 2, 3, 4, Quote)
  const applyBlockFormat = (tag) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();

    let executed = false;
    try {
      executed = document.execCommand('formatBlock', false, `<${tag}>`);
    } catch (e) {}

    if (!executed) {
      try {
        executed = document.execCommand('formatBlock', false, tag);
      } catch (e) {}
    }

    setCurrentBlock(tag);
    if (onChange) {
      onChange(editorRef.current.innerHTML);
    }
    saveSelection();
    detectSelection();
  };

  // Apply Font Size
  const applyFontSize = (size) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();

    execCommand('fontSize', size);
    setCurrentFontSize(size);
  };

  // Insert Link
  const handleLink = () => {
    saveSelection();
    const url = prompt('Enter link URL (e.g. https://missnous.com):');
    if (url) {
      restoreSelection();
      execCommand('createLink', url);
    }
  };

  // Insert Inline Image (automatically fetches Alt text from uploaded file name)
  const handleInlineImage = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      for (const file of files) {
        await insertImageFile(file);
      }
    } catch (err) {
      console.error('Image insert error:', err);
    } finally {
      e.target.value = '';
    }
  };

  // Update individual inline image Alt text directly
  const handleUpdateInlineAlt = (index, newAlt) => {
    if (!editorRef.current) return;
    const imgs = editorRef.current.querySelectorAll('img');
    const target = imgs?.[index];
    if (!target) return;
    target.setAttribute('alt', newAlt);
    if (onChange) {
      onChange(editorRef.current.innerHTML);
    }
    syncInlineImages();
  };

  // Auto-fill any inline images that are missing Alt text from filename / nearest heading / article title
  const handleAutoFillMissingAlts = () => {
    if (!editorRef.current) return;
    const imgs = Array.from(editorRef.current.querySelectorAll('img'));
    let updated = false;
    imgs.forEach((img, idx) => {
      if ((img.getAttribute('alt') || '').trim()) return;
      let resolved = filenameToAltText(img.getAttribute('src') || '');
      if (!resolved && idx > 0) {
        let anchor = img.closest('p') || img;
        let next = anchor.nextElementSibling;
        for (let i = 0; i < 3 && next; i++, next = next.nextElementSibling) {
          if (/^H[1-6]$/.test(next.tagName)) {
            resolved = next.textContent?.trim() || '';
            if (resolved) break;
          }
        }
        if (!resolved) {
          let prev = anchor.previousElementSibling;
          for (let i = 0; i < 4 && prev; i++, prev = prev.previousElementSibling) {
            if (/^H[1-6]$/.test(prev.tagName)) {
              resolved = prev.textContent?.trim() || '';
              if (resolved) break;
            }
          }
        }
      }
      if (!resolved) resolved = fallbackAlt || '';
      if (resolved) {
        img.setAttribute('alt', resolved);
        updated = true;
      }
    });
    if (updated) {
      if (onChange) onChange(editorRef.current.innerHTML);
      syncInlineImages();
    }
  };

  const currentBlockLabel = BLOCK_OPTIONS.find(b => b.value === currentBlock)?.label || 'Paragraph (P)';
  const currentBlockTag = (BLOCK_OPTIONS.find(b => b.value === currentBlock)?.tagDisplay || currentBlock).toUpperCase();

  return (
    <div className="rounded-2xl border border-[#F7D6DF] overflow-hidden bg-white shadow-xs focus-within:border-[#9E3F5C] focus-within:ring-2 focus-within:ring-[#9E3F5C]/15 transition-all">
      {/* ─── Top Inspector & Control Bar ─── */}
      <div className="p-2 sm:p-2.5 bg-[#FFF9F5] border-b border-[#F7D6DF] flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Active Format Badge & Block Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Live Block Format Badge */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#9E3F5C] text-white font-mono text-[11px] font-bold shadow-xs select-none"
            title="Current Selected Element Tag"
          >
            <Sparkles className="w-3 h-3 text-rose-200" />
            <span>FORMAT: &lt;{currentBlockTag}&gt;</span>
          </div>

          {/* Block Selector Dropdown */}
          <div className="relative">
            <select
              value={['p', 'h1', 'h2', 'h3', 'h4', 'blockquote'].includes(currentBlock) ? currentBlock : 'p'}
              onChange={(e) => applyBlockFormat(e.target.value)}
              onMouseDown={saveSelection}
              className="px-2.5 py-1 pr-6 rounded-lg bg-white border border-[#F7D6DF] text-[#2B2225] font-semibold text-xs focus:outline-none focus:border-[#9E3F5C] cursor-pointer hover:bg-[#FDF2F5] transition-colors"
              title="Change Text Block Type"
            >
              {BLOCK_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Font Size Selector */}
          <div className="flex items-center gap-1">
            <Type className="w-3.5 h-3.5 text-[#9E3F5C]" />
            <select
              value={currentFontSize}
              onChange={(e) => applyFontSize(e.target.value)}
              onMouseDown={saveSelection}
              className="px-2 py-1 pr-6 rounded-lg bg-white border border-[#F7D6DF] text-[#2B2225] text-xs font-medium focus:outline-none focus:border-[#9E3F5C] cursor-pointer hover:bg-[#FDF2F5] transition-colors"
              title="Font Size"
            >
              {FONT_SIZES.map(s => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right: Word & Character Count */}
        <div className="flex items-center gap-3 text-[11px] text-[#A09095]">
          <span><strong className="text-[#2B2225]">{wordCount}</strong> words</span>
          <span>•</span>
          <span><strong className="text-[#2B2225]">{charCount}</strong> chars</span>
        </div>
      </div>

      {/* ─── Main Action Toolbar (Buttons with onMouseDown e.preventDefault to keep focus) ─── */}
      <div className="flex flex-wrap items-center gap-1 p-2 bg-[#FDF2F5] border-b border-[#F7D6DF] text-[#2B2225]">
        {/* Bold */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('bold');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isBold ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Bold (Ctrl+B)"
        >
          <Bold className="w-4 h-4" />
        </button>

        {/* Italic */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('italic');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isItalic ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Italic (Ctrl+I)"
        >
          <Italic className="w-4 h-4" />
        </button>

        {/* Underline */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('underline');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isUnderline ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Underline (Ctrl+U)"
        >
          <Underline className="w-4 h-4" />
        </button>

        {/* Strikethrough */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('strikeThrough');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isStrike ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Strikethrough"
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#F7D6DF] mx-1"></div>

        {/* Quick Heading 2 */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyBlockFormat(currentBlock === 'h2' ? 'p' : 'h2');
          }}
          className={`p-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1 ${
            currentBlock === 'h2' ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Heading 2 (Click to toggle)"
        >
          <Heading2 className="w-4 h-4" />
        </button>

        {/* Quick Heading 3 */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyBlockFormat(currentBlock === 'h3' ? 'p' : 'h3');
          }}
          className={`p-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1 ${
            currentBlock === 'h3' ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Heading 3 (Click to toggle)"
        >
          <Heading3 className="w-4 h-4" />
        </button>

        {/* Quick Heading 4 */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyBlockFormat(currentBlock === 'h4' ? 'p' : 'h4');
          }}
          className={`p-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1 ${
            currentBlock === 'h4' ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Heading 4 (Click to toggle)"
        >
          <Heading4 className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#F7D6DF] mx-1"></div>

        {/* Bullet List */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('insertUnorderedList');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isListUl ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Bullet List"
        >
          <List className="w-4 h-4" />
        </button>

        {/* Numbered List */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('insertOrderedList');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isListOl ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        {/* Quote */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyBlockFormat(currentBlock === 'blockquote' ? 'p' : 'blockquote');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            currentBlock === 'blockquote' ? 'bg-[#9E3F5C] text-white shadow-xs' : 'hover:bg-white text-[#2B2225] hover:text-[#9E3F5C]'
          }`}
          title="Quote Block"
        >
          <Quote className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#F7D6DF] mx-1"></div>

        {/* Alignment */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('justifyLeft');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Align Left"
        >
          <AlignLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('justifyCenter');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Align Center"
        >
          <AlignCenter className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('justifyRight');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Align Right"
        >
          <AlignRight className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#F7D6DF] mx-1"></div>

        {/* Link */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            handleLink();
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Insert Link"
        >
          <LinkIcon className="w-4 h-4" />
        </button>

        {/* Inline Image */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => fileInputRef.current?.click()}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Insert Inline Image (Alt text auto-generated from filename)"
        >
          <ImageIcon className="w-4 h-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleInlineImage}
        />

        {/* Remove Formatting */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('removeFormat');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Clear Formatting"
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#F7D6DF] mx-1"></div>

        {/* Undo */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('undo');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Undo (Ctrl+Z)"
        >
          <Undo className="w-4 h-4" />
        </button>

        {/* Redo */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('redo');
          }}
          className="p-1.5 rounded-lg hover:bg-white hover:text-[#9E3F5C] transition-colors cursor-pointer"
          title="Redo (Ctrl+Y)"
        >
          <Redo className="w-4 h-4" />
        </button>
      </div>

      {/* ─── Sticky Selected Image Alt Editor (Opens automatically on upload or clicking any image) ─── */}
      {selectedImgIndex !== null && inlineImages[selectedImgIndex] && (
        <div className="px-3.5 py-2.5 bg-[#FFF9F5] border-b border-[#F7D6DF] flex flex-wrap items-center gap-3">
          <img
            src={inlineImages[selectedImgIndex].src}
            alt={inlineImages[selectedImgIndex].alt || `Image ${selectedImgIndex + 1}`}
            className="w-9 h-9 rounded-lg object-cover border border-[#9E3F5C]/40 flex-shrink-0"
          />
          <div className="flex-1 min-w-[200px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold text-[#9E3F5C]">
                Image #{selectedImgIndex + 1} Alt Text (SEO)
              </span>
              {lastAutoImgNotice && (
                <span className="text-[10px] text-emerald-700 font-medium truncate max-w-xs">
                  {lastAutoImgNotice}
                </span>
              )}
            </div>
            <input
              type="text"
              value={inlineImages[selectedImgIndex].alt}
              onChange={(e) => handleUpdateInlineAlt(selectedImgIndex, e.target.value)}
              placeholder="Auto-generated from filename — edit manually here anytime..."
              className="w-full px-3 py-1.5 rounded-lg border border-[#F7D6DF] bg-white text-xs text-[#2B2225] focus:outline-none focus:border-[#9E3F5C] focus:ring-1 focus:ring-[#9E3F5C]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedImgIndex(null);
              setLastAutoImgNotice('');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#9E3F5C] text-white text-[11px] font-bold hover:bg-[#7C2F47] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* ─── Editable Article Body ─── */}
      <div
        ref={editorRef}
        contentEditable
        onInput={() => {
          detectSelection();
          if (onChange && editorRef.current) {
            onChange(editorRef.current.innerHTML);
          }
        }}
        onPaste={handlePaste}
        onDrop={handleDrop}
        onKeyUp={detectSelection}
        onMouseUp={detectSelection}
        onClick={(e) => {
          detectSelection();
          if (e.target && e.target.tagName === 'IMG' && editorRef.current) {
            const imgs = Array.from(editorRef.current.querySelectorAll('img'));
            const idx = imgs.indexOf(e.target);
            if (idx >= 0) {
              setSelectedImgIndex(idx);
              setLastAutoImgNotice('');
            }
          } else {
            setSelectedImgIndex(null);
          }
        }}
        onFocus={detectSelection}
        style={{ minHeight }}
        data-placeholder={placeholder}
        className="blog-article-content p-4 sm:p-6 text-[#2B2225] font-sans focus:outline-none overflow-y-auto max-h-[620px] [&_img]:cursor-pointer hover:[&_img]:ring-2 hover:[&_img]:ring-[#9E3F5C]/50"
      />

      {/* ─── Bottom Status & Node Breadcrumb ─── */}
      <div className="px-4 py-2 bg-[#FFF9F5] border-t border-[#F7D6DF] flex flex-wrap items-center justify-between text-[11px] text-[#A09095]">
        <div className="flex items-center gap-2">
          <span>Active Block:</span>
          <span className="font-mono font-bold text-[#9E3F5C] bg-[#FDF2F5] px-2 py-0.5 rounded border border-[#F7D6DF]">
            &lt;{currentBlockTag}&gt; - {currentBlockLabel}
          </span>
        </div>
        <div className="text-[10px] text-[#A09095] hidden sm:block">
          Uploading or dropping images automatically sets Alt text from the image file name
        </div>
      </div>

      {/* ─── Inline Article Images Alt Text Inspector ─── */}
      {inlineImages.length > 0 && (
        <div className="p-3.5 sm:p-4 bg-[#FDF2F5]/65 border-t border-[#F7D6DF] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-3.5 h-3.5 text-[#9E3F5C]" />
              <span className="text-xs font-bold text-[#2B2225]">
                Article Images &amp; Alt Text ({inlineImages.length})
              </span>
              <span className="text-[10px] text-[#76646A] hidden sm:inline">
                (Auto-fetched from filename on upload; editable below)
              </span>
            </div>
            {inlineImages.some(img => !img.alt.trim()) && (
              <button
                type="button"
                onClick={handleAutoFillMissingAlts}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#9E3F5C] hover:bg-[#7C2F47] text-white text-[10px] font-bold transition-colors cursor-pointer shadow-xs"
              >
                <Wand2 className="w-3 h-3" />
                Auto-fill Missing Alt
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {inlineImages.map((img) => {
              const hasAlt = Boolean(img.alt.trim());
              return (
                <div
                  key={`${img.index}-${img.src.slice(0, 32)}`}
                  className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#F7D6DF]"
                >
                  <img
                    src={img.src}
                    alt={img.alt || `Article image ${img.index + 1}`}
                    className="w-10 h-10 rounded-lg object-cover border border-[#F7D6DF] flex-shrink-0 bg-[#FDF2F5]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold text-[#5A4B50]">
                        Inline Image #{img.index + 1}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          hasAlt
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {hasAlt ? 'Alt OK' : 'Missing Alt'}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={img.alt}
                      onChange={(e) => handleUpdateInlineAlt(img.index, e.target.value)}
                      placeholder="Enter SEO alt text for this image..."
                      className="w-full px-2.5 py-1 rounded-lg border border-[#F7D6DF] bg-[#FFF9F5] text-xs text-[#2B2225] placeholder:text-[#A09095] focus:outline-none focus:border-[#9E3F5C]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

