/**
 * Runtime localisation layer.
 *
 * The app renders Chinese text from many modules. Instead of rewriting the scoring
 * engine, this module translates the rendered text and translatable attributes with
 * a dictionary keyed by a normalised Chinese template. Numbers, IPs and versions are
 * replaced by {0}, {1}, ... placeholders before lookup, so one entry covers every
 * concrete value. Anything not in the dictionary is left untouched.
 */
export const LANGS = ['zh', 'en', 'ru'];
export const LANG_NAMES = { zh: '中文', en: 'English', ru: 'Русский' };
// Text drawn by CSS pseudo-elements cannot be translated as DOM text, so it is
// supplied through a custom property that the head gate and boot() update.
const PENDING_LABEL = { en: 'Waiting for results', ru: 'Ожидание результатов', zh: '等待检测结果' };
const STORAGE = 'egress-lang';
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const DICTS = { en: null, ru: null };
// Fragment fallback for the rare sentence that is assembled from several static
// pieces at runtime. Filled only where scenario coverage leaves a gap.
const FRAGMENTS = { en: null, ru: null };

// The same sentence can use ASCII or fullwidth punctuation depending on the
// render path. Canonicalise punctuation on both the dictionary keys and the
// rendered text so one entry covers both spellings.
const PUNCT = {
  '：': ':', '，': ',', '、': ',', '。': '.', '；': ';', '！': '!', '？': '?',
  '（': '(', '）': ')', '【': '[', '】': ']', '「': '"', '」': '"',
  '“': '"', '”': '"', '‘': "'", '’': "'", '－': '-', '−': '-', '–': '-', '—': '-',
  '…': '...', '～': '~', '　': ' ',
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
  if (typeof window !== 'undefined' && LANGS.includes(window.__egressLang)) return window.__egressLang;
  const requested = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(requested)) {
    try { localStorage.setItem(STORAGE, requested); } catch { /* private mode */ }
    return requested;
  }
  try {
    const saved = localStorage.getItem(STORAGE);
    if (LANGS.includes(saved)) return saved;
  } catch { /* private mode */ }
  return 'en';
}

export const lang = guessLanguage();

// Download only the dictionary for the active language. The locale files are
// ~180–250 KB each, and the first paint waits for this module, so loading the
// unused one would only delay translation. Chinese is the source language and
// needs no dictionary at all.
if (lang === 'en' || lang === 'ru') {
  const dictModule = await import(lang === 'en' ? './i18n-en.js' : './i18n-ru.js');
  DICTS[lang] = lang === 'en' ? dictModule.EN : dictModule.RU;
  const fragModule = await import('./i18n-frag.js');
  FRAGMENTS[lang] = lang === 'en' ? fragModule.FRAG_EN : fragModule.FRAG_RU;
}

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

const TYPE_NAMES = {
  '运营商宽带': ['carrier broadband', 'широкополосный оператор'],
  '移动网络': ['mobile network', 'мобильная сеть'],
  '商业宽带': ['business broadband', 'бизнес-интернет'],
  '企业宽带': ['business broadband', 'бизнес-интернет'],
  '教育网': ['education network', 'образовательная сеть'],
  '政府网': ['government network', 'государственная сеть'],
  '机房': ['datacenter', 'дата-центр'],
  'CDN': ['CDN', 'CDN'],
  '骨干网': ['backbone', 'магистральная сеть'],
};
const VOTE_VERBS = {
  '命中': ['hit', 'совпадение'],
  '标记机房': ['flagged datacenter', 'отметили дата-центр'],
  '标记代理': ['flagged proxy', 'отметили прокси'],
  '标记 VPN': ['flagged VPN', 'отметили VPN'],
  '标记移动网络': ['flagged mobile network', 'отметили мобильную сеть'],
  '标记移动': ['flagged mobile', 'отметили мобильный'],
  '标记家宽': ['flagged home broadband', 'отметили домашний интернет'],
  '标记商业宽带': ['flagged business broadband', 'отметили бизнес-интернет'],
  '标记爬虫': ['flagged crawler', 'отметили краулер'],
  '标记滥用': ['flagged abuse', 'отметили злоупотребления'],
  '标记中继': ['flagged relay', 'отметили ретранслятор'],
};

function typeName(value, index) {
  return TYPE_NAMES[value]?.[index] ?? value;
}

/**
 * Score tooltips are assembled from counted votes, certainty and ASN reputation.
 * Translating the whole live sentence through a phrase table produces broken grammar,
 * so these patterns are rewritten as whole sentences, keeping the numbers and names.
 */
function scoreDetailTranslate(text, langCode) {
  const index = langCode === 'en' ? 0 : 1;
  let out = canon(text);
  const before = out;
  out = out.replace(/(\d+)\/(\d+) (来源[^:]*):([^·]+?) · (加权占比 (\d+)%|直接确认)/g, (whole, yes, of, verb, sources, share, pct) => {
    const key = verb.replace(/^来源/, '');
    const label = VOTE_VERBS[key]?.[index] || key;
    const shareText = share === '直接确认'
      ? (index === 0 ? 'directly confirmed' : 'подтверждено напрямую')
      : (index === 0 ? `weighted share ${pct}%` : `взвешенная доля ${pct}%`);
    return index === 0
      ? `${yes}/${of} sources ${label}: ${sources} · ${shareText}`
      : `${yes}/${of} источников ${label}: ${sources} · ${shareText}`;
  });
  out = out.replace(/按 (\d+)% 计:/g, (whole, pct) => (index === 0 ? `counted at ${pct}%: ` : `учтено на ${pct}%: `));
  out = out.replace(/类型标签确定度 (\d+)%/g, (whole, pct) => (index === 0 ? `type label certainty ${pct}%` : `уверенность метки типа ${pct}%`));
  out = out.replace(/类型确定度 (\d+)%/g, (whole, pct) => (index === 0 ? `type confidence ${pct}%` : `уверенность типа ${pct}%`));
  out = out.replace(/([^;:]+?) 信誉(良好|优异)\(滥用密度为全网平均的 ([\d.]+) 倍[、,]([^)]+)\)/g, (whole, asn, kind, ratio, details) => {
    const detailText = details.split(/[,、]/).map(part => {
      const value = part.trim();
      const bot = value.match(/^机器流量 ([\d.]+)%$/);
      if (bot) return index === 0 ? `bot traffic ${bot[1]}%` : `трафик ботов ${bot[1]}%`;
      const registered = value.match(/^注册 (\d+) 年$/);
      if (registered) return index === 0 ? `registered ${registered[1]} years ago` : `зарегистрирован ${registered[1]} лет назад`;
      return typeName(value, index);
    }).join(index === 0 ? ', ' : ', ');
    const label = index === 0
      ? (kind === '优异' ? 'excellent reputation' : 'has a good reputation')
      : (kind === '优异' ? 'отличная репутация' : 'хорошая репутация');
    return index === 0
      ? `${asn.trim()} ${label} (abuse density ${ratio}× the internet average, ${detailText})`
      : `у ${asn.trim()} ${label} (плотность злоупотреблений в ${ratio} раза выше среднего, ${detailText})`;
  });
  out = out.replace(/,这项可能是误判/g, index === 0 ? ', so this may be a false positive' : ', это может быть ложным срабатыванием');
  out = out.replace(/IP 类型中机房占 (\d+)%/g, (whole, pct) => (index === 0 ? `datacenter accounts for ${pct}% of the IP type` : `дата-центр составляет ${pct}% типа IP`));
  out = out.replace(/滥用密度为全网平均的 ([\d.]+) 倍/g, (whole, ratio) => (index === 0 ? `abuse density ${ratio}× the internet average` : `плотность злоупотреблений в ${ratio} раза выше среднего`));
  out = out.replace(/机器流量 ([\d.]+)%/g, (whole, pct) => (index === 0 ? `bot traffic ${pct}%` : `трафик ботов ${pct}%`));
  out = out.replace(/注册 (\d+) 年/g, (whole, years) => (index === 0 ? `registered ${years} years ago` : `зарегистрирован ${years} лет назад`));
  out = out.replace(/直接确认/g, index === 0 ? 'directly confirmed' : 'подтверждено напрямую');
  out = out.replace(/类型确定度 (\d+)%,ASN 类型未确认,没有匿名或滥用记录;网站很少整段封禁这类地址/g, (whole, pct) => (
    index === 0
      ? `Type certainty ${pct}%, the ASN type is unconfirmed, and there are no anonymity or abuse records; sites rarely block whole ranges like this`
      : `Уверенность типа ${pct}%, тип ASN не подтверждён, записей об анонимности или злоупотреблениях нет; сайты редко блокируют такие диапазоны целиком`
  ));
  for (const [zh, names] of Object.entries(TYPE_NAMES)) out = out.split(zh).join(names[index]);
  if (out === before) return null;
  const cleaned = cleanupFragments(out).replace(/;(\S)/g, '; $1').replace(/(\S)\?/g, '$1 ?');
  return CJK.test(cleaned) ? null : cleaned;
}

function enPlural(text) {
  const pick = (n, one, many) => Number(n) === 1 ? one : many;
  return text
    .replace(/No record (\d+) source(s)?\b/g, (whole, n) => `No record for ${n} ${pick(n, 'source', 'sources')}`)
    .replace(/(?<!\/)(\d+) sources\b/g, (whole, n) => `${n} ${pick(n, 'source', 'sources')}`)
    .replace(/(?<!\/)(\d+) source\b/g, (whole, n) => `${n} ${pick(n, 'source', 'sources')}`);
}

function ruPlural(text) {
  const pick = (n, one, few, many) => {
    const mod100 = Math.abs(n) % 100;
    const mod10 = mod100 % 10;
    return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
  };
  return text
    .replace(/(?<!\/)(\d+) источников/g, (whole, n) => `${n} ${pick(Number(n), 'источник', 'источника', 'источников')}`)
    .replace(/(?<!\/)(\d+) баллов/g, (whole, n) => `${n} ${pick(Number(n), 'балл', 'балла', 'баллов')}`)
    .replace(/(?<![/\d])1 источник не отметили/g, '1 источник не отметил')
    .replace(/(?<!\/)(\d+) часов/g, (whole, n) => `${n} ${pick(Number(n), 'час', 'часа', 'часов')}`)
    .replace(/(?<!\/)(\d+) минут/g, (whole, n) => `${n} ${pick(Number(n), 'минута', 'минуты', 'минут')}`)
    .replace(/(?<!\/)(\d+) дней/g, (whole, n) => `${n} ${pick(Number(n), 'день', 'дня', 'дней')}`)
    .replace(/(?<!\/)(\d+) взвешенных источников/g, (whole, n) => `${n} ${pick(Number(n), 'взвешенный источник', 'взвешенных источника', 'взвешенных источников')}`)
    .replace(/Нет (\d+) источника/g, (whole, n) => `Нет ${n} ${pick(Number(n), 'источника', 'источников', 'источников')}`)
    .replace(/Нет записи (\d+) источник/g, (whole, n) => `Нет записи ${n} ${pick(Number(n), 'источника', 'источников', 'источников')}`);
}

/** Translate one trimmed string; returns null when no rule matches. */
export function translate(text) {
  if (lang === 'zh' || !CJK.test(text)) return null;
  if (text === '中文') return null;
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
    else out = scoreDetailTranslate(source, lang) ?? fragmentTranslate(lang, source);
  }
  if (out != null && found.length) out = `${out} · ${found.join(' · ')}`;
  if (out != null && lang === 'en') out = enPlural(out);
  if (out != null && lang === 'ru') out = ruPlural(out);
  return out;
}

function translateTextNode(node) {
  const raw = node.nodeValue;
  if (!raw || !CJK.test(raw) || skippable(node)) return;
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
  if (!(el instanceof Element) || skippable(el)) return;
  if (name === 'content' && !translatableContent(el)) return;
  const value = el.getAttribute(name);
  if (!value || !CJK.test(value)) return;
  if (name === 'data-tip') {
    const flat = translate(value.trim().replace(/\s+/g, ' '));
    if (flat != null) el.setAttribute(name, value.includes('\n') ? flat.replace(/\s\?\s/, '\n? ') : flat);
    return;
  }
  const out = translate(value.trim().replace(/\s+/g, ' '));
  if (out != null) el.setAttribute(name, out);
}

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'data-tip', 'content'];
const SKIP_SELECTOR = '[data-i18n-skip]';
function skippable(node) {
  const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  return Boolean(el?.closest?.(SKIP_SELECTOR));
}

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

function setLanguage(value) {
  if (!LANGS.includes(value)) return;
  try { localStorage.setItem(STORAGE, value); } catch { /* private mode */ }
  const url = new URL(location.href);
  url.searchParams.set('lang', value);
  location.href = url.href;
}

function closeMenus(except = null) {
  for (const switcher of document.querySelectorAll('[data-lang-switch]')) {
    const menu = switcher.querySelector('.lang-menu');
    const trigger = switcher.querySelector('.lang-trigger');
    if (!menu || menu === except) continue;
    menu.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
  }
}

function syncSwitchers() {
  for (const current of document.querySelectorAll('.lang-current')) current.textContent = LANG_NAMES[lang];
  for (const button of document.querySelectorAll('[data-lang]')) {
    const selected = button.dataset.lang === lang;
    button.classList.toggle('is-current', selected);
    if (button.getAttribute('role') === 'option') button.setAttribute('aria-selected', String(selected));
    else button.setAttribute('aria-pressed', String(selected));
  }
}

function bindSwitchers() {
  for (const switcher of document.querySelectorAll('[data-lang-switch]')) {
    if (switcher.dataset.bound) continue;
    switcher.dataset.bound = '1';
    const trigger = switcher.querySelector('.lang-trigger');
    const menu = switcher.querySelector('.lang-menu');
    trigger?.addEventListener('click', event => {
      event.stopPropagation();
      const open = menu.hidden;
      closeMenus(open ? menu : null);
      menu.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('button')?.focus();
    });
    menu?.addEventListener('click', event => {
      const button = event.target.closest('[data-lang]');
      if (button) setLanguage(button.dataset.lang);
    });
  }
  for (const button of document.querySelectorAll('.lang-options [data-lang]')) {
    if (button.dataset.bound) continue;
    button.dataset.bound = '1';
    button.addEventListener('click', () => setLanguage(button.dataset.lang));
  }
  document.addEventListener('click', () => closeMenus());
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenus(); });
}

function boot() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  document.documentElement.style.setProperty('--pending-label', JSON.stringify(PENDING_LABEL[lang] || PENDING_LABEL.en));
  translateTree(document.body);
  translateTree(document.head);
  startObserver();
  bindSwitchers();
  syncSwitchers();
  document.documentElement.classList.remove('i18n-loading');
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