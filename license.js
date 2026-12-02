const License = (() => {
  const KEY = 'sehrli-doseme:lic';
  const FREE = ['pond', 'colors'];
  const GRACE_DAYS = 14;
  const TIER_NAMES = { valideyn: 'Valideyn', mutexessis: 'Mütəxəssis', merkez: 'Mərkəz' };
  let lic = read();
  const listeners = [];

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
  }
  function write(v) {
    lic = v;
    try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    listeners.forEach(fn => fn());
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const daysSince = iso => (Date.now() - new Date(iso).getTime()) / 864e5;

  function active() {
    if (!lic || !lic.exp || lic.exp < today()) return null;
    if (daysSince(lic.checked) > GRACE_DAYS) return null;
    return lic;
  }

  async function post(path, data) {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    let body = {};
    try { body = await r.json(); } catch { /* non-JSON reply */ }
    return { status: r.status, ...body };
  }

  async function activate(code) {
    const raw = String(code || '').trim();
    const clean = (raw.match(/kod=([^\s&#]+)/) || [, raw])[1].replace(/\s+/g, '');
    if (!clean) return { ok: false, reason: 'empty' };
    let res;
    try { res = await post('/api/verify', { code: clean }); } catch { return { ok: false, reason: 'network' }; }
    if (!res.ok) return res;
    write({ code: clean, tier: res.tier, name: res.name, exp: res.exp, checked: new Date().toISOString() });
    return res;
  }

  async function refresh() {
    if (!lic || !navigator.onLine) return;
    let res;
    try { res = await post('/api/verify', { code: lic.code }); } catch { return; }
    if (res.ok) write({ ...lic, tier: res.tier, name: res.name, exp: res.exp, checked: new Date().toISOString() });
    else if (res.reason === 'invalid' || res.reason === 'expired') write(null);
  }

  return {
    FREE,
    TIER_NAMES,
    get: active,
    isFree: id => FREE.includes(id),
    canPlay: id => FREE.includes(id) || !!active(),
    isPro: () => { const a = active(); return !!a && (a.tier === 'mutexessis' || a.tier === 'merkez'); },
    activate,
    refresh,
    logout: () => write(null),
    onChange: fn => listeners.push(fn),
    request: data => post('/api/request', data),
    issue: data => post('/api/issue', data),
  };
})();
