/* Karen VPN — shared core (popup, options, background).  © 2026 Karen
 *
 * Runs on two platforms:
 *   • Karen browser  → window.karenVPN bridge (Karen's own proxy control)
 *   • Chrome / Edge  → chrome.proxy (PAC script) + chrome.privacy
 */
(() => {
  'use strict';
  const G = globalThis;
  const IS_KAREN = !!G.karenVPN;
  const HAS_CHROME_PROXY = !!(G.chrome && G.chrome.proxy && G.chrome.proxy.settings);

  const PROXYSCRAPE = 'https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&proxy_format=protocolipport&format=json';
  const DESKTOP = { scheme: 'socks5', host: '127.0.0.1', port: 10808, user: '', pass: '', name: 'Ứng dụng Karen VPN trên máy', local: true };

  const DEFAULTS = {
    mode: 'free',                 // free | premium
    country: 'auto',              // 'auto' | country code
    residentialOnly: true,        // same default as the desktop app
    hideDead: true,               // "Ẩn proxy chết"
    pingTimeout: 4000,            // desktop: ping_timeout 4.0
    protocols: ['http', 'socks4', 'socks5'],
    killSwitch: true,
    webrtc: true,
    bypass: ['localhost', '127.0.0.1', '<local>', '*.local'],
    autoRefreshHours: 6,
    sourceUrl: PROXYSCRAPE,
    premiumText: '',
    showDesktop: true,
    maxTries: 6,
    testTimeout: 10000,
  };

  const COUNTRY_VI = {
    VN: 'Việt Nam', US: 'Hoa Kỳ', JP: 'Nhật Bản', KR: 'Hàn Quốc', CN: 'Trung Quốc', HK: 'Hồng Kông', TW: 'Đài Loan',
    SG: 'Singapore', TH: 'Thái Lan', ID: 'Indonesia', MY: 'Malaysia', PH: 'Philippines', IN: 'Ấn Độ', KH: 'Campuchia',
    LA: 'Lào', BD: 'Bangladesh', PK: 'Pakistan', DE: 'Đức', FR: 'Pháp', GB: 'Anh', NL: 'Hà Lan', RU: 'Nga', UA: 'Ukraina',
    PL: 'Ba Lan', IT: 'Ý', ES: 'Tây Ban Nha', SE: 'Thụy Điển', FI: 'Phần Lan', CH: 'Thụy Sĩ', TR: 'Thổ Nhĩ Kỳ',
    BR: 'Brazil', AR: 'Argentina', MX: 'Mexico', CO: 'Colombia', CA: 'Canada', AU: 'Úc', NZ: 'New Zealand',
    EG: 'Ai Cập', ZA: 'Nam Phi', NG: 'Nigeria', KE: 'Kenya', IR: 'Iran', IQ: 'Iraq', AE: 'UAE', SA: 'Ả Rập Xê Út',
    IL: 'Israel', EC: 'Ecuador', PE: 'Peru', CL: 'Chile', VE: 'Venezuela', CZ: 'Séc', RO: 'Romania', HU: 'Hungary',
    BG: 'Bulgaria', GR: 'Hy Lạp', PT: 'Bồ Đào Nha', AT: 'Áo', BE: 'Bỉ', DK: 'Đan Mạch', NO: 'Na Uy', IE: 'Ireland',
  };
  const countryName = (cc, fallback) => COUNTRY_VI[cc] || fallback || cc || 'Không rõ';

  /* ── storage (chrome.storage.local, falls back to localStorage) ── */
  const hasChromeStorage = !!(G.chrome && G.chrome.storage && G.chrome.storage.local);
  const Store = {
    async get(key) {
      if (hasChromeStorage) return (await chrome.storage.local.get(key))[key];
      try { return JSON.parse(G.localStorage.getItem('kvpn:' + key)); } catch { return undefined; }
    },
    async set(key, value) {
      if (hasChromeStorage) return chrome.storage.local.set({ [key]: value });
      try { G.localStorage.setItem('kvpn:' + key, JSON.stringify(value)); } catch {}
    },
  };

  /* ── proxy line parsing (mirrors karen_core.parse_line) ── */
  const SCHEME_ALIAS = { https: 'http', http: 'http', socks5h: 'socks5', socks5: 'socks5', socks4: 'socks4', socks4a: 'socks4', socks: 'socks5' };
  function parseLine(raw, defaultScheme = 'http') {
    let line = String(raw || '').trim();
    if (!line || line.startsWith('#')) return null;
    let name = '';
    const hashIdx = line.indexOf(' #');
    if (hashIdx > 0) { name = line.slice(hashIdx + 2).trim(); line = line.slice(0, hashIdx); }
    line = line.split(/\s+/)[0];
    let scheme = defaultScheme, auto = true;
    const m = /^([a-zA-Z0-9]+):\/\/(.+)$/.exec(line);
    if (m) { scheme = m[1].toLowerCase(); line = m[2]; auto = false; }
    scheme = SCHEME_ALIAS[scheme];
    if (!scheme) return null;
    let user = '', pass = '', host, port;
    if (line.includes('@')) {
      const at = line.lastIndexOf('@');
      const cred = line.slice(0, at), hp = line.slice(at + 1);
      const c = cred.indexOf(':');
      user = c >= 0 ? cred.slice(0, c) : cred; pass = c >= 0 ? cred.slice(c + 1) : '';
      const p = hp.lastIndexOf(':'); host = hp.slice(0, p); port = hp.slice(p + 1);
    } else {
      const parts = line.split(':');
      if (parts.length === 2) [host, port] = parts;
      else if (parts.length === 4 && /^\d+$/.test(parts[1])) [host, port, user, pass] = parts;
      else if (parts.length === 4 && /^\d+$/.test(parts[3])) [user, pass, host, port] = parts;
      else return null;
    }
    port = Number(port); host = String(host || '').replace(/^\[|\]$/g, '');
    if (!host || !(port > 0 && port < 65536)) return null;
    return { scheme, host, port, user, pass, auto, name };
  }
  const keyOf = (p) => (p.builtin ? `karen://${p.id}` : `${p.auto ? 'auto' : p.scheme}://${p.user ? p.user + '@' : ''}${p.host}:${p.port}`);
  const labelOf = (p) => (p.builtin ? 'Karen Network' : `${p.auto ? 'auto' : p.scheme}://${p.host}:${p.port}${p.user ? ' 🔑' : ''}`);
  const ipType = (p) => (p.hosting == null ? '' : p.mobile ? 'Mobile' : p.hosting ? 'Datacenter' : 'Dân cư');

  /* ── helpers ── */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function fetchT(url, opts = {}, ms = 10000) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try { return await fetch(url, { cache: 'no-store', ...opts, signal: ac.signal }); }
    finally { clearTimeout(t); }
  }
  async function checkIp(ms = 10000) {
    const r = await fetchT('https://ipwho.is/?r=' + Math.random().toString(36).slice(2), {}, ms);
    const j = await r.json();
    if (!j.success && !j.ip) throw new Error(j.message || 'Không tra cứu được IP');
    return { ip: j.ip, country: countryName(j.country_code, j.country), countryCode: j.country_code || '', city: j.city || '', isp: j.connection?.isp || j.connection?.org || '' };
  }
  async function measurePing(ms = 8000) {
    // Real round-trip inside the tunnel to Cloudflare: the 2nd request reuses the warm connection,
    // so its time ≈ one round trip through the proxy (like the desktop app's ping).
    const rnd = () => '?r=' + Math.random().toString(36).slice(2);
    for (const base of ['https://1.1.1.1/cdn-cgi/trace', 'https://www.cloudflare.com/cdn-cgi/trace', 'https://ipwho.is/']) {
      try {
        await (await fetchT(base + rnd(), {}, ms)).text();
        const t = performance.now();
        await (await fetchT(base + rnd(), {}, ms)).text();
        return Math.round(performance.now() - t);
      } catch {}
    }
    return null;
  }

  /* ── real ping from this machine to each proxy ──
     Karen: true TCP connect time measured by Karen (like karen_core.tcp_ping).
     Chrome: time to the proxy's first answer over a direct HTTP request (close approximation). */
  const PING_TTL = 15 * 60 * 1000;
  async function fetchPing(p, ms) {
    const t = performance.now();
    try { await fetchT(`http://${p.host}:${p.port}/`, { mode: 'no-cors', credentials: 'omit', redirect: 'manual' }, ms); }
    catch (e) {
      const dt = performance.now() - t;
      if (e.name === 'AbortError' || dt >= ms) return -1;
      if (dt < 3) return null; // blocked port / instant local refusal → unknown
    }
    return Math.max(1, Math.round(performance.now() - t));
  }
  async function pingPlain(list, ms) {
    if (!list.length) return [];
    if (IS_KAREN && G.karenVPN.ping) return G.karenVPN.ping(list.map((p) => ({ host: p.host, port: p.port })), ms);
    const out = new Array(list.length); let i = 0;
    const run = async () => { while (i < list.length) { const k = i++; out[k] = await fetchPing(list[k], ms); } };
    await Promise.all(Array.from({ length: Math.min(24, list.length) }, run));
    return out;
  }
  async function pingRaw(list, ms) {
    // Karen Network servers are pinged by Karen itself (the extension never knows their address).
    const bi = [], other = [];
    list.forEach((p, i) => (p.builtin ? bi : other).push(i));
    const out = new Array(list.length).fill(null);
    if (bi.length && IS_KAREN && G.karenVPN.pingBuiltin) {
      const r = await G.karenVPN.pingBuiltin(bi.map((i) => list[i].id), ms);
      bi.forEach((i, j) => { out[i] = r[j]; });
    }
    const r2 = await pingPlain(other.map((i) => list[i]), ms);
    other.forEach((i, j) => { out[i] = r2[j]; });
    return out;
  }

  /* ── PAC for Chrome ── */
  function makePac(p, bypass, killSwitch) {
    const kind = { http: 'PROXY', https: 'HTTPS', socks4: 'SOCKS', socks5: 'SOCKS5' }[p.scheme];
    const ret = `${kind} ${p.host}:${p.port}` + (killSwitch ? '' : '; DIRECT');
    const conds = (bypass || []).map((b) => {
      if (b === '<local>') return 'isPlainHostName(host)';
      if (b.startsWith('*.')) return `dnsDomainIs(host, ${JSON.stringify(b.slice(1))})`;
      return `(host == ${JSON.stringify(b)} || dnsDomainIs(host, ${JSON.stringify('.' + b)}))`;
    });
    return `// Karen VPN — © Karen\nfunction FindProxyForURL(url, host) {\n  ${conds.length ? `if (${conds.join(' || ')}) return 'DIRECT';` : ''}\n  return ${JSON.stringify(ret)};\n}`;
  }
  const cb = (fn, arg) => new Promise((res, rej) => fn(arg, () => (chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : res())));

  /* ── platform primitives ── */
  const Platform = IS_KAREN ? {
    name: 'Karen',
    apply: (p, o, meta) => (p.builtin
      ? G.karenVPN.applyBuiltin(p.id, p.scheme, { bypass: o.bypass, killSwitch: o.killSwitch, webrtc: o.webrtc }, meta || {})
      : G.karenVPN.apply({ scheme: p.scheme, host: p.host, port: p.port, username: p.user, password: p.pass, bypass: o.bypass, killSwitch: o.killSwitch, webrtc: o.webrtc }, meta || {})),
    clear: () => G.karenVPN.clear(),
    active: async () => (await G.karenVPN.state()).connected,
    meta: (m) => G.karenVPN.meta(m),
  } : HAS_CHROME_PROXY ? {
    name: 'Chrome',
    async apply(p, o) {
      await Store.set('auth', p.user ? { host: p.host, port: p.port, user: p.user, pass: p.pass } : null);
      await cb(chrome.proxy.settings.set.bind(chrome.proxy.settings), { value: { mode: 'pac_script', pacScript: { data: makePac(p, o.bypass, o.killSwitch) } }, scope: 'regular' });
      try { await cb(chrome.privacy.network.webRTCIPHandlingPolicy.set.bind(chrome.privacy.network.webRTCIPHandlingPolicy), { value: o.webrtc ? 'disable_non_proxied_udp' : 'default' }); } catch {}
    },
    async clear() {
      await cb(chrome.proxy.settings.clear.bind(chrome.proxy.settings), { scope: 'regular' });
      await Store.set('auth', null);
      try { await cb(chrome.privacy.network.webRTCIPHandlingPolicy.clear.bind(chrome.privacy.network.webRTCIPHandlingPolicy), {}); } catch {}
    },
    async active() {
      const s = await new Promise((r) => chrome.proxy.settings.get({}, r));
      return s?.value?.mode === 'pac_script' && /Karen VPN/.test(s.value.pacScript?.data || '') && /controlled_by_this/.test(s.levelOfControl || '');
    },
    async meta() {},
  } : null;

  /* ── controller ── */
  let busy = false, cancelled = false, netMemo = null;
  const Controller = {
    platform: Platform ? Platform.name : null,
    DESKTOP, PROXYSCRAPE, countryName, parseLine, keyOf, labelOf, ipType, checkIp, measurePing,

    async settings() {
      const s = { ...DEFAULTS, ...((await Store.get('settings')) || {}) };
      // Public edition: ignore any user-supplied proxy sources, even if left over in storage.
      if (G.KVPN_EDITION === 'public' || (await this.network()).edition === 'public') {
        s.premiumText = ''; s.showDesktop = false; s.sourceUrl = PROXYSCRAPE;
      }
      return s;
    },
    async saveSettings(patch) { const s = { ...(await this.settings()), ...patch }; await Store.set('settings', s); return s; },

    async state() {
      let st = (await Store.get('state')) || { connected: false };
      if (st.connected && Platform && !(await Platform.active().catch(() => false))) {
        st = { connected: false }; await Store.set('state', st);
      }
      return { ...st, busy, platform: this.platform };
    },

    /* free list */
    async freeList(force = false) {
      const s = await this.settings();
      let cache = await Store.get('freeList');
      const age = cache ? (Date.now() - cache.at) / 3600000 : Infinity;
      if (force || !cache || (s.autoRefreshHours > 0 && age > s.autoRefreshHours)) {
        try { cache = await this.downloadFree(s.sourceUrl); }
        catch (e) { if (!cache) throw e; }
      }
      return cache;
    },
    async downloadFree(url) {
      const r = await fetchT(url || PROXYSCRAPE, {}, 30000);
      const text = await r.text();
      let items = [];
      try {
        const j = JSON.parse(text);
        items = (j.proxies || []).filter((x) => x.alive !== false).map((x) => ({
          scheme: SCHEME_ALIAS[x.protocol] || 'http', host: x.ip, port: Number(x.port),
          cc: x.ip_data?.countryCode || '??', country: x.ip_data?.country || '', city: x.ip_data?.city || '', isp: x.ip_data?.isp || '',
          hosting: x.ip_data ? !!x.ip_data.hosting : null, mobile: !!x.ip_data?.mobile,
          timeout: Math.round(x.average_timeout || x.timeout || 9999), ssl: x.ssl !== false, uptime: Math.round(x.uptime || 0),
        }));
      } catch {
        for (const l of text.split(/\r?\n/)) { const p = parseLine(l); if (p) items.push({ ...p, auto: false, cc: '??', timeout: 9999, ssl: true, hosting: null }); }
      }
      const seen = new Set();
      items = items.filter((p) => { const k = keyOf(p); if (seen.has(k)) return false; seen.add(k); return true; });
      if (!items.length) throw new Error('Nguồn proxy không trả về máy chủ nào');
      const cache = { at: Date.now(), items };
      await Store.set('freeList', cache);
      return cache;
    },
    filterFree(items, s) {
      return items.filter((p) => s.protocols.includes(p.scheme)
        && (!s.residentialOnly || p.hosting === false)
        && (p.scheme !== 'http' || p.ssl));
    },
    countries(items) {
      const map = new Map();
      for (const p of items) {
        const c = map.get(p.cc) || { cc: p.cc, name: countryName(p.cc, p.country), count: 0, best: null };
        c.count++;
        if (p.ping > 0 && (c.best == null || p.ping < c.best)) c.best = p.ping;
        map.set(p.cc, c);
      }
      return [...map.values()].sort((a, b) => (a.best ?? 1e9) - (b.best ?? 1e9) || b.count - a.count);
    },

    /* ping cache: key -> [ms (-1 = dead), measuredAt] */
    async pings() {
      const raw = (await Store.get('pings')) || {};
      const now = Date.now(), out = {};
      for (const [k, [ms, at]] of Object.entries(raw)) if (now - at < PING_TTL) out[k] = ms;
      return out;
    },
    canPing: async () => IS_KAREN || !(await Store.get('state'))?.connected, // in Chrome a direct probe would go through the proxy
    async pingMany(list, onProgress = () => {}, chunk = 128) {
      const s = await this.settings();
      const raw = (await Store.get('pings')) || {};
      let done = 0;
      for (let i = 0; i < list.length; i += chunk) {
        const part = list.slice(i, i + chunk);
        const res = await pingRaw(part, s.pingTimeout);
        const now = Date.now();
        part.forEach((p, j) => { if (res[j] != null) raw[keyOf(p)] = [res[j], now]; });
        done += part.length;
        await Store.set('pings', raw);
        onProgress(done, list.length);
      }
      const now = Date.now();
      for (const k of Object.keys(raw)) if (now - raw[k][1] > PING_TTL) delete raw[k];
      await Store.set('pings', raw);
      return this.pings();
    },
    withPing(items, pm) { return items.map((p) => ({ ...p, ping: pm[keyOf(p)] })); },
    byPing: (a, b) => (a.ping > 0 ? a.ping : a.ping === -1 ? 2e9 : 1e9) - (b.ping > 0 ? b.ping : b.ping === -1 ? 2e9 : 1e9),

    /* edition + Karen Network (built-in servers provided by the Karen browser) */
    async network() {
      if (netMemo && Date.now() - netMemo.at < 20000) return netMemo.v;
      let servers = [], browserEdition = null, pro = null, locked = !IS_KAREN;
      if (IS_KAREN && G.karenVPN.builtin) {
        try { const r = await G.karenVPN.builtin(); servers = r.servers || []; browserEdition = r.edition; pro = r.pro || null; locked = !!r.locked; } catch {}
      }
      const edition = G.KVPN_EDITION === 'public' || browserEdition === 'public' ? 'public' : 'dev';
      netMemo = { at: Date.now(), v: { edition, servers, pro, locked } };
      return netMemo.v;
    },

    /* premium list: Karen Network first; in the public edition nothing else */
    async premiumList() {
      const s = await this.settings();
      const cache = (await Store.get('premiumCache')) || {};
      const { edition, servers } = await this.network();
      const out = servers.map((b) => ({ ...b, builtin: true, premium: true, scheme: b.scheme || 'http', host: '', port: 0, user: '', pass: '' }));
      if (edition === 'public') return out.map((p) => ({ ...p, ...(cache[keyOf(p)] || {}) }));
      if (s.showDesktop) out.push({ ...DESKTOP, auto: false, premium: true });
      for (const l of String(s.premiumText || '').split(/\r?\n/)) {
        const p = parseLine(l);
        if (p) out.push({ ...p, premium: true });
      }
      const seen = new Set();
      return out.filter((p) => { const k = keyOf(p); if (seen.has(k)) return false; seen.add(k); return true; })
        .map((p) => ({ ...p, ...(cache[keyOf(p)] || {}) }));
    },

    /* connecting */
    async candidates(target, s, onStep = () => {}) {
      if (target.type === 'server') return [target.server];
      if (s.mode === 'premium') {
        const list = (await this.premiumList()).filter((p) => !p.local || target.includeLocal);
        let pm = await this.pings();
        const missing = list.filter((p) => pm[keyOf(p)] == null);
        if (missing.length && await this.canPing()) pm = await this.pingMany(missing, (d, n) => onStep({ phase: 'pinglist', done: d, total: n }));
        return this.withPing(list, pm).sort((a, b) => (a.dead ? 1 : 0) - (b.dead ? 1 : 0) || this.byPing(a, b));
      }
      const free = this.filterFree((await this.freeList()).items, s);
      const cc = target.type === 'country' ? target.cc : s.country;
      let list = free.filter((p) => !cc || cc === 'auto' || p.cc === cc);
      // Like the desktop app: pick by real ping from this machine — measure what isn't cached yet.
      let pm = await this.pings();
      const missing = list.filter((p) => pm[keyOf(p)] == null);
      if (missing.length && await this.canPing()) {
        pm = await this.pingMany(missing.slice(0, 1000), (d, n) => onStep({ phase: 'pinglist', done: d, total: n }));
      }
      return this.withPing(list, pm).filter((p) => p.ping !== -1).sort(this.byPing);
    },

    async tryServer(p, s) {
      const hasAuth = p.builtin ? p.hasAuth : !!p.user;
      const schemes = p.auto ? (hasAuth ? ['http'] : ['http', 'socks5']) : [p.scheme];
      for (const scheme of schemes) {
        if (cancelled) return null;
        // Chrome/Edge can't log in to SOCKS5 (Karen can, through its local relay) → skip there
        if (Platform.name === 'Chrome' && scheme === 'socks5' && hasAuth) continue;
        const q = { ...p, scheme };
        await Platform.apply(q, { bypass: s.bypass, killSwitch: true, webrtc: s.webrtc }, { name: 'Đang thử ' + labelOf(q), testing: true });
        await sleep(150);
        try {
          const info = await checkIp(s.testTimeout);
          const real = await Store.get('realIp');
          if (info.ip && info.ip !== real) return { proxy: { ...q, auto: false, autoFrom: p.auto }, info };
        } catch {}
      }
      return null;
    },

    async connect(target = { type: 'auto' }, onStep = () => {}) {
      if (!Platform) throw new Error('Trình duyệt này không hỗ trợ điều khiển proxy.');
      if (busy) throw new Error('Karen VPN đang bận, vui lòng đợi.');
      busy = true; cancelled = false;
      try {
        const s = await this.settings();
        const was = await this.state();
        if (!was.connected) {
          onStep({ phase: 'realip' });
          try { await Store.set('realIp', (await checkIp(8000)).ip); } catch {}
        }
        // Karen Premium: the list is downloaded from Karen's GitHub only now (Karen deletes it when it closes).
        // Karen Premium needs Karen Pro (the Pro key shared by Karen products) — checked again by Karen itself
        // Rule: Karen Network servers need Pro. (Your own proxies in the dev edition don't.)
        let locked = false;
        if (s.mode === 'premium' && IS_KAREN) {
          netMemo = null;
          const net = await this.network();
          locked = net.locked;
          const ownProxies = (await this.premiumList()).some((p) => !p.builtin);
          if (locked && (target.server?.builtin || (target.type !== 'server' && !ownProxies))) {
            throw new Error('PRO_REQUIRED: Karen Premium chỉ dành cho người dùng Pro.');
          }
        }
        if (s.mode === 'premium' && IS_KAREN && G.karenVPN.fetchNetwork && !locked && (target.type !== 'server' || target.server?.builtin)) {
          onStep({ phase: 'net' });
          try { await G.karenVPN.fetchNetwork(); } catch (e) { if (target.type === 'server') throw e; }
          netMemo = null;
        }
        const list = (await this.candidates(target, s, onStep)).slice(0, target.type === 'server' ? 1 : s.maxTries);
        if (!list.length) throw new Error(s.mode === 'premium' ? ((await this.network()).edition === 'public' ? 'Không tải được danh sách Karen Premium. Kiểm tra kết nối mạng rồi thử lại.' : 'Chưa có proxy Premium. Hãy dán nội dung ip-proxy.txt trong Cài đặt.') : 'Không có máy chủ phù hợp bộ lọc. Thử tắt “Chỉ IP dân cư” hoặc chọn quốc gia khác.');
        for (let i = 0; i < list.length; i++) {
          if (cancelled) break;
          const p = list[i];
          onStep({ phase: 'try', i: i + 1, n: list.length, server: { cc: p.cc, country: countryName(p.cc, p.country), city: p.city, label: labelOf(p) } });
          const r = await this.tryServer(p, s);
          if (r) {
            onStep({ phase: 'ping' });
            const ping = await measurePing();
            const server = {
              key: keyOf(p), scheme: r.proxy.scheme, host: p.builtin ? null : p.host, port: p.builtin ? null : p.port,
              hasAuth: p.builtin ? !!p.hasAuth : !!p.user, premium: !!p.premium, local: !!p.local, builtin: !!p.builtin, id: p.id || null,
              name: p.name || (p.local ? DESKTOP.name : ''), cc: p.cc || r.info.countryCode, ipType: ipType(p), tcpPing: p.ping > 0 ? p.ping : null,
            };
            const since = Date.now();
            const meta = { since, name: 'Karen VPN · ' + (server.name || r.info.country), ip: r.info.ip, country: r.info.country, countryCode: r.info.countryCode, city: r.info.city, isp: r.info.isp, ipType: server.ipType || '', ping };
            await Platform.apply(r.proxy, { bypass: s.bypass, killSwitch: s.killSwitch, webrtc: s.webrtc }, meta);
            const st = { connected: true, since, mode: s.mode, server, exit: r.info, ping };
            await Store.set('state', st);
            await Store.set('lastServer', { ...p });
            if (p.premium) await this.cachePremium(p, { scheme: r.proxy.scheme, ...r.info, cc: r.info.countryCode, ping, dead: false, checked: Date.now() });
            return st;
          }
          if (p.premium) await this.cachePremium(p, { dead: true, checked: Date.now() });
        }
        await Platform.clear();
        await Store.set('state', { connected: false });
        throw new Error(cancelled ? 'Đã hủy kết nối.' : `Đã thử ${list.length} máy chủ nhưng không máy nào hoạt động. Hãy thử lại hoặc tải lại danh sách.`);
      } finally { busy = false; cancelled = false; }
    },
    cancel() { cancelled = true; },

    /* Karen Pro */
    async license() { return IS_KAREN && G.karenVPN.license ? G.karenVPN.license() : null; },
    async activateLicense(key) {
      if (!IS_KAREN || !G.karenVPN.activateLicense) throw new Error('Kích hoạt Pro chỉ có trong trình duyệt Karen.');
      const st = await G.karenVPN.activateLicense(key);
      netMemo = null;
      return st;
    },

    async disconnect() {
      cancelled = true;
      if (Platform) await Platform.clear();
      await Store.set('state', { connected: false });
      return { connected: false };
    },

    /* re-apply the current connection with new security settings */
    async reapply() {
      const st = await this.state();
      const s = await this.settings();
      const last = await Store.get('lastServer');
      if (!st.connected || !last || !Platform) return st;
      await Platform.apply({ ...last, scheme: st.server.scheme, auto: false }, { bypass: s.bypass, killSwitch: s.killSwitch, webrtc: s.webrtc },
        { since: st.since, name: 'Karen VPN · ' + (st.server.name || st.exit?.country || ''), ip: st.exit?.ip, country: st.exit?.country, countryCode: st.exit?.countryCode, city: st.exit?.city, isp: st.exit?.isp, ipType: st.server.ipType, ping: st.ping });
      return st;
    },

    async cachePremium(p, info) {
      const cache = (await Store.get('premiumCache')) || {};
      cache[keyOf(p)] = { ...(cache[keyOf(p)] || {}), ...info };
      await Store.set('premiumCache', cache);
    },

    /* check every premium proxy (like the desktop "📶 Kiểm tra"), then restore the previous connection */
    async probePremium(onResult = () => {}) {
      if (!Platform) throw new Error('Trình duyệt này không hỗ trợ điều khiển proxy.');
      if (busy) throw new Error('Karen VPN đang bận.');
      const before = await this.state();
      const s = await this.settings();
      if (IS_KAREN && G.karenVPN.fetchNetwork) { try { await G.karenVPN.fetchNetwork(); } catch {} netMemo = null; }
      const list = await this.premiumList();
      busy = true; cancelled = false;
      try {
        if (!before.connected) { try { await Store.set('realIp', (await checkIp(8000)).ip); } catch {} }
        for (const p of list) {
          if (cancelled) break;
          const r = await this.tryServer(p, s);
          const ping = r ? await measurePing() : null;
          const info = r ? { scheme: r.proxy.scheme, ...r.info, cc: r.info.countryCode, ping, dead: false, checked: Date.now() } : { dead: true, checked: Date.now() };
          await this.cachePremium(p, info);
          onResult(keyOf(p), info);
        }
      } finally {
        busy = false;
        if (before.connected) await this.reapply(); else { await Platform.clear(); await Store.set('state', { connected: false }); }
      }
    },
  };

  G.KVPN = Controller;
})();
