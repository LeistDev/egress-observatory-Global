/**
 * Runtime localisation layer.
 *
 * The app renders Chinese text from many modules. Instead of rewriting the scoring
 * engine, this module translates the rendered text and translatable attributes with
 * a dictionary keyed by a normalised Chinese template. Numbers, IPs and versions are
 * replaced by {0}, {1}, ... placeholders before lookup, so one entry covers every
 * concrete value. Anything not in the dictionary is left untouched.
 */
import { EN } from './i18n-en.js';
import { RU } from './i18n-ru.js';
import { FRAG_EN, FRAG_RU } from './i18n-frag.js';

export const LANGS = ['zh', 'en', 'ru'];
export const LANG_NAMES = { zh: '中文', en: 'English', ru: 'Русский' };
const STORAGE = 'egress-lang';
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const DICTS = { en: EN, ru: RU };
// Fragment fallback for the rare sentence that is assembled from several static
// pieces at runtime. Filled only where scenario coverage leaves a gap.
const FRAGMENTS = { en: FRAG_EN, ru: FRAG_RU };

// The same sentence can use ASCII or fullwidth punctuation depending on the
// render path. Canonicalise punctuation on both the dictionary keys and the
// rendered text so one entry covers both spellings.
const PUNCT = {
  '：': ':', '，': ',', '、': ',', '。': '.', '；': ';', '！': '!', '？': '?',
  '（': '(', '）': ')', '【': '[', '】': ']', '「': '"', '」': '"',
  '“': '"', '”': '"', '‘': "'", '’': "'", '－': '-', '−': '-', '–': '-', '—': '-',
  '～': '~', '　': ' ',
};
const PUNCT_RE = new RegExp(`[${Object.keys(PUNCT).join('')}]`, 'g');
function canon(text) {
  return text.replace(PUNCT_RE, char => PUNCT[char]).replace(/[\u200b\u200e\u200f\ufeff]/g, '');
}
const canonCache = {};
// Timestamps in source tooltips vary with the run (and were captured with
// different placeholders), so they are removed before lookup and appended back.
const TS_RE = /(?:\{\d+\}|\d{1,4})-(?:\{\d+\}|\d{1,2})-(?:\{\d+\}|\d{1,2})T(?:\{\d+\}|\d{1,2}):(?:\{\d+\}|\d{1,2}):(?:\{\d+\}|\d{1,2})\.\d+Z/g;
function stripTimestamps(text) {
  const found = [];
  const clean = text.replace(TS_RE, match => { found.push(match); return ' '; }).replace(/\s+/g, ' ').trim();
  return { clean, found };
}
function renumber(text, mapping) {
  return text.replace(/\{(\d+)\}/g, (whole, index) => (mapping.has(index) ? `{${mapping.get(index)}}` : whole));
}
function canonDict(langCode) {
  if (canonCache[langCode]) return canonCache[langCode];
  const out = Object.create(null);
  for (const [key, value] of Object.entries(DICTS[langCode] || {})) {
    const cleanKey = stripTimestamps(key).clean;
    const cleanValue = stripTimestamps(value).clean;
    const mapping = new Map();
    let next = 0;
    const newKey = cleanKey.replace(/\{(\d+)\}/g, (whole, index) => {
      if (!mapping.has(index)) mapping.set(index, String(next++));
      return `{${mapping.get(index)}}`;
    });
    out[canon(newKey)] = renumber(cleanValue, mapping);
  }
  canonCache[langCode] = out;
  return out;
}

// Same tokenisation used when the dictionary was captured from the live page:
// an IPv4, an IPv6, or a standalone number (not part of a word, version or /prefix).
const TOKEN = /\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[0-9a-fA-F]{1,4}(?::[0-9a-fA-F]{0,4}){2,7}\b|(?<![A-Za-z0-9/])\d+(?:[.,]\d+)?(?![A-Za-z0-9])/g;

export function normalize(text) {
  const values = [];
  const key = text.replace(TOKEN, match => {
    const index = values.length;
    values.push(match);
    return `{${index}}`;
  });
  return { key, values };
}

function format(template, values) {
  return template.replace(/\{(\d+)\}/g, (whole, index) => values[Number(index)] ?? whole);
}

function guessLanguage() {
  const requested = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(requested)) {
    try { localStorage.setItem(STORAGE, requested); } catch { /* private mode */ }
    return requested;
  }
  try {
    const saved = localStorage.getItem(STORAGE);
    if (LANGS.includes(saved)) return saved;
  } catch { /* private mode */ }
  const tag = String(navigator.language || 'en').toLowerCase();
  if (tag.startsWith('zh')) return 'zh';
  if (tag.startsWith('ru')) return 'ru';
  return 'en';
}

export const lang = guessLanguage();

const fragDictCache = {};
const fragKeyCache = {};
function fragmentDict(langCode) {
  if (!fragDictCache[langCode]) {
    const out = Object.create(null);
    for (const [key, value] of Object.entries(FRAGMENTS[langCode] || {})) out[canon(key)] = value;
    fragDictCache[langCode] = out;
  }
  return fragDictCache[langCode];
}
function sortedFragments(langCode) {
  if (!fragKeyCache[langCode]) {
    fragKeyCache[langCode] = Object.keys(fragmentDict(langCode)).sort((a, b) => b.length - a.length);
  }
  return fragKeyCache[langCode];
}
function cleanupFragments(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?%)\]}»”’])/g, '$1')
    .replace(/([([{«“‘])\s+/g, '$1')
    .trim();
}
function fragmentTranslate(langCode, text) {
  const dict = fragmentDict(langCode);
  const keys = sortedFragments(langCode);
  if (!keys.length) return null;
  const source = canon(text);
  let out = '';
  let changed = false;
  for (let i = 0; i < source.length;) {
    let hit = null;
    for (const key of keys) {
      if (source.startsWith(key, i)) { hit = key; break; }
    }
    if (hit) { out += dict[hit] + ' '; i += hit.length; changed = true; }
    else out += source[i++];
  }
  return changed ? cleanupFragments(canon(out)) : null;
}

/** Translate one trimmed string; returns null when no rule matches. */
export function translate(text) {
  if (lang === 'zh' || !CJK.test(text)) return null;
  const dict = canonDict(lang);
  if (!dict) return null;
  const { clean, found } = stripTimestamps(text);
  const source = clean || text;
  const { key, values } = normalize(source);
  const lookup = canon(key);
  let out = null;
  if (Object.hasOwn(dict, lookup)) out = format(dict[lookup], values);
  else {
    const plain = canon(source);
    if (Object.hasOwn(dict, plain)) out = format(dict[plain], values);
    else out = fragmentTranslate(lang, source);
  }
  if (out != null && found.length) out = `${out} · ${found.join(' · ')}`;
  return out;
}

function translateTextNode(node) {
  const raw = node.nodeValue;
  if (!raw || !CJK.test(raw)) return;
  const lead = raw.match(/^\s*/)[0];
  const trail = raw.match(/\s*$/)[0];
  const core = raw.trim().replace(/\s+/g, ' ');
  const out = translate(core);
  if (out != null && out !== core) node.nodeValue = lead + out + trail;
}

function translatableContent(el) {
  if (!(el instanceof Element) || el.tagName !== 'META') return false;
  const name = el.getAttribute('name') || '';
  const property = el.getAttribute('property') || '';
  return name === 'description' || name.startsWith('og:') || name.startsWith('twitter:');
}

function translateAttribute(el, name) {
  if (!(el instanceof Element)) return;
  if (name === 'content' && !translatableContent(el)) return;
  const value = el.getAttribute(name);
  if (!value || !CJK.test(value)) return;
  const out = translate(value.trim().replace(/\s+/g, ' '));
  if (out != null) el.setAttribute(name, out);
}

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'data-tip', 'content'];

function translateTree(root) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) { translateTextNode(root); return; }
  if (!(root instanceof Element || root instanceof Document || root instanceof DocumentFragment)) return;
  if (root instanceof Element) {
    for (const name of ATTRS) translateAttribute(root, name);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) translateTextNode(node);
  if (root.querySelectorAll) {
    for (const el of root.querySelectorAll('*')) {
      for (const name of ATTRS) translateAttribute(el, name);
    }
  }
}

let observer = null;
function startObserver() {
  if (observer) return;
  observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) translateTree(node);
      } else if (mutation.type === 'characterData') {
        translateTextNode(mutation.target);
      } else if (mutation.type === 'attributes') {
        translateAttribute(mutation.target, mutation.attributeName);
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ATTRS,
  });
}

function syncSelectors() {
  for (const select of document.querySelectorAll('.lang-select')) {
    if (select.value !== lang) select.value = lang;
  }
}

function bindSelectors() {
  for (const select of document.querySelectorAll('.lang-select')) {
    if (select.dataset.bound) continue;
    select.dataset.bound = '1';
    select.addEventListener('change', () => {
      try { localStorage.setItem(STORAGE, select.value); } catch { /* private mode */ }
      const url = new URL(location.href);
      url.searchParams.set('lang', select.value);
      location.href = url.href;
    });
  }
}

function boot() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  translateTree(document.body);
  translateTree(document.head);
  startObserver();
  bindSelectors();
  syncSelectors();
}

export function t(text) {
  const out = translate(text);
  return out == null ? text : out;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

// Expose for debugging and for modules that want an explicit translation.
window.egressI18n = { lang, translate: t };