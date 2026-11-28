/* Karen VPN — UI translations.  © 2026 Karen
 * _t('<Vietnamese text {0}>', x): the Vietnamese text is the key; translations are in i18n-data.js (generated).
 * Language: Karen's UI language (window.karenVPN.uiLang) inside Karen; the browser language elsewhere.
 * Missing → English → Vietnamese, so nothing is ever blank. */
(() => {
  'use strict';
  const G = globalThis;
  const DATA = G.KVPN_I18N || {};
  const LOCALES = { vi: 'vi-VN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', th: 'th-TH', id: 'id-ID' };
  function detect() {
    let l = '';
    try { if (G.karenVPN && G.karenVPN.uiLang) l = G.karenVPN.uiLang; } catch {}
    if (!l) l = (G.navigator && G.navigator.language) || 'en';
    if (LOCALES[l]) return l;
    if (/^zh/i.test(l)) return /TW|HK|MO|Hant/i.test(l) ? 'zh-TW' : 'zh-CN';
    const base = l.split('-')[0];
    return LOCALES[base] ? base : 'en';
  }
  const lang = detect();
  const dict = lang === 'vi' ? {} : Object.assign({}, DATA.en || {}, DATA[lang] || {});
  G.KVPN_LANG = lang;
  G.KVPN_LOCALE = LOCALES[lang];
  G._t = function _t(key, ...args) {
    const s = dict[key] != null ? dict[key] : key;
    return args.length ? String(s).replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? String(args[i]) : m)) : String(s);
  };
  G.applyI18nDom = function applyI18nDom(root) {
    if (!G.document) return;
    root = root || G.document;
    G.document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = G._t(e.dataset.i18n); });
    root.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = G._t(e.dataset.i18nTitle); });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((e) => { e.placeholder = G._t(e.dataset.i18nPlaceholder); });
  };
})();
