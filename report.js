const Report = (() => {
  const KEY = 'sehrli-doseme:sessions';
  const KEEP = 600;
  let cur = null;

  function all() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function store(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(-KEEP))); } catch { /* storage full or blocked */ }
  }

  function start(def, child, chosen) {
    cur = { at: Date.now(), game: def.id, title: def.title, child: child || '', chosen: !!chosen, sec: 0, ok: 0, miss: 0, hint: 0, notes: {} };
  }
  function track(kind, detail) {
    if (!cur) return;
    if (kind === 'ok' || kind === 'miss' || kind === 'hint') cur[kind]++;
    if (detail) cur.notes[detail] = (cur.notes[detail] || 0) + 1;
  }
  function finish() {
    if (!cur) return null;
    const s = cur;
    cur = null;
    s.sec = Math.round((Date.now() - s.at) / 1000);
    if (s.sec >= 10 || s.ok + s.miss + s.hint > 0 || Object.keys(s.notes).length) {
      const list = all();
      list.push(s);
      store(list);
    }
    return s;
  }

  const dayKey = ts => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const sameChild = (s, child) => !child || s.child.toLowerCase() === child.toLowerCase();

  function todayStars(child) {
    const today = dayKey(Date.now());
    return all().filter(s => sameChild(s, child) && dayKey(s.at) === today).reduce((n, s) => n + s.ok, 0);
  }

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? `${m} dəq ${s} san` : `${s} san`;
  }
  function accuracy(s) {
    const n = s.ok + s.miss;
    return s.miss && n ? `${Math.round((s.ok / n) * 100)}%` : '—';
  }
  function notes(s) {
    const parts = Object.entries(s.notes || {}).map(([k, v]) => (v > 1 ? `${k} ×${v}` : k));
    if (s.chosen) parts.unshift('oyunu uşaq seçdi');
    return parts.join(', ');
  }
  function when(ts) {
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function render(root, child) {
    root.replaceChildren();
    const list = all().filter(s => sameChild(s, child));
    const plays = list.filter(s => s.game !== 'fidelity');

    const total = plays.reduce((a, s) => ({ sec: a.sec + s.sec, ok: a.ok + s.ok, miss: a.miss + s.miss, hint: a.hint + s.hint }), { sec: 0, ok: 0, miss: 0, hint: 0 });
    const stats = el('div', 'stats');
    [
      ['Seans', String(plays.length)],
      ['Ümumi vaxt', fmtTime(total.sec)],
      ['Uğurlu', String(total.ok)],
      ['Səhv', String(total.miss)],
      ['İpucu', String(total.hint)],
    ].forEach(([k, v]) => {
      const c = el('div', 'stat');
      c.append(el('b', '', v), el('span', '', k));
      stats.append(c);
    });
    root.append(stats);

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const ts = Date.now() - i * 86400000;
      const key = dayKey(ts);
      const d = new Date(ts);
      days.push({ key, label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`, n: 0 });
    }
    list.forEach(s => {
      const d = days.find(x => x.key === dayKey(s.at));
      if (d) d.n += s.ok;
    });
    const max = Math.max(1, ...days.map(d => d.n));
    const chart = el('div', 'stars-chart');
    chart.append(el('h3', '', 'Ulduzlarım · son 7 gün'));
    const bars = el('div', 'bars');
    days.forEach(d => {
      const col = el('div', 'bar');
      const fill = el('i');
      fill.style.height = `${Math.round((d.n / max) * 100)}%`;
      col.append(el('b', '', d.n ? String(d.n) : ''), fill, el('span', '', d.label));
      bars.append(col);
    });
    chart.append(bars);
    root.append(chart);

    if (!list.length) {
      root.append(el('p', 'empty', 'Hələ seans yoxdur. Oyun bitəndə nəticə burada görünəcək.'));
      return;
    }
    const wrap = el('div', 'table-wrap');
    const table = el('table');
    const head = el('tr');
    ['Tarix', 'Uşaq', 'Oyun', 'Müddət', 'Uğurlu', 'Səhv', 'İpucu', 'Dəqiqlik', 'Qeyd'].forEach(h => head.append(el('th', '', h)));
    const thead = el('thead');
    thead.append(head);
    const tbody = el('tbody');
    list.slice().reverse().slice(0, 60).forEach(s => {
      const tr = el('tr');
      [when(s.at), s.child || '—', s.title, fmtTime(s.sec), String(s.ok), String(s.miss), String(s.hint), accuracy(s), notes(s)]
        .forEach(v => tr.append(el('td', '', v)));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    wrap.append(table);
    root.append(wrap);
  }

  function csv(child) {
    const rows = [['Tarix', 'Uşaq', 'Oyun', 'Müddət (san)', 'Uğurlu', 'Səhv', 'İpucu', 'Dəqiqlik', 'Qeyd']];
    all().filter(s => sameChild(s, child)).forEach(s => {
      rows.push([new Date(s.at).toLocaleString('az-AZ'), s.child, s.title, s.sec, s.ok, s.miss, s.hint, accuracy(s), notes(s)]);
    });
    download(rows, 'seans-hesabati');
  }

  // ABC records for functional behavior assessment. The tally of likely
  // functions is only a count of entries; the specialist draws the conclusion.
  const ABC_KEY = 'sehrli-doseme:abc';
  const FUNCTIONS = {
    'Diqqət göstərildi': 'Diqqət',
    'Tapşırıq götürüldü və ya təxirə salındı': 'Qaçma',
    'İstədiyi əşya verildi': 'Əşya',
    'Heç nə dəyişmədi': 'Sensor',
  };
  function abcAll() {
    try { return JSON.parse(localStorage.getItem(ABC_KEY)) || []; } catch { return []; }
  }
  function abcStore(list) {
    try { localStorage.setItem(ABC_KEY, JSON.stringify(list.slice(-KEEP))); } catch { /* storage full or blocked */ }
  }
  function abcAdd(rec) {
    const list = abcAll();
    list.push({ at: Date.now(), child: rec.child || '', a: rec.a, b: rec.b, c: rec.c, note: rec.note || '' });
    abcStore(list);
  }
  function abcRender(root, child) {
    root.replaceChildren();
    const list = abcAll().filter(s => sameChild(s, child));
    if (!list.length) {
      root.append(el('p', 'empty', 'Hələ qeyd yoxdur.'));
      return;
    }
    const counts = { Diqqət: 0, Qaçma: 0, Əşya: 0, Sensor: 0 };
    list.forEach(r => { const f = FUNCTIONS[r.c]; if (f) counts[f]++; });
    const max = Math.max(1, ...Object.values(counts));
    const box = el('div', 'fn-chart');
    box.append(el('h3', '', `Nəticəyə görə bölgü · ${list.length} qeyd`));
    Object.entries(counts).forEach(([k, v]) => {
      const line = el('div', 'fn-line');
      const track = el('div', 'fn-track');
      const fill = el('i');
      fill.style.width = `${Math.round((v / max) * 100)}%`;
      track.append(fill);
      line.append(el('span', '', k), track, el('b', '', String(v)));
      box.append(line);
    });
    box.append(el('small', '', 'Bu yalnız qeydlərin sayıdır. Davranışın funksiyasını mütəxəssis müşahidə və müsahibə ilə müəyyən edir.'));
    root.append(box);
    const wrap = el('div', 'table-wrap');
    const table = el('table');
    const head = el('tr');
    ['Tarix', 'Uşaq', 'Əvvəl (A)', 'Davranış (B)', 'Nəticə (C)', 'Qeyd'].forEach(x => head.append(el('th', '', x)));
    const thead = el('thead');
    thead.append(head);
    const tbody = el('tbody');
    list.slice().reverse().slice(0, 40).forEach(r => {
      const tr = el('tr');
      [when(r.at), r.child || '—', r.a, r.b, r.c, r.note].forEach(v => tr.append(el('td', '', v)));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    wrap.append(table);
    root.append(wrap);
  }
  function download(rows, name) {
    const text = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}-${dayKey(Date.now())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function abcCsv(child) {
    const rows = [['Tarix', 'Uşaq', 'Əvvəl (A)', 'Davranış (B)', 'Nəticə (C)', 'Qeyd']];
    abcAll().filter(s => sameChild(s, child)).forEach(r => rows.push([new Date(r.at).toLocaleString('az-AZ'), r.child, r.a, r.b, r.c, r.note]));
    download(rows, 'abc-qeydleri');
  }
  function abcClear(child) {
    abcStore(child ? abcAll().filter(s => !sameChild(s, child)) : []);
  }

  function clear(child) {
    store(child ? all().filter(s => !sameChild(s, child)) : []);
  }

  // Adds a note to an already saved session (used for the child's self-rating).
  function annotate(s, text) {
    if (!s) return;
    const list = all();
    let it = list.find(x => x.at === s.at && x.game === s.game);
    // A very short session is not stored by finish(); the self-rating makes it worth keeping.
    if (!it) { it = s; list.push(it); }
    it.notes = it.notes || {};
    it.notes[text] = 1;
    store(list);
  }

  // Fidelity check results are saved as their own row in the child's report.
  function fidelity(child, items) {
    const list = all();
    const notes = {};
    items.forEach(t => { notes[t] = 1; });
    list.push({ at: Date.now(), game: 'fidelity', title: 'Sədaqət yoxlaması', child: child || '', chosen: false, sec: 0, ok: 0, miss: 0, hint: 0, notes });
    store(list);
  }

  return {
    start, track, finish, annotate, fidelity, todayStars, render, csv, clear, active: () => !!cur,
    abc: { add: abcAdd, render: abcRender, csv: abcCsv, clear: abcClear },
  };
})();
