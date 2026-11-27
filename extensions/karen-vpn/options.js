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
const reapplyIfOn = async () => { if ((await Remote.state()).connected) { await Remote.reapply(); toast('Đã áp dụng cho kết nối hiện tại'); } };

async function renderPill() {
  const st = await Remote.state();
  const p = $('#pill'); p.className = 'status-pill' + (st.connected ? ' on' : '');
  p.innerHTML = '';
  p.append(h('i'), st.connected ? `Đã kết nối · ${st.exit?.countryCode || ''} ${st.exit?.ip || ''}` : 'Chưa kết nối');
}

async function premiumSection() {
  const { edition } = await KVPN.network();
  const isPublic = edition === 'public';
  const ta = h('textarea', { spellcheck: 'false', placeholder: 'user:pass@gw.nha-cung-cap.com:9696\nsocks5://1.2.3.4:1080 #Máy chủ HK\nhttp://user:pass@5.6.7.8:3128' });
  ta.value = S.premiumText || '';
  const table = h('div');
  const status = h('span', { class: 'hint', style: 'margin:0' });
  const probeBtn = h('button', { class: 'btn' }, h('span', { html: IC.wave }), 'Kiểm tra tất cả');
  const save = async () => { if (isPublic) return; S = await KVPN.saveSettings({ premiumText: ta.value }); status.textContent = 'Đã lưu.'; await renderTable(); };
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
        h('td', {}, p.dead ? h('span', { class: 'bad' }, 'Lỗi') : p.ping != null ? h('span', { class: 'ok' }, p.ping + ' ms') : '—')));
    }
    table.append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Proxy'), h('th', {}, 'Vị trí'), h('th', {}, 'IP ra'), h('th', {}, 'Ping'))), tb));
  }
  probeBtn.onclick = async () => {
    await save();
    probeBtn.disabled = true; status.textContent = 'Đang kiểm tra từng proxy… (lưu lượng trình duyệt tạm đi qua proxy đang thử)';
    let n = 0;
    try {
      await Remote.probePremium(() => { n++; status.textContent = `Đã kiểm tra ${n} proxy…`; renderTable(); });
      status.textContent = `Xong — đã kiểm tra ${n} proxy.`;
    } catch (e) { status.textContent = e.message; }
    probeBtn.disabled = false; renderTable(); renderPill();
  };
  renderTable();
  if (isPublic) {
    return sec('gem', 'Karen Premium',
      h('div', { class: 'card pad' },
        h('p', { class: 'hint', style: 'margin:0' }, 'Máy chủ Premium do Karen cung cấp sẵn — không cần nhập gì. Thông tin kết nối được trình duyệt Karen bảo vệ và không hiển thị.'),
        h('div', { class: 'actions' }, probeBtn, status)),
      h('div', { class: 'card', style: 'margin-top:12px;overflow:hidden' }, table));
  }
  return sec('gem', 'Proxy Premium (ip-proxy.txt)',
    h('div', { class: 'card pad' },
      ta,
      h('p', { class: 'hint' }, 'Mỗi dòng một proxy, giống file ', h('code', {}, 'ip-proxy.txt'), ' của app Karen VPN: ',
        h('code', {}, 'ip:port'), ' ', h('code', {}, 'ip:port:user:pass'), ' ', h('code', {}, 'user:pass@host:port'), ' ', h('code', {}, 'socks5://…'), ' ', h('code', {}, 'http://…'),
        '. Dòng không ghi giao thức sẽ được tự dò HTTP → SOCKS5. Thêm ', h('code', {}, ' #Tên'), ' cuối dòng để đặt tên.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: save }, 'Lưu danh sách'), probeBtn, status)),
    h('div', { class: 'card', style: 'margin-top:12px;overflow:hidden' }, srow('Hiện “Ứng dụng Karen VPN trên máy”', 'Đi qua cổng SOCKS5 127.0.0.1:10808 của app Karen VPN desktop (hỗ trợ TUN, UDP, DNS qua proxy).', sw('showDesktop', renderTable)), table));
}

async function freeSection() {
  const cache = await chrome.storage?.local?.get('freeList').then((r) => r.freeList).catch(() => null);
  const info = h('span', { class: 'hint', style: 'margin:0' }, cache ? `${cache.items.length} proxy · cập nhật ${ago(cache.at)}` : 'Chưa tải danh sách');
  const url = h('input', { class: 'input', value: S.sourceUrl, spellcheck: 'false' });
  url.onchange = async () => { S = await KVPN.saveSettings({ sourceUrl: url.value.trim() || KVPN.PROXYSCRAPE }); };
  const hours = h('input', { class: 'input sm', type: 'number', min: '0', max: '168', value: S.autoRefreshHours });
  hours.onchange = async () => { S = await KVPN.saveSettings({ autoRefreshHours: Math.max(0, Number(hours.value) || 0) }); };
  const tries = h('input', { class: 'input sm', type: 'number', min: '1', max: '30', value: S.maxTries });
  tries.onchange = async () => { S = await KVPN.saveSettings({ maxTries: Math.min(30, Math.max(1, Number(tries.value) || 6)) }); };
  const reload = h('button', { class: 'btn' }, h('span', { html: IC.reload }), 'Tải lại ngay');
  reload.onclick = async () => {
    reload.disabled = true; info.textContent = 'Đang tải…';
    try { const c = await Remote.freeList(true); info.textContent = `${c.items.length} proxy · cập nhật vừa xong`; }
    catch (e) { info.textContent = 'Lỗi: ' + e.message; }
    reload.disabled = false;
  };
  const protos = h('div', { class: 'chips' }, ...[['http', 'HTTP'], ['socks4', 'SOCKS4'], ['socks5', 'SOCKS5']].map(([p, l]) => {
    const c = h('button', { class: 'chip' + (S.protocols.includes(p) ? ' on' : '') }, l);
    c.onclick = async () => { const set = new Set(S.protocols); set.has(p) ? set.delete(p) : set.add(p); if (!set.size) return; S = await KVPN.saveSettings({ protocols: [...set] }); c.classList.toggle('on', set.has(p)); };
    return c;
  }));
  const isPublic = (await KVPN.network()).edition === 'public';
  return sec('globe', 'Proxy miễn phí',
    h('div', { class: 'card' },
      isPublic
        ? h('div', { class: 'pad' }, h('div', { class: 't', style: 'font-weight:600' }, 'Danh sách proxy miễn phí của Karen'), h('div', { class: 'actions' }, reload, info))
        : h('div', { class: 'pad' }, h('div', { class: 't', style: 'font-weight:600;margin-bottom:8px' }, 'Nguồn danh sách proxy'), url,
          h('p', { class: 'hint' }, 'Mặc định: danh sách miễn phí của ProxyScrape (có sẵn quốc gia, nhà mạng, loại IP). Có thể dán URL proxies.txt của nhà cung cấp (định dạng văn bản, mỗi dòng một proxy).'),
          h('div', { class: 'actions' }, reload, info)),
      srow('Chỉ dùng IP dân cư', 'Bỏ qua IP datacenter (giống app Karen VPN)', sw('residentialOnly')),
      srow('Giao thức', 'HTTP chỉ dùng proxy có hỗ trợ HTTPS', protos),
      srow('Tự tải lại sau (giờ)', '0 = tắt', hours),
      srow('Số máy chủ thử mỗi lần kết nối', 'Tự chuyển sang máy chủ tiếp theo nếu lỗi', tries)));
}

function securitySection() {
  const ta = h('textarea', { spellcheck: 'false', style: 'min-height:110px' });
  ta.value = (S.bypass || []).join('\n');
  const save = h('button', { class: 'btn' }, 'Lưu danh sách bỏ qua');
  save.onclick = async () => {
    S = await KVPN.saveSettings({ bypass: ta.value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) });
    toast('Đã lưu'); reapplyIfOn();
  };
  return sec('shield', 'Bảo mật & định tuyến',
    h('div', { class: 'card' },
      srow('Kill switch', 'Nếu proxy rớt, chặn truy cập thay vì đi thẳng bằng IP thật', sw('killSwitch', reapplyIfOn)),
      srow('Chống rò rỉ WebRTC', 'Không để trang web thấy IP thật qua WebRTC', sw('webrtc', reapplyIfOn)),
      h('div', { class: 'pad', style: 'border-top:1px solid var(--border)' },
        h('div', { class: 't', style: 'font-weight:600;margin-bottom:8px' }, 'Không đi qua VPN (split tunneling)'), ta,
        h('p', { class: 'hint' }, 'Mỗi dòng một tên miền hoặc IP. Ví dụ ', h('code', {}, '*.vn'), ' ', h('code', {}, 'zalo.me'), ' ', h('code', {}, '192.168.1.1'), ' ', h('code', {}, '<local>'), '.'),
        h('div', { class: 'actions' }, save))));
}

function aboutSection() {
  const platform = KVPN.platform === 'Karen' ? 'Đang chạy trong trình duyệt Karen — điều khiển proxy qua cầu nối riêng của Karen.'
    : KVPN.platform === 'Chrome' ? 'Đang chạy như tiện ích Chrome/Edge (chrome.proxy).' : 'Trình duyệt này không cho phép tiện ích điều khiển proxy.';
  return sec('lock', 'Giới thiệu',
    h('div', { class: 'card' },
      h('ul', { class: 'notes' },
        h('li', {}, h('b', {}, platform)),
        h('li', {}, 'Tiện ích chỉ chuyển lưu lượng ', h('b', {}, 'của trình duyệt'), '. Muốn cả máy (game, UDP, ứng dụng khác) đi VPN, dùng app Karen VPN với Chế độ TUN.'),
        h('li', {}, 'SOCKS5 có tài khoản: chạy được trong trình duyệt Karen (Karen tự đăng nhập qua cầu nối nội bộ 127.0.0.1). Trên Chrome/Edge không hỗ trợ — hãy dùng proxy HTTP.'),
        h('li', {}, 'Proxy miễn phí không ổn định và ', h('b', {}, 'không an toàn cho dữ liệu nhạy cảm'), '. Nội dung HTTPS vẫn được mã hóa đầu-cuối.'),
        h('li', {}, 'IP được kiểm tra qua ipwho.is, ping đo tới Cloudflare (1.1.1.1) bên trong đường hầm.'),
        h('li', {}, 'Karen VPN 1.0.0 · © 2026 Karen. Mọi quyền thuộc về Karen.'))));
}

(async () => {
  S = await KVPN.settings();
  $('#hero-sub').textContent = KVPN.platform === 'Karen' ? 'Tiện ích VPN của Karen · tích hợp trình duyệt Karen' : 'Tiện ích VPN của Karen';
  const box = $('#sections');
  box.append(await premiumSection(), await freeSection(), securitySection(), aboutSection());
  renderPill();
  setInterval(renderPill, 5000);
})();
