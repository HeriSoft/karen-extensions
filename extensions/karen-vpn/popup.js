/* Karen VPN — popup.  © 2026 Karen */
'use strict';
let S = {};          // settings
let ST = { connected: false };
let busy = false;
let timer = null;
let freeCache = null;

const pingClass = (ms) => (ms == null ? '' : ms < 250 ? 'ping-good' : ms < 800 ? 'ping-mid' : 'ping-bad');

function setIcons() {
  $('#opt').innerHTML = IC.settings;
  $('#power').innerHTML = IC.power;
  $('#ip-refresh').innerHTML = IC.reload;
  $('#loc-chev').innerHTML = IC.chev;
  $('#sheet-back').innerHTML = IC.back;
  $('#sheet-refresh').innerHTML = IC.reload;
  $('#sheet-ping').innerHTML = IC.wave;
  $('.gem').innerHTML = IC.gem;
  $$('[data-ic]').forEach((e) => { e.innerHTML = IC[e.dataset.ic]; });
}

/* ── render main view ── */
function render() {
  document.body.classList.toggle('on', !!ST.connected && !busy);
  document.body.classList.toggle('busy', busy);
  $$('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
  $('#tg-kill .switch').classList.toggle('on', !!S.killSwitch);
  $('#tg-rtc .switch').classList.toggle('on', !!S.webrtc);
  $('#cancel').hidden = !busy;
  if (!busy) {
    $('#status').textContent = ST.connected ? _t('Đã kết nối') : _t('Chưa kết nối');
    $('#sub').textContent = ST.connected ? '' : _t('Nhấn để bảo vệ trình duyệt của bạn');
  }
  clearInterval(timer);
  if (ST.connected && !busy) {
    const tick = () => { $('#sub').textContent = `${fmtDur(Date.now() - ST.since)} · ${ST.server?.name || ST.exit?.country || ''}`; };
    tick(); timer = setInterval(tick, 1000);
  }
  renderLocation();
}

function renderLocation() {
  const cc = $('#loc-cc'); cc.innerHTML = '';
  const label = $('#loc-label'), name = $('#loc-name');
  if (ST.connected && ST.server) {
    label.textContent = _t('Đang kết nối qua');
    if (ST.server.local) cc.append(h('span', { class: 'bolt local', html: IC.desktop }));
    else cc.append(ccBadge(ST.exit?.countryCode || ST.server.cc));
    name.textContent = ST.server.name || [ST.exit?.country, ST.exit?.city].filter(Boolean).join(' · ') || ST.server.host;
    return;
  }
  label.textContent = S.mode === 'premium' ? _t('Proxy Premium') : _t('Vị trí');
  if (S.mode === 'premium' && NET.locked && NET.edition === 'public') { cc.append(h('span', { class: 'bolt', html: IC.lock })); name.textContent = _t('Cần gói Pro — bấm để kích hoạt'); }
  else if (S.mode === 'premium') { cc.append(h('span', { class: 'bolt', html: IC.gem })); name.textContent = _t('Tự động — proxy Premium tốt nhất'); }
  else if (!S.country || S.country === 'auto') { cc.append(h('span', { class: 'bolt', html: IC.bolt })); name.textContent = _t('Tự động — máy chủ nhanh nhất'); }
  else { cc.append(ccBadge(S.country)); name.textContent = KVPN.countryName(S.country); }
}

async function refreshIp() {
  $('#ip-where').textContent = _t('Đang kiểm tra IP…');
  try {
    const t = performance.now();
    const info = await KVPN.checkIp(10000);
    $('#ip').textContent = info.ip;
    $('#ip').classList.toggle('v6', info.ip.includes(':'));
    $('#ip-where').textContent = (ST.connected ? _t('IP ảo · ') : _t('IP thật của bạn · ')) + [info.country, info.city].filter(Boolean).join(', ');
    const c = $('#ip-cc'); c.innerHTML = ''; c.append(ccBadge(info.countryCode, 'lg'));
    $('#ip-isp').textContent = info.isp || '—';
    $('#ip-type').textContent = ST.connected ? (ST.server?.ipType || '—') : _t('IP thật');
    const ping = ST.connected ? ST.ping : null;
    const pe = $('#ip-ping'); pe.className = pingClass(ping); pe.textContent = ping != null ? ping + ' ms' : ST.connected ? '—' : Math.round(performance.now() - t) + ' ms';
  } catch {
    $('#ip').textContent = '—';
    $('#ip-where').textContent = ST.connected ? _t('Không kiểm tra được IP qua proxy') : _t('Không có kết nối Internet');
  }
}

/* ── connect / disconnect ── */
function onStep(st) {
  if (st.phase === 'realip') $('#sub').textContent = _t('Đang kiểm tra IP thật…');
  if (st.phase === 'net') $('#sub').textContent = _t('Đang tải danh sách Karen Premium…');
  if (st.phase === 'pinglist') $('#sub').textContent = _t("Đang đo ping {0}/{1} máy chủ…", st.done, st.total);
  if (st.phase === 'try') $('#sub').textContent = _t("Đang thử {0}/{1} · {2}{3}", st.i, st.n, st.server.cc && st.server.cc !== '??' ? st.server.cc + ' ' : '', st.server.city || st.server.country || st.server.label);
  if (st.phase === 'ping') $('#sub').textContent = _t('Đang đo ping…');
}
async function connect(target) {
  if (busy) return;
  busy = true; $('#status').textContent = _t('Đang kết nối…'); render();
  try {
    ST = await Remote.connect(target, onStep);
    busy = false; render();
    toast(_t("Đã kết nối · {0} {1}", ST.exit?.country || '', ST.exit?.ip || ''));
  } catch (e) {
    busy = false; ST = await Remote.state(); render();
    if (/^PRO_REQUIRED/.test(e.message)) { openProSheet(); return; }
    toast(e.message, 'err');
  }
  refreshIp();
}

/* ── Karen Pro (one Pro key for all Karen products) ── */
let NET = { locked: false, edition: 'dev' };
async function loadNet() { NET = await KVPN.network().catch(() => NET); return NET; }
async function openProSheet() {
  $('#sheet').hidden = false;
  $('#sheet-title').textContent = 'Karen Pro';
  $('#sheet-tools').hidden = true;
  $('#sheet-ping').hidden = $('#sheet-refresh').hidden = true;
  const list = $('#list'); list.innerHTML = '';
  if (KVPN.platform !== 'Karen') {
    list.append(h('div', { class: 'empty' }, _t('Karen Premium chỉ có trên trình duyệt Karen.')));
    return;
  }
  const st = (await KVPN.license()) || {};
  const input = h('input', { class: 'pro-input', placeholder: 'VSPRO-XXXX-XXXX-XXXX', spellcheck: 'false' });
  const msg = h('div', { class: 'pro-msg' });
  const go = h('button', { class: 'btn primary', style: 'width:100%' }, _t('Kích hoạt Pro'));
  const activate = async () => {
    go.disabled = true; go.textContent = _t('Đang kiểm tra với máy chủ…'); msg.textContent = ''; msg.className = 'pro-msg';
    try {
      const r = await KVPN.activateLicense(input.value);
      await loadNet(); render();
      if (r.valid) { toast(_t('Đã mở khóa Karen Premium')); closeSheet(); return; }
      msg.textContent = r.message; msg.classList.add('err');
    } catch (e) { msg.textContent = String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); msg.classList.add('err'); }
    go.disabled = false; go.textContent = _t('Kích hoạt Pro');
  };
  go.onclick = activate;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') activate(); });
  list.append(h('div', { class: 'pro-box' },
    h('div', { class: 'pro-ic', html: IC.gem }),
    h('div', { class: 'pro-title' }, _t('Karen Premium dành cho người dùng Pro')),
    h('div', { class: 'pro-sub' }, _t('Dùng chung key Pro cho mọi sản phẩm của Karen. Nếu bạn đã mua Pro của Karen trên máy này, nhập đúng key đó để mở khóa máy chủ Karen Premium.')),
    st.valid ? null : h('div', { class: 'pro-state' }, st.message || _t('Chưa kích hoạt Pro.')),
    input, go, msg,
    h('div', { class: 'pro-hwid' }, _t('Mã máy (HWID): '), h('code', {}, st.hwid || '—')),
    st.upgradeUrl
      ? h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => karenVPN.openUpgrade && karenVPN.openUpgrade() }, _t('Nâng cấp lên Pro'))
      : h('div', { class: 'pro-sub', style: 'margin-top:10px' }, _t('Chưa có key? Liên hệ Karen để nâng cấp Pro — gửi kèm mã máy ở trên.'))));
  setTimeout(() => input.focus(), 50);
}
async function disconnect() {
  ST = await Remote.disconnect(); render();
  toast(_t('Đã ngắt kết nối Karen VPN'));
  refreshIp();
}

/* ── location sheet ── */
let sheetFilter = '';
const openSet = new Set();
async function openSheet(force = false) {
  if (S.mode === 'premium' && NET.locked && NET.edition === 'public') return openProSheet();
  $('#sheet').hidden = false;
  $('#sheet-tools').hidden = false;
  $('#sheet-ping').hidden = $('#sheet-refresh').hidden = false;
  $('#sheet-title').textContent = S.mode === 'premium' ? _t('Proxy Premium') : _t('Chọn vị trí');
  $('#q').value = sheetFilter;
  renderFilters();
  const list = $('#list');
  if (S.mode === 'premium') { renderPremium(); return; }
  if (!freeCache || force) {
    list.innerHTML = '';
    list.append(h('div', { class: 'empty' }, h('div', { class: 'spin', style: 'margin:0 auto 10px;color:var(--accent)' }), force ? _t('Đang tải danh sách proxy mới…') : _t('Đang tải danh sách proxy…')));
    try { freeCache = await Remote.freeList(force); }
    catch (e) { list.innerHTML = ''; list.append(h('div', { class: 'empty' }, _t('Không tải được danh sách proxy.'), h('br'), e.message, h('br'), h('button', { class: 'btn', onclick: () => openSheet(true) }, _t('Thử lại')))); return; }
  }
  pingMap = await KVPN.pings();
  renderFree();
  startPing();
}
function renderFilters() {
  const f = $('#filters'); f.innerHTML = '';
  if (S.mode === 'premium') { $('#sheet-tools .search').hidden = true; return; }
  $('#sheet-tools .search').hidden = false;
  const chip = (label, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), onclick: fn }, label);
  f.append(chip(_t('Chỉ IP dân cư'), S.residentialOnly, () => saveS({ residentialOnly: !S.residentialOnly }).then(renderAll).then(() => startPing())));
  f.append(chip(_t('Ẩn proxy chết'), S.hideDead, () => saveS({ hideDead: !S.hideDead }).then(renderAll)));
  for (const [p, l] of [['http', 'HTTP'], ['socks4', 'SOCKS4'], ['socks5', 'SOCKS5']]) {
    const on = S.protocols.includes(p);
    f.append(chip(l, on, () => { const set = new Set(S.protocols); on ? set.delete(p) : set.add(p); if (!set.size) return; saveS({ protocols: [...set] }).then(renderAll).then(() => startPing()); }));
  }
  function renderAll() { renderFilters(); renderFree(); }
}
/* real ping (measured from this machine), like the desktop app's Ping column */
let pingMap = {};
let pinging = false;
let pingNote = '';
let renderTimer = null;
const scheduleRender = () => { if (!renderTimer) renderTimer = setTimeout(() => { renderTimer = null; if (!$('#sheet').hidden && S.mode === 'free') renderFree(); }, 300); };
async function startPing(force = false) {
  if (pinging || !freeCache || S.mode !== 'free') return;
  pingMap = await KVPN.pings();
  if (!(await KVPN.canPing())) { pingNote = _t('Đang bật VPN — hiển thị ping đã đo trước đó'); scheduleRender(); return; }
  const items = KVPN.filterFree(freeCache.items, S);
  const todo = force ? items : items.filter((p) => pingMap[KVPN.keyOf(p)] == null);
  if (!todo.length) return;
  pinging = true;
  try {
    await KVPN.pingMany(todo, async (d, n) => {
      pingNote = _t("Đang đo ping {0}/{1}…", d, n);
      pingMap = await KVPN.pings(); scheduleRender();
    });
    pingNote = '';
  } catch (e) { pingNote = _t('Lỗi đo ping: ') + e.message; }
  pinging = false;
  pingMap = await KVPN.pings(); scheduleRender();
}
const pingCell = (ms) => (ms > 0 ? h('span', { class: 'r ' + pingClass(ms) }, ms + ' ms')
  : ms === -1 ? h('span', { class: 'r ping-bad' }, _t('Chết'))
  : h('span', { class: 'r' }, pinging ? '…' : '—'));

function renderFree() {
  const list = $('#list');
  const keepScroll = list.scrollTop;
  list.innerHTML = '';
  let items = KVPN.withPing(KVPN.filterFree(freeCache.items, S), pingMap);
  const measured = items.filter((p) => p.ping != null).length;
  const dead = items.filter((p) => p.ping === -1).length;
  if (S.hideDead) items = items.filter((p) => p.ping !== -1);
  const q = sheetFilter.trim().toLowerCase();
  const match = (p) => !q || [p.cc, KVPN.countryName(p.cc, p.country), p.city, p.isp].join(' ').toLowerCase().includes(q);
  const countries = KVPN.countries(items.filter(match));
  list.append(h('div', { class: 'meta-line', style: 'padding:0 12px 6px' },
    _t("{0} máy chủ · {1} quốc gia · đã ping {2}{3} · danh sách {4}", items.length, countries.length, measured, dead ? _t(" ({0} chết)", dead) : '', ago(freeCache.at)),
    pingNote ? h('div', { style: 'color:var(--accent);font-weight:600' }, pingNote) : null));
  requestAnimationFrame(() => { list.scrollTop = keepScroll; });
  const auto = h('button', { class: 'row' + (!S.country || S.country === 'auto' ? ' sel' : '') },
    h('span', { class: 'bolt', html: IC.bolt }), h('div', { class: 'body' }, h('div', { class: 't' }, _t('Tự động')), h('div', { class: 's' }, _t('Kết nối máy chủ nhanh nhất, tự chuyển nếu lỗi'))));
  auto.onclick = async () => { await saveS({ country: 'auto' }); closeSheet(); connect({ type: 'auto' }); };
  list.append(auto);
  if (!countries.length) { list.append(h('div', { class: 'empty' }, _t('Không có máy chủ phù hợp bộ lọc.'), h('br'), _t('Thử tắt “Chỉ IP dân cư” hoặc bật thêm giao thức.'))); return; }
  list.append(h('div', { class: 'group' }, _t('Quốc gia')));
  for (const c of countries) {
    const exp = h('span', { class: 'exp', html: IC.down, title: _t('Xem từng máy chủ') });
    const row = h('button', { class: 'row' + (S.country === c.cc ? ' sel' : '') + (openSet.has(c.cc) ? ' open' : '') },
      ccBadge(c.cc), h('div', { class: 'body' }, h('div', { class: 't' }, c.name), h('div', { class: 's' }, _t("{0} máy chủ", c.count))),
      pingCell(c.best), exp);
    const sub = h('div', { class: 'sub-list', hidden: !openSet.has(c.cc) });
    row.onclick = async (e) => {
      if (e.target.closest('.exp')) {
        openSet.has(c.cc) ? openSet.delete(c.cc) : openSet.add(c.cc);
        row.classList.toggle('open'); sub.hidden = !sub.hidden;
        if (!sub.hidden && !sub.childElementCount) fillServers(sub, items.filter((p) => p.cc === c.cc && match(p)));
        return;
      }
      await saveS({ country: c.cc }); closeSheet(); connect({ type: 'country', cc: c.cc });
    };
    if (openSet.has(c.cc)) fillServers(sub, items.filter((p) => p.cc === c.cc && match(p)));
    list.append(row, sub);
  }
}
function fillServers(box, servers) {
  for (const p of servers.sort(KVPN.byPing).slice(0, 40)) {
    const r = h('button', { class: 'row' },
      h('div', { class: 'body' },
        h('div', { class: 't' }, p.city || KVPN.countryName(p.cc, p.country), h('span', { class: 'tag' }, p.scheme), p.hosting === false ? h('span', { class: 'tag res' }, p.mobile ? 'Mobile' : _t('Dân cư')) : null),
        h('div', { class: 's' }, `${p.host}:${p.port} · ${p.isp || ''}`)),
      pingCell(p.ping));
    r.onclick = () => { closeSheet(); connect({ type: 'server', server: p }); };
    box.append(r);
  }
}
let premiumPinged = false;
async function renderPremium() {
  const list = $('#list'); list.innerHTML = '';
  const { edition } = await KVPN.network();
  const isPublic = edition === 'public';
  const items = KVPN.withPing(await KVPN.premiumList(), await KVPN.pings());
  const auto = h('button', { class: 'row' }, h('span', { class: 'bolt', html: IC.gem }), h('div', { class: 'body' }, h('div', { class: 't' }, _t('Tự động')), h('div', { class: 's' }, isPublic ? _t('Máy chủ Karen Network có ping thấp nhất') : _t('Thử lần lượt proxy Premium, ưu tiên ping thấp'))));
  auto.onclick = () => { closeSheet(); connect({ type: 'auto' }); };
  list.append(auto, h('div', { class: 'group' }, `${isPublic ? 'Karen Network' : _t('Danh sách')} (${items.length})`));
  for (const p of items.sort((a, b) => (a.local ? 1 : 0) - (b.local ? 1 : 0) || KVPN.byPing(a, b))) {
    const sel = ST.connected && ST.server?.key === KVPN.keyOf(p);
    const place = [KVPN.countryName(p.cc, p.country), p.city].filter((x) => x && x !== _t('Không rõ')).join(' · ');
    let sub;
    if (p.local) sub = _t('SOCKS5 127.0.0.1:10808 · cần mở app Karen VPN');
    else if (p.builtin) sub = ['Karen Network', place, p.isp].filter(Boolean).join(' · '); // never the address
    else sub = `${KVPN.labelOf(p).replace(' 🔑', '')} · ${place || _t('Chưa kiểm tra')}${p.isp ? ' · ' + p.isp : ''}`;
    const title = p.name || (p.local ? KVPN.DESKTOP.name : p.host);
    const r = h('button', { class: 'row' + (sel ? ' sel' : '') },
      p.local ? h('span', { class: 'bolt local', html: IC.desktop }) : ccBadge(p.cc),
      h('div', { class: 'body' },
        h('div', { class: 't' }, title, p.builtin ? h('span', { class: 'tag res' }, 'Karen') : p.user ? h('span', { class: 'tag' }, 'KEY') : null, p.dead ? h('span', { class: 'tag dead' }, _t('Lỗi')) : null),
        h('div', { class: 's' }, sub)),
      pingCell(p.ping));
    r.onclick = () => { closeSheet(); connect({ type: 'server', server: p }); };
    list.append(r);
  }
  if (!items.filter((p) => !p.local).length) {
    list.append(isPublic || KVPN.platform !== 'Karen' && KVPN_EDITION === 'public'
      ? h('div', { class: 'empty' }, KVPN.platform === 'Karen' ? _t('Danh sách máy chủ Karen Premium sẽ được tải về khi bạn bấm kết nối, và tự xóa khi bạn đóng Karen.') : _t('Karen Premium chỉ có trên trình duyệt Karen.'))
      : h('div', { class: 'empty' }, _t('Chưa có proxy Premium.'), h('br'), _t('Dán nội dung file ip-proxy.txt vào Cài đặt.'), h('br'), h('button', { class: 'btn primary', onclick: () => Remote.openOptions() }, _t('Mở Cài đặt'))));
  } else if (!isPublic) {
    list.append(h('div', { style: 'text-align:center;padding:12px' }, h('button', { class: 'btn', onclick: () => Remote.openOptions() }, _t('Sửa danh sách Premium'))));
  }
  // real TCP ping, once per opening (Karen pings its own servers; the extension never sees their address)
  if (!premiumPinged && await KVPN.canPing()) {
    premiumPinged = true;
    pinging = true;
    await KVPN.pingMany(items.filter((p) => p.builtin || p.host)).catch(() => {});
    pinging = false;
    if (!$('#sheet').hidden && S.mode === 'premium') renderPremium();
  }
}
function closeSheet() { $('#sheet').hidden = true; }

async function saveS(patch) { S = await KVPN.saveSettings(patch); return S; }

/* ── boot ── */
(async () => {
  setIcons();
  $('#platform').textContent = KVPN.platform === 'Karen' ? _t('Tích hợp trình duyệt Karen') : KVPN.platform === 'Chrome' ? _t('Chế độ tiện ích Chrome') : _t('Trình duyệt không hỗ trợ proxy');
  S = await KVPN.settings();
  ST = await Remote.state();
  busy = !!ST.busy;
  render();
  refreshIp();

  await loadNet(); render();
  $('#power').onclick = () => {
    if (busy) return null;
    if (ST.connected) return disconnect();
    if (S.mode === 'premium' && NET.locked && NET.edition === 'public') return openProSheet();
    return connect({ type: S.mode === 'free' && S.country !== 'auto' ? 'country' : 'auto', cc: S.country });
  };
  $('#cancel').onclick = () => Remote.cancel();
  $('#ip-refresh').onclick = refreshIp;
  $('#opt').onclick = (e) => { e.preventDefault(); Remote.openOptions(); };
  $$('#mode button').forEach((b) => { b.onclick = async () => { await saveS({ mode: b.dataset.mode }); await loadNet(); render(); }; });
  $('#loc').onclick = () => openSheet();
  $('#sheet-back').onclick = closeSheet;
  $('#sheet-refresh').onclick = () => (S.mode === 'premium' ? renderPremium() : openSheet(true));
  $('#sheet-ping').onclick = () => { if (S.mode === 'premium') { premiumPinged = false; renderPremium(); } else startPing(true); };
  $('#q').addEventListener('input', () => { sheetFilter = $('#q').value; renderFree(); });
  const toggle = (key) => async () => {
    await saveS({ [key]: !S[key] }); render();
    if (ST.connected) { await Remote.reapply(); toast(_t('Đã áp dụng cho kết nối hiện tại')); }
  };
  $('#tg-kill').onclick = toggle('killSwitch');
  $('#tg-rtc').onclick = toggle('webrtc');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  if (KVPN.platform == null) {
    $('#power').disabled = true;
    $('#sub').textContent = _t('Trình duyệt này không cho tiện ích điều khiển proxy.');
  }
  // preload the free list in the background so the location sheet opens instantly
  if (S.mode === 'free') Remote.freeList(false).then((c) => { freeCache = c; }).catch(() => {});
})();
