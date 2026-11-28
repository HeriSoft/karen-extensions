/* Karen VPN — background service worker (Chrome/Edge).  © 2026 Karen
 * In Karen browser the popup drives the connection through window.karenVPN instead. */
importScripts('lib/config.js', 'lib/i18n-data.js', 'lib/i18n.js', 'lib/core.js');

const HAS_PROXY = !!(chrome.proxy && chrome.proxy.settings);

if (HAS_PROXY) {
  // Proxy authentication for premium gateways (user:pass@host:port).
  const tries = new Map();
  chrome.webRequest.onAuthRequired.addListener((details, callback) => {
    if (!details.isProxy) return callback({});
    const n = (tries.get(details.requestId) || 0) + 1;
    tries.set(details.requestId, n);
    if (tries.size > 500) tries.clear();
    chrome.storage.local.get('auth').then(({ auth }) => {
      if (auth && auth.user && n <= 2) callback({ authCredentials: { username: auth.user, password: auth.pass } });
      else callback({});
    });
  }, { urls: ['<all_urls>'] }, ['asyncBlocking']);

  const notify = (msg) => chrome.runtime.sendMessage(msg).catch(() => {});

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.cmd) return false;
    (async () => {
      switch (msg.cmd) {
        case 'state': return KVPN.state();
        case 'connect': return KVPN.connect(msg.target, (step) => notify({ evt: 'step', step }));
        case 'disconnect': return KVPN.disconnect();
        case 'cancel': return KVPN.cancel();
        case 'reapply': return KVPN.reapply();
        case 'freeList': return KVPN.freeList(!!msg.force);
        case 'probePremium': return KVPN.probePremium((key, info) => notify({ evt: 'probe', key, info }));
        default: throw new Error(_t('Lệnh không hợp lệ'));
      }
    })().then((r) => sendResponse({ ok: true, r }), (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  });

  async function badge() {
    const st = await KVPN.state();
    await chrome.action.setBadgeText({ text: st.connected ? (st.exit?.countryCode || 'ON') : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#12b886' });
    await chrome.action.setTitle({ title: st.connected ? _t("Karen VPN — đã kết nối ({0} · {1})", st.exit?.country || '', st.exit?.ip || '') : _t('Karen VPN — chưa kết nối') });
  }
  chrome.storage.onChanged.addListener((ch) => { if (ch.state) badge(); });
  chrome.runtime.onStartup.addListener(badge);
  chrome.runtime.onInstalled.addListener(badge);
}
