/* Karen VPN — options page.  © 2026 Karen */
'use strict';
let S = {};

const sec = (ic, title, ...body) => h('section', { class: 'sec' }, h('div', { class: 'sec-head' }, h('div', { class: 'ic', html: IC[ic] }), h('h2', {}, title)), ...body);
const srow = (t, s, ctl) => h('div', { class: 'srow' }, h('div', { class: 'body' }, h('div', { class: 't' }, t), s ? h('div', { class: 's' }, s) : null), ctl);
const sw = (key, after) => {
  const b = h('button', { class: 'switch' + (S[key] ? ' on' : '') });
  b.onclick = async () => { S = await KVPN.saveSettings({ [key]: !S[key] }); b.classList.toggle('on', S[key]); after?.(); };
  return b;
};
const reapplyIfOn = async () => { if ((await Remote.state()).connected) { await Remote.reapply(); toast(_t('Đã áp dụng cho kết nối hiện tại')); } };

async function renderPill() {
  const st = await Remote.state();
  const p = $('#pill'); p.className = 'status-pill' + (st.connected ? ' on' : '');
  p.innerHTML = '';
  p.append(h('i'), st.connected ? _t("Đã kết nối · {0} {1}", st.exit?.countryCode || '', st.exit?.ip || '') : _t('Chưa kết nối'));
}

async function premiumSection() {
  const { edition } = await KVPN.network();
  const isPublic = edition === 'public';
  const ta = h('textarea', { spellcheck: 'false', placeholder: _t('user:pass@gw.nha-cung-cap.com:9696\nsocks5://1.2.3.4:1080 #Máy chủ HK\nhttp://user:pass@5.6.7.8:3128') });
  ta.value = S.premiumText || '';
  const table = h('div');
  const status = h('span', { class: 'hint', style: 'margin:0' });
  const probeBtn = h('button', { class: 'btn' }, h('span', { html: IC.wave }), _t('Kiểm tra tất cả'));
  const save = async () => { if (isPublic) return; S = await KVPN.saveSettings({ premiumText: ta.value }); status.textContent = _t('Đã lưu.'); await renderTable(); };
  async function renderTable() {
    const list = await KVPN.premiumList();
    table.innerHTML = '';
    if (!list.length) return;
    const tb = h('tbody');
    for (const p of list) {
      tb.append(h('tr', { 'data-key': KVPN.keyOf(p) },
        h('td', {}, p.local ? h('span', { class: 'bolt local', html: IC.desktop, style: 'display:grid;place-items:center;width:34px;height:24px;border-radius:7px;color:#fff' }) : ccBadge(p.cc)),
        h('td', { class: p.builtin ? '' : 'mono' }, p.local ? 'socks5://127.0.0.1:10808 (app Karen VPN)' : p.builtin ? h('b', {}, p.name, h('div', { class: 'hint', style: 'margin:0' }, 'Karen Network')) : KVPN.labelOf(p)),
        h('td', {}, [p.country, p.city].filter(Boolean).join(' · ') || '—', p.isp ? h('div', { class: 'hint', style: 'margin:0' }, p.isp) : null),
        h('td', { class: 'mono' }, p.ip || '—'),
        h('td', {}, p.dead ? h('span', { class: 'bad' }, _t('Lỗi')) : p.ping != null ? h('span', { class: 'ok' }, p.ping + ' ms') : '—')));
    }
    table.append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Proxy'), h('th', {}, _t('Vị trí')), h('th', {}, 'IP ra'), h('th', {}, 'Ping'))), tb));
  }
  probeBtn.onclick = async () => {
    await save();
    probeBtn.disabled = true; status.textContent = _t('Đang kiểm tra từng proxy… (lưu lượng trình duyệt tạm đi qua proxy đang thử)');
    let n = 0;
    try {
      await Remote.probePremium(() => { n++; status.textContent = _t("Đã kiểm tra {0} proxy…", n); renderTable(); });
      status.textContent = _t("Xong — đã kiểm tra {0} proxy.", n);
    } catch (e) { status.textContent = e.message; }
    probeBtn.disabled = false; renderTable(); renderPill();
  };
  renderTable();
  if (isPublic) {
    return sec('gem', 'Karen Premium',
      h('div', { class: 'card pad' },
        h('p', { class: 'hint', style: 'margin:0' }, _t('Máy chủ Premium do Karen cung cấp sẵn — không cần nhập gì. Thông tin kết nối được trình duyệt Karen bảo vệ và không hiển thị.')),
        h('div', { class: 'actions' }, probeBtn, status)),
      h('div', { class: 'card', style: 'margin-top:12px;overflow:hidden' }, table));
  }
  return sec('gem', _t('Proxy Premium (ip-proxy.txt)'),
    h('div', { class: 'card pad' },
      ta,
      h('p', { class: 'hint' }, _t('Mỗi dòng một proxy, giống file '), h('code', {}, 'ip-proxy.txt'), _t(' của app Karen VPN: '),
        h('code', {}, 'ip:port'), ' ', h('code', {}, 'ip:port:user:pass'), ' ', h('code', {}, 'user:pass@host:port'), ' ', h('code', {}, 'socks5://…'), ' ', h('code', {}, 'http://…'),
        _t('. Dòng không ghi giao thức sẽ được tự dò HTTP → SOCKS5. Thêm '), h('code', {}, _t(' #Tên')), _t(' cuối dòng để đặt tên.')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: save }, _t('Lưu danh sách')), probeBtn, status)),
    h('div', { class: 'card', style: 'margin-top:12px;overflow:hidden' }, srow(_t('Hiện “Ứng dụng Karen VPN trên máy”'), _t('Đi qua cổng SOCKS5 127.0.0.1:10808 của app Karen VPN desktop (hỗ trợ TUN, UDP, DNS qua proxy).'), sw('showDesktop', renderTable)), table));
}

async function freeSection() {
  const cache = await chrome.storage?.local?.get('freeList').then((r) => r.freeList).catch(() => null);
  const info = h('span', { class: 'hint', style: 'margin:0' }, cache ? _t("{0} proxy · cập nhật {1}", cache.items.length, ago(cache.at)) : _t('Chưa tải danh sách'));
  const url = h('input', { class: 'input', value: S.sourceUrl, spellcheck: 'false' });
  url.onchange = async () => { S = await KVPN.saveSettings({ sourceUrl: url.value.trim() || KVPN.PROXYSCRAPE }); };
  const hours = h('input', { class: 'input sm', type: 'number', min: '0', max: '168', value: S.autoRefreshHours });
  hours.onchange = async () => { S = await KVPN.saveSettings({ autoRefreshHours: Math.max(0, Number(hours.value) || 0) }); };
  const tries = h('input', { class: 'input sm', type: 'number', min: '1', max: '30', value: S.maxTries });
  tries.onchange = async () => { S = await KVPN.saveSettings({ maxTries: Math.min(30, Math.max(1, Number(tries.value) || 6)) }); };
  const reload = h('button', { class: 'btn' }, h('span', { html: IC.reload }), _t('Tải lại ngay'));
  reload.onclick = async () => {
    reload.disabled = true; info.textContent = _t('Đang tải…');
    try { const c = await Remote.freeList(true); info.textContent = _t("{0} proxy · cập nhật vừa xong", c.items.length); }
    catch (e) { info.textContent = _t('Lỗi: ') + e.message; }
    reload.disabled = false;
  };
  const protos = h('div', { class: 'chips' }, ...[['http', 'HTTP'], ['socks4', 'SOCKS4'], ['socks5', 'SOCKS5']].map(([p, l]) => {
    const c = h('button', { class: 'chip' + (S.protocols.includes(p) ? ' on' : '') }, l);
    c.onclick = async () => { const set = new Set(S.protocols); set.has(p) ? set.delete(p) : set.add(p); if (!set.size) return; S = await KVPN.saveSettings({ protocols: [...set] }); c.classList.toggle('on', set.has(p)); };
    return c;
  }));
  const isPublic = (await KVPN.network()).edition === 'public';
  return sec('globe', _t('Proxy miễn phí'),
    h('div', { class: 'card' },
      isPublic
        ? h('div', { class: 'pad' }, h('div', { class: 't', style: 'font-weight:600' }, _t('Danh sách proxy miễn phí của Karen')), h('div', { class: 'actions' }, reload, info))
        : h('div', { class: 'pad' }, h('div', { class: 't', style: 'font-weight:600;margin-bottom:8px' }, _t('Nguồn danh sách proxy')), url,
          h('p', { class: 'hint' }, _t('Mặc định: danh sách miễn phí của ProxyScrape (có sẵn quốc gia, nhà mạng, loại IP). Có thể dán URL proxies.txt của nhà cung cấp (định dạng văn bản, mỗi dòng một proxy).')),
          h('div', { class: 'actions' }, reload, info)),
      srow(_t('Chỉ dùng IP dân cư'), _t('Bỏ qua IP datacenter (giống app Karen VPN)'), sw('residentialOnly')),
      srow(_t('Giao thức'), _t('HTTP chỉ dùng proxy có hỗ trợ HTTPS'), protos),
      srow(_t('Tự tải lại sau (giờ)'), _t('0 = tắt'), hours),
      srow(_t('Số máy chủ thử mỗi lần kết nối'), _t('Tự chuyển sang máy chủ tiếp theo nếu lỗi'), tries)));
}

function securitySection() {
  const ta = h('textarea', { spellcheck: 'false', style: 'min-height:110px' });
  ta.value = (S.bypass || []).join('\n');
  const save = h('button', { class: 'btn' }, _t('Lưu danh sách bỏ qua'));
  save.onclick = async () => {
    S = await KVPN.saveSettings({ bypass: ta.value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) });
    toast(_t('Đã lưu')); reapplyIfOn();
  };
  return sec('shield', _t('Bảo mật & định tuyến'),
    h('div', { class: 'card' },
      srow(_t('Kill switch'), _t('Nếu proxy rớt, chặn truy cập thay vì đi thẳng bằng IP thật'), sw('killSwitch', reapplyIfOn)),
      srow(_t('Chống rò rỉ WebRTC'), _t('Không để trang web thấy IP thật qua WebRTC'), sw('webrtc', reapplyIfOn)),
      h('div', { class: 'pad', style: 'border-top:1px solid var(--border)' },
        h('div', { class: 't', style: 'font-weight:600;margin-bottom:8px' }, _t('Không đi qua VPN (split tunneling)')), ta,
        h('p', { class: 'hint' }, _t('Mỗi dòng một tên miền hoặc IP. Ví dụ '), h('code', {}, '*.vn'), ' ', h('code', {}, 'zalo.me'), ' ', h('code', {}, '192.168.1.1'), ' ', h('code', {}, '<local>'), '.'),
        h('div', { class: 'actions' }, save))));
}

function aboutSection() {
  const platform = KVPN.platform === 'Karen' ? _t('Đang chạy trong trình duyệt Karen — điều khiển proxy qua cầu nối riêng của Karen.')
    : KVPN.platform === 'Chrome' ? _t('Đang chạy như tiện ích Chrome/Edge (chrome.proxy).') : _t('Trình duyệt này không cho phép tiện ích điều khiển proxy.');
  return sec('lock', _t('Giới thiệu'),
    h('div', { class: 'card' },
      h('ul', { class: 'notes' },
        h('li', {}, h('b', {}, platform)),
        h('li', {}, _t('Tiện ích chỉ chuyển lưu lượng '), h('b', {}, _t('của trình duyệt')), _t('. Muốn cả máy (game, UDP, ứng dụng khác) đi VPN, dùng app Karen VPN với Chế độ TUN.')),
        h('li', {}, _t('SOCKS5 có tài khoản: chạy được trong trình duyệt Karen (Karen tự đăng nhập qua cầu nối nội bộ 127.0.0.1). Trên Chrome/Edge không hỗ trợ — hãy dùng proxy HTTP.')),
        h('li', {}, _t('Proxy miễn phí không ổn định và '), h('b', {}, _t('không an toàn cho dữ liệu nhạy cảm')), _t('. Nội dung HTTPS vẫn được mã hóa đầu-cuối.')),
        h('li', {}, _t('IP được kiểm tra qua ipwho.is, ping đo tới Cloudflare (1.1.1.1) bên trong đường hầm.')),
        h('li', {}, _t('Karen VPN 1.0.0 · © 2026 Karen. Mọi quyền thuộc về Karen.')))));
}

(async () => {
  document.title = _t('Cài đặt Karen VPN');
  S = await KVPN.settings();
  $('#hero-sub').textContent = KVPN.platform === 'Karen' ? _t('Tiện ích VPN của Karen · tích hợp trình duyệt Karen') : _t('Tiện ích VPN của Karen');
  const box = $('#sections');
  box.append(await premiumSection(), await freeSection(), securitySection(), aboutSection());
  renderPill();
  setInterval(renderPill, 5000);
})();
