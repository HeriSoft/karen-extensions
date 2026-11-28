/* Karen VPN — UI helpers shared by popup and options.  © 2026 Karen */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const svg = (d, w = 1.9) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  power: svg('<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>', 2.4),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  chev: svg('<path d="m9 6 6 6-6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  back: svg('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>'),
  reload: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  bolt: svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5z"/>'),
  shield: svg('<path d="M12 3 5 6v5.5c0 4.4 3 8.1 7 9.5 4-1.4 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  wave: svg('<path d="M2 12h3l3-7 4 14 3-9 2 2h5"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l3 3"/>'),
  desktop: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  gem: svg('<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 6 3-6M12 21 9 9M12 21l3-12"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
};

function ccBadge(cc, size = '') {
  cc = (cc || '??').toUpperCase();
  let hash = 0; for (const c of cc) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const hue = Math.abs(hash) % 360;
  return h('span', { class: 'cc ' + size, style: `--h:${hue}` }, cc === '??' ? '•' : cc);
}
const fmtDur = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};
const ago = (t) => {
  if (!t) return _t('chưa tải');
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? _t('vừa xong') : m < 60 ? _t("{0} phút trước", m) : m < 1440 ? _t("{0} giờ trước", Math.round(m / 60)) : _t("{0} ngày trước", Math.round(m / 1440));
};
function toast(msg, kind = '') {
  $$('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast ' + kind }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

/* Remote: in Karen the page drives the connection itself (window.karenVPN);
   in Chrome the background service worker does, so it survives the popup closing. */
const VIA_BG = KVPN.platform === 'Chrome';
const stepListeners = new Set();
const probeListeners = new Set();
if (VIA_BG) {
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.evt === 'step') stepListeners.forEach((f) => f(m.step));
    if (m?.evt === 'probe') probeListeners.forEach((f) => f(m.key, m.info));
  });
}
async function bg(cmd, extra = {}) {
  const r = await chrome.runtime.sendMessage({ cmd, ...extra });
  if (!r) throw new Error(_t('Không liên lạc được với Karen VPN'));
  if (!r.ok) throw new Error(r.error);
  return r.r;
}
const Remote = {
  state: () => (VIA_BG ? bg('state') : KVPN.state()),
  connect: (target, onStep) => {
    if (!VIA_BG) return KVPN.connect(target, onStep);
    stepListeners.add(onStep);
    return bg('connect', { target }).finally(() => stepListeners.delete(onStep));
  },
  disconnect: () => (VIA_BG ? bg('disconnect') : KVPN.disconnect()),
  cancel: () => (VIA_BG ? bg('cancel') : KVPN.cancel()),
  reapply: () => (VIA_BG ? bg('reapply') : KVPN.reapply()),
  freeList: (force) => (VIA_BG ? bg('freeList', { force }) : KVPN.freeList(force)),
  probePremium: (onResult) => {
    if (!VIA_BG) return KVPN.probePremium(onResult);
    probeListeners.add(onResult);
    return bg('probePremium').finally(() => probeListeners.delete(onResult));
  },
  openOptions() {
    const url = chrome.runtime.getURL('options.html');
    if (globalThis.karenVPN) return karenVPN.openTab(url);
    if (chrome.runtime.openOptionsPage) return chrome.runtime.openOptionsPage();
    window.open(url);
  },
};

// translate static HTML (popup/options load this script at the end of <body>)
if (globalThis.document) applyI18nDom();
