(() => {
  const STORE_KEY = 'sehrli-doseme:v1';
  const $ = id => document.getElementById(id);

  const stage = $('stage');
  const ctx = stage.getContext('2d');
  const screens = { menu: $('menu'), settings: $('settings'), calibrate: $('calibrate'), report: $('report'), guide: $('guide'), pro: $('pro'), manual: $('manual'), proGuide: $('proGuide'), access: $('access'), admin: $('admin'), schedule: $('schedule') };
  const OVERLAYS = ['settings', 'report', 'guide', 'pro', 'manual', 'proGuide', 'access', 'admin'];
  const hud = $('hud');
  const hudText = $('hudText');

  const settings = Object.assign(
    { sensitivity: 0.5, sound: true, debug: false, deviceId: '', corners: null, mirror: false, view: 'projector', calm: false, sessionMin: 0, child: '', proFct: false, proRir: false, breakSec: 60, lessonSet: 'color', lessonTrials: 10, lessonDelay: 0, proToken: false, tokenGoal: 5, tokenReward: '', sched: [], proSelf: false, selfGoal: '', tokenAuto: true, tokenFills: 0 },
    load()
  );

  let mode = 'menu';
  let game = null;
  let W = 0;
  let H = 0;
  let wakeLock = null;
  let calDrag = -1;
  let calCorners = null;
  const previews = [];

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
  }

  const MODE_HINTS = {
    projector: 'Proyektor oyunu döşəməyə və ya divara salır, arxa kamera uşağın hərəkətini izləyir. İlk dəfə Ayarlardan kalibrləyin.',
    mirror: 'Ekran uşağın qarşısında durur, ön kamera onu güzgü kimi göstərir. Uşaq özünü ekranda görür və əli ilə oyuna toxunur. Proyektor lazım deyil.',
  };
  const isMirror = () => settings.view === 'mirror';

  function applyCorners() {
    if (isMirror()) Motion.setCorners(Motion.coverCorners(W || 4, H || 3, true));
    else Motion.setCorners(settings.corners || Motion.defaultCorners(settings.mirror));
  }

  function renderMode() {
    $('modeProjector').setAttribute('aria-pressed', String(!isMirror()));
    $('modeMirror').setAttribute('aria-pressed', String(isMirror()));
    $('modeHint').textContent = MODE_HINTS[isMirror() ? 'mirror' : 'projector'];
    $('openCalibrate').classList.toggle('hidden', isMirror());
  }

  async function setView(view) {
    if (settings.view === view) return;
    settings.view = view;
    save();
    renderMode();
    applyCorners();
    if (Motion.isOn() && !settings.deviceId) await startCamera();
  }

  function applySettings() {
    Motion.setSensitivity(settings.sensitivity);
    renderMode();
    applyCorners();
    Sound.setEnabled(settings.sound);
    Sound.setCalm(settings.calm);
    Games.setCalm(settings.calm);
    $('calmOn').checked = settings.calm;
    $('sensitivity').value = Math.round(settings.sensitivity * 100);
    $('sensOut').textContent = Math.round(settings.sensitivity * 100);
    $('soundOn').checked = settings.sound;
    $('debugOn').checked = settings.debug;
    $('sessionLen').value = String(settings.sessionMin || 0);
    $('childName').value = settings.child || '';
    $('proChild').value = settings.child || '';
    $('proFct').checked = settings.proFct;
    $('proRir').checked = settings.proRir;
    $('breakSec').value = String(settings.breakSec);
    $('lessonSet').value = settings.lessonSet;
    $('lessonTrials').value = String(settings.lessonTrials);
    $('lessonDelay').value = String(settings.lessonDelay || 0);
    $('proToken').checked = settings.proToken;
    $('tokenGoal').value = String(settings.tokenGoal);
    $('tokenReward').value = settings.tokenReward || '';
    $('proSelf').checked = !!settings.proSelf;
    $('tokenAuto').checked = settings.tokenAuto !== false;
    $('selfGoal').value = settings.selfGoal || '';
    renderSchedEdit();
    $('rirBtn').classList.toggle('hidden', !(settings.proRir && License.isPro()));
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Motion.setView(W, H);
    if (isMirror()) applyCorners();
    if (game) game.resize(W, H);
  }

  const liveInput = {
    hit(x, y, r) {
      // A little extra reach: a child's hand or foot rarely lands exactly on the target.
      const p = Motion.probe(x / W, y / H, (r * 1.2) / W);
      return { level: p.level, here: p.here, x: p.x * W, y: p.y * H };
    },
    active(fn) {
      Motion.forEachActive((nx, ny, a) => fn(nx * W, ny * H, a));
    },
  };

  function show(name) {
    Object.entries(screens).forEach(([k, el]) => {
      const visible = k === name || (OVERLAYS.includes(name) && k === 'menu');
      el.classList.toggle('hidden', !visible);
    });
  }

  function setStatus(text, kind = '') {
    const el = $('camStatus');
    el.textContent = text;
    el.className = `chip ${kind}`.trim();
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('Bu brauzer kameranı dəstəkləmir', 'err');
      return false;
    }
    try {
      setStatus('Kamera açılır…');
      await Motion.start(settings.deviceId || undefined, isMirror() ? 'user' : 'environment');
      applyCorners();
      setStatus('Kamera işləyir', 'ok');
      $('camToggle').textContent = 'Kameranı bağla';
      await fillCameraList();
      return true;
    } catch (err) {
      const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      setStatus(denied ? 'Kameraya icazə verilmədi' : 'Kamera açılmadı', 'err');
      if (settings.deviceId) { settings.deviceId = ''; save(); }
      return false;
    }
  }

  function stopCamera() {
    Motion.stop();
    setStatus('Kamera bağlıdır — toxunuşla sınaya bilərsiniz');
    $('camToggle').textContent = 'Kameranı aç';
  }

  async function fillCameraList() {
    const sel = $('camSelect');
    const cams = await Motion.listCameras();
    sel.innerHTML = '';
    const auto = new Option('Avtomatik', '');
    sel.add(auto);
    cams.forEach((c, i) => sel.add(new Option(c.label || `Kamera ${i + 1}`, c.deviceId)));
    sel.value = settings.deviceId || '';
  }

  async function keepAwake() {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
  }
  function releaseAwake() {
    try { wakeLock?.release(); } catch { /* already released */ }
    wakeLock = null;
  }

  let current = null;
  let intro = 0;
  let elapsed = 0;
  let limit = 0;
  let warned = false;
  let doneInfo = null;
  let choice = [];

  function play(def, chosen = false) {
    if (def.id === 'lesson' ? !License.isPro() : !License.canPlay(def.id)) { openAccess(def.id === 'lesson'); return; }
    Sound.unlock();
    current = def;
    game = def.create();
    game.resize(W, H);
    Report.start(def, settings.child, chosen);
    Games.setTracker(onTrack);
    tokens = 0;
    intro = 3;
    elapsed = 0;
    limit = (Number(settings.sessionMin) || 0) * 60;
    warned = false;
    mode = 'play';
    show(null);
    hud.classList.remove('hidden');
    keepAwake();
  }

  // FCT: asking for a break by card always works, in every game.
  let breakLeft = 0;
  let breakTotal = 0;
  const fctCard = { hold: 0 };
  function onTrack(kind, detail) {
    Report.track(kind, detail);
    if (detail === 'Fasilə' && settings.proFct) startBreak();
    if (kind === 'ok' && tokenOn() && mode === 'play') {
      tokens++;
      if (tokens >= tokenGoal()) startReward();
    }
  }

  // Token board (reinforcement): every correct answer fills a star; a full board pauses for the reward.
  let tokens = 0;
  let rewardLeft = 0;
  const tokenOn = () => settings.proToken && License.isPro();
  const tokenGoal = () => Number(settings.tokenGoal) || 5;
  const rewardText = () => (settings.tokenReward || '').trim() || 'Sevdiyin şey';
  // Reinforcement thinning: after three full boards in a row the goal grows 3 -> 5 -> 10.
  const TOKEN_STEPS = [3, 5, 10];
  function thinTokens() {
    if (settings.tokenAuto === false) return;
    settings.tokenFills = (Number(settings.tokenFills) || 0) + 1;
    const g = tokenGoal();
    const next = TOKEN_STEPS.find(v => v > g);
    if (settings.tokenFills >= 3 && next) {
      settings.tokenGoal = next;
      settings.tokenFills = 0;
      $('tokenGoal').value = String(next);
      Report.track('note', `lövhə hədəfi ${next} ulduza qalxdı`);
    }
    save();
  }
  function startReward() {
    Report.track('note', `lövhə doldu: ${rewardText()}`);
    thinTokens();
    rewardLeft = 6;
    mode = 'reward';
    hudText.textContent = '';
    Sound.success();
    Sound.say(`Afərin! Mükafat: ${rewardText()}`);
  }
  function drawTokens() {
    if (!tokenOn()) return;
    const n = tokenGoal();
    const S = Math.min(W, H);
    const s = Math.min(S * 0.075, (W * 0.6) / n);
    const pad = s * 0.25;
    const bw = n * s + pad * 2;
    box(14, H - s - pad * 2 - 18, bw, s + pad * 2, s * 0.35, 'rgba(15, 23, 42, 0.55)');
    ctx.font = `${Math.round(s * 0.8)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = i < tokens ? 1 : 0.25;
      ctx.fillStyle = '#000';
      ctx.fillText('⭐', 14 + pad + s * (i + 0.5), H - s / 2 - pad - 18);
    }
    ctx.globalAlpha = 1;
  }
  function drawReward(dt) {
    rewardLeft -= dt;
    const S = Math.min(W, H);
    ctx.fillStyle = '#422006';
    ctx.fillRect(0, 0, W, H);
    const k = Math.min(1, (6 - rewardLeft) / 0.5);
    ctx.font = `${Math.round(S * 0.2 * k)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎁', W / 2, H * 0.42);
    txt('Afərin!', W / 2, H * 0.16, S * 0.1, '#fef3c7', 900);
    txt(`Mükafat: ${rewardText()}`, W / 2, H * 0.7, S * 0.06, '#fde68a', 800);
    if (rewardLeft <= 0) { tokens = 0; mode = 'play'; Sound.chime(2); }
  }
  function startBreak() {
    if (mode !== 'play') return;
    Report.track('note', 'fasilə istədi');
    breakTotal = breakLeft = Number(settings.breakSec) || 60;
    fctCard.hold = 0;
    mode = 'break';
    hudText.textContent = '';
    Sound.soft(1);
  }
  function fctRect() {
    const s = Math.min(W, H) * 0.17;
    return { x: W - s - 14, y: H - s * 1.15 - 18, w: s, h: s * 1.15 };
  }
  function updateFct(dt) {
    if (!settings.proFct || !License.isPro() || current.id === 'cards') return;
    const r = fctRect();
    const lvl = liveInput.hit(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.4).level;
    fctCard.hold = lvl > 0.45 ? fctCard.hold + dt : Math.max(0, fctCard.hold - dt * 1.5);
    if (fctCard.hold >= 1) startBreak();
  }
  function drawFct() {
    if (!settings.proFct || !License.isPro() || current.id === 'cards') return;
    const r = fctRect();
    const k = Math.min(1, fctCard.hold);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = 12;
    box(r.x, r.y, r.w, r.h, r.w * 0.14, '#ddd6fe');
    ctx.restore();
    ctx.font = `${Math.round(r.w * 0.46)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🛋️', r.x + r.w / 2, r.y + r.h * 0.42);
    txt('Fasilə', r.x + r.w / 2, r.y + r.h * 0.84, r.w * 0.17, '#3b0764', 900);
    if (k > 0) box(r.x + r.w * 0.1, r.y + r.h - 8, r.w * 0.8 * k, 5, 3, '#7c3aed');
  }
  function drawBreak(dt) {
    breakLeft -= dt;
    if (hudText.textContent) hudText.textContent = '';
    const S = Math.min(W, H);
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(0, 0, W, H);
    const breath = (Math.sin(performance.now() / 1600) + 1) / 2;
    ctx.fillStyle = 'rgba(196, 181, 253, 0.12)';
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.5, S * (0.2 + breath * 0.04), 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${Math.round(S * 0.17)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🛋️', W / 2, H * 0.5);
    txt('Fasilə', W / 2, H * 0.14, S * 0.09, '#f5f3ff', 900);
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = S * 0.012;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.5, S * 0.25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, breakLeft / breakTotal));
    ctx.stroke();
    txt(`Sonra: ${current.title}`, W / 2, H * 0.86, S * 0.045, '#ddd6fe', 700);
    if (breakLeft <= 0) { mode = 'play'; Sound.chime(2); }
  }

  // RIR: the specialist interrupts a repetitive behavior with a short task.
  let redirect = null;
  function startRedirect() {
    if (mode !== 'play' || intro > 0) return;
    const S = Math.min(W, H);
    redirect = { t: 0, hold: 0, x: W * (0.25 + Math.random() * 0.5), y: H * (0.35 + Math.random() * 0.4), vx: S * 0.12, vy: S * 0.09 };
    mode = 'redirect';
    hudText.textContent = '';
    Sound.chime(4);
  }
  function drawRedirect(dt) {
    const S = Math.min(W, H);
    const r = S * 0.09;
    const d = redirect;
    d.t += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.x < r || d.x > W - r) d.vx *= -1;
    if (d.y < H * 0.25 || d.y > H - r) d.vy *= -1;
    const lvl = liveInput.hit(d.x, d.y, r * 1.1).level;
    d.hold = lvl > 0.45 ? d.hold + dt : Math.max(0, d.hold - dt);
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, W, H);
    txt('Topu tut!', W / 2, H * 0.12, S * 0.09, '#f0f9ff', 900);
    const g = ctx.createRadialGradient(d.x - r * 0.3, d.y - r * 0.3, r * 0.1, d.x, d.y, r);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(1, '#f97316');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.fill();
    if (d.hold > 0) {
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = S * 0.01;
      ctx.beginPath();
      ctx.arc(d.x, d.y, r * 1.25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, d.hold / 0.5));
      ctx.stroke();
    }
    if (d.hold >= 0.5 || d.t > 12) {
      Report.track('note', d.hold >= 0.5 ? 'yönləndirmə: alındı' : 'yönləndirmə: alınmadı');
      if (d.hold >= 0.5) Sound.success();
      redirect = null;
      mode = 'play';
    }
  }

  function endSession() {
    Games.setTracker(null);
    const s = Report.finish();
    game = null;
    mode = 'done';
    doneInfo = { title: current.title, stars: s ? s.ok : 0, today: Report.todayStars(settings.child), self: '' };
    hudText.textContent = '';
    Sound.success();
    // Self-management: the child rates the session before seeing the stars.
    if (settings.proSelf && License.isPro() && s) {
      selfRate = { s, hold: [0, 0], armed: false, t: 0 };
      mode = 'self';
    }
  }

  // Fidelity checklists in the specialist guide; ticks are kept on this device only.
  const FID_KEY = 'sehrli-doseme:fid';
  function bindFidelity() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(FID_KEY) || '{}'); } catch { saved = {}; }
    const boxes = [...document.querySelectorAll('[data-fid]')];
    const score = () => {
      document.querySelectorAll('[data-fid-score]').forEach(el => {
        const id = el.dataset.fidScore;
        const mine = boxes.filter(b => b.dataset.fid.split('-')[0] === id);
        const n = mine.filter(b => b.checked).length;
        const pct = Math.round((n / mine.length) * 100);
        el.textContent = n ? `${pct}%` : '';
        el.classList.toggle('good', pct >= 80);
      });
    };
    boxes.forEach(b => {
      b.checked = !!saved[b.dataset.fid];
      b.addEventListener('change', () => {
        saved[b.dataset.fid] = b.checked;
        try { localStorage.setItem(FID_KEY, JSON.stringify(saved)); } catch { /* storage full or blocked */ }
        score();
      });
    });
    $('fidSave').addEventListener('click', () => {
      const msg = $('fidMsg');
      msg.classList.remove('hidden');
      if (!settings.child) { msg.textContent = 'Əvvəlcə mütəxəssis panelində uşağın adını yazın.'; return; }
      const items = [];
      document.querySelectorAll('[data-fid-score]').forEach(el => {
        const id = el.dataset.fidScore;
        const mine = boxes.filter(b => b.dataset.fid.split('-')[0] === id);
        const n = mine.filter(b => b.checked).length;
        if (!n) return;
        const name = el.closest('summary').firstChild.textContent.trim();
        const pct = Math.round((n / mine.length) * 100);
        items.push(`sədaqət ${name}: ${pct}%${pct < 80 ? ' (aşağı)' : ''}`);
      });
      if (!items.length) { msg.textContent = 'Heç bir addım işarələnməyib.'; return; }
      Report.fidelity(settings.child, items);
      saved = {};
      try { localStorage.removeItem(FID_KEY); } catch { /* ignore */ }
      boxes.forEach(b => { b.checked = false; });
      score();
      msg.textContent = `${settings.child} üçün hesabata yazıldı: ${items.length} praktika.`;
      if (typeof renderReport === 'function') renderReport();
    });
    $('fidClear').addEventListener('click', () => {
      saved = {};
      try { localStorage.removeItem(FID_KEY); } catch { /* ignore */ }
      boxes.forEach(b => { b.checked = false; });
      score();
    });
    score();
  }

  // Self-management (SM): two big cards, chosen by holding a hand over one.
  // The choice is saved next to the real result so the specialist can compare them.
  let selfRate = null;
  function drawSelf(dt) {
    const S = Math.min(W, H);
    const d = selfRate;
    d.t += dt;
    ctx.fillStyle = '#0b1026';
    ctx.fillRect(0, 0, W, H);
    const goal = settings.selfGoal;
    txt(goal ? `${goal}?` : 'Bu gün yaxşı oynadın?', W / 2, H * 0.14, S * 0.07, '#f8fafc', 900);
    const land = W >= H;
    const cw = land ? W * 0.32 : W * 0.7, ch = land ? H * 0.58 : H * 0.3;
    const cards = [
      { e: '👍', t: 'Bacardım', c: '#22c55e', key: 'bacardım' },
      { e: '🤔', t: 'Hələ yox', c: '#f59e0b', key: 'hələ yox' },
    ];
    const levels = [];
    const pos = cards.map((c, i) => {
      const cx = land ? W * (0.3 + 0.4 * i) : W / 2;
      const cy = land ? H * 0.6 : H * (0.4 + 0.36 * i);
      levels.push(d.t > 0.8 ? liveInput.hit(cx, cy, Math.min(cw, ch) * 0.42).level : 0);
      return { cx, cy };
    });
    const active = levels.filter(l => l > 0.45).length;
    if (!active) d.armed = true;
    const best = active === 1 && d.armed ? levels.findIndex(l => l > 0.45) : -1;
    d.hold = d.hold.map((h, i) => (i === best ? h + dt : Math.max(0, h - dt * 1.5)));
    cards.forEach((c, i) => {
      const { cx, cy } = pos[i];
      const k = Math.min(1, d.hold[i] / 1.2);
      box(cx - cw / 2 - 6, cy - ch / 2 - 6, cw + 12, ch + 12, S * 0.04, k > 0 ? c.c : 'rgba(255,255,255,0.08)');
      box(cx - cw / 2, cy - ch / 2, cw, ch, S * 0.035, '#1e293b');
      ctx.font = `${Math.round(ch * 0.42)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.e, cx, cy - ch * 0.1);
      txt(c.t, cx, cy + ch * 0.32, Math.min(ch * 0.13, cw * 0.14), '#f8fafc', 900);
    });
    const done = d.hold.findIndex(h => h >= 1.2);
    if (done < 0 && d.t > 30) { selfRate = null; mode = 'done'; return; }
    if (done >= 0) {
      const s = d.s;
      const n = s.ok + s.miss;
      const real = n ? `düz ${s.ok}, səhv ${s.miss}` : `ulduz ${s.ok}`;
      Report.annotate(s, `özünüqiymət: ${cards[done].key}${goal ? ` (${goal})` : ''} · real: ${real}`);
      doneInfo.self = cards[done].e;
      Sound.success();
      selfRate = null;
      mode = 'done';
    }
  }

  function openChoose() {
    const pool = previews.filter(p => License.canPlay(p.def.id));
    choice = [];
    while (choice.length < 3 && pool.length) {
      choice.push({ p: pool.splice(Math.floor(Math.random() * pool.length), 1)[0], hold: 0 });
    }
    Sound.unlock();
    mode = 'choose';
    show(null);
    hud.classList.remove('hidden');
    hudText.textContent = '';
    keepAwake();
  }

  // Visual schedule (VS): picture steps shown one after another, "now" is highlighted.
  const SCHED_ITEMS = [
    { id: 'play', e: '🧸', t: 'Oyun' },
    { id: 'lesson', e: '📚', t: 'Dərs' },
    { id: 'eat', e: '🍎', t: 'Yemək' },
    { id: 'drink', e: '🥤', t: 'Su içmək' },
    { id: 'wc', e: '🚽', t: 'Tualet' },
    { id: 'wash', e: '🧼', t: 'Əl yumaq' },
    { id: 'break', e: '🛋️', t: 'Fasilə' },
    { id: 'draw', e: '🖍️', t: 'Rəsm' },
    { id: 'music', e: '🎵', t: 'Musiqi' },
    { id: 'move', e: '🤸', t: 'Hərəkət' },
    { id: 'walk', e: '🌳', t: 'Gəzinti' },
    { id: 'dress', e: '👕', t: 'Geyinmək' },
    { id: 'sleep', e: '😴', t: 'Yuxu' },
    { id: 'home', e: '🏠', t: 'Evə getmək' },
  ];
  const schedItem = id => SCHED_ITEMS.find(i => i.id === id);
  let schedIdx = 0;
  function renderSchedEdit() {
    const list = $('schedList');
    list.innerHTML = '';
    (settings.sched || []).forEach((id, i) => {
      const it = schedItem(id);
      if (!it) return;
      const li = document.createElement('li');
      li.textContent = `${it.e} ${it.t}`;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.setAttribute('aria-label', `${it.t} — sil`);
      rm.addEventListener('click', () => { settings.sched.splice(i, 1); save(); renderSchedEdit(); });
      li.append(rm);
      list.append(li);
    });
    $('schedShow').disabled = !(settings.sched || []).length;
  }
  function renderSchedShow() {
    const wrap = $('schedCards');
    wrap.innerHTML = '';
    settings.sched.forEach((id, i) => {
      const it = schedItem(id);
      if (!it) return;
      const c = document.createElement('div');
      c.className = `sched-card${i < schedIdx ? ' done' : ''}${i === schedIdx ? ' now' : ''}`;
      const ic = document.createElement('span');
      ic.className = 'ic';
      ic.textContent = it.e;
      const lb = document.createElement('span');
      lb.className = 'lb';
      lb.textContent = it.t;
      c.append(ic, lb);
      wrap.append(c);
    });
    const now = schedItem(settings.sched[schedIdx]);
    const next = schedItem(settings.sched[schedIdx + 1]);
    $('schedNow').textContent = now ? `İndi: ${now.t}${next ? ` · Sonra: ${next.t}` : ''}` : 'Hamısı bitdi! 🎉';
    $('schedNext').disabled = !now;
    if (now) Sound.say(`İndi ${now.t}`);
  }
  function bindSchedule() {
    const pick = $('schedPick');
    SCHED_ITEMS.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sched-chip';
      const ic = document.createElement('span');
      ic.textContent = it.e;
      b.append(ic, it.t);
      b.addEventListener('click', () => {
        settings.sched = settings.sched || [];
        if (settings.sched.length >= 8) return;
        settings.sched.push(it.id);
        save();
        renderSchedEdit();
      });
      pick.append(b);
    });
    $('schedClear').addEventListener('click', () => { settings.sched = []; save(); renderSchedEdit(); });
    $('schedShow').addEventListener('click', () => {
      if (!License.isPro() || !settings.sched.length) return;
      Sound.unlock();
      schedIdx = 0;
      show('schedule');
      renderSchedShow();
      keepAwake();
    });
    $('schedNext').addEventListener('click', () => {
      schedIdx++;
      if (schedIdx >= settings.sched.length) Sound.success(); else Sound.chime(2);
      renderSchedShow();
    });
    $('schedReset').addEventListener('click', () => { schedIdx = 0; renderSchedShow(); });
    $('schedBack').addEventListener('click', () => show('pro'));
  }

  function toMenu() {
    redirect = null;
    if (Report.active()) {
      Games.setTracker(null);
      Report.finish();
    }
    game = null;
    mode = 'menu';
    hud.classList.add('hidden');
    show('menu');
    releaseAwake();
  }

  function buildMenu() {
    const list = $('gameList');
    Games.forEach((def, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'game-card';
      card.setAttribute('aria-label', `${def.title} — oyunu başlat`);
      const cv = document.createElement('canvas');
      const meta = document.createElement('div');
      meta.className = 'meta';
      const h3 = document.createElement('h3');
      h3.textContent = def.title;
      const p = document.createElement('p');
      p.textContent = def.desc;
      const goal = document.createElement('span');
      goal.className = 'goal';
      goal.textContent = def.goal;
      const method = document.createElement('span');
      method.className = 'method';
      method.textContent = def.method;
      meta.append(h3, p, goal, method);
      const badge = document.createElement('span');
      card.append(cv, meta, badge);
      card.addEventListener('click', () => play(def));
      list.append(card);
      previews.push({ def, cv, ctx: cv.getContext('2d'), inst: def.create(), w: 0, h: 0, off: i * 1.9, t: 0, card, badge });
    });
    renderAccess();
  }

  function renderAccess() {
    const lic = License.get();
    const pro = License.isPro();
    previews.forEach(({ def, card, badge }) => {
      const open = License.canPlay(def.id);
      const free = License.isFree(def.id);
      card.classList.toggle('locked', !open);
      badge.className = open ? (free && !lic ? 'free' : '') : 'lock';
      badge.textContent = open ? (free && !lic ? 'Pulsuz' : '') : '🔒 Müraciətlə açılır';
      badge.hidden = !badge.textContent;
      card.setAttribute('aria-label', open ? `${def.title} — oyunu başlat` : `${def.title} — kilidlidir, açmaq üçün müraciət edin`);
    });
    const bar = $('accessBar');
    bar.classList.toggle('on', !!lic);
    $('accessText').innerHTML = '';
    const strong = document.createElement('strong');
    if (lic) {
      strong.textContent = `${License.TIER_NAMES[lic.tier]} paketi aktivdir`;
      $('accessText').append(strong, ` · ${lic.exp} tarixinədək`);
      $('openAccess').textContent = 'Paket';
      $('openAccess').classList.remove('primary');
    } else {
      strong.textContent = '2 oyun pulsuzdur.';
      $('accessText').append(strong, ' Qalan 15 oyun və mütəxəssis bölməsi müraciətdən sonra açılır.');
      $('openAccess').textContent = 'Bütün oyunları aç';
      $('openAccess').classList.add('primary');
    }
    $('landing').classList.toggle('compact', !!lic);
    $('openProBtn').classList.remove('hidden');
    $('openProBtn').textContent = pro ? 'Mütəxəssis rejimi' : '🔒 Mütəxəssis rejimi';
    $('rirBtn').classList.toggle('hidden', !(settings.proRir && pro));
    const box = $('licBox');
    box.classList.toggle('hidden', !lic);
    if (lic) $('licInfo').textContent = `${lic.name} · ${License.TIER_NAMES[lic.tier]} paketi · ${lic.exp} tarixinədək aktivdir.`;
    $('codeForm').classList.toggle('hidden', pro);
    $('reqForm').classList.toggle('hidden', pro);
    if (!pro && !screens.pro.classList.contains('hidden')) show('menu');
  }

  const OWNER_WA = '994552107111';

  function openAccess(forPro = false) {
    $('reqWa').classList.add('hidden');
    $('proHint').classList.toggle('hidden', forPro !== true);
    if (forPro === true) $('reqTier').value = 'mutexessis';
    $('codeMsg').textContent = '';
    $('reqMsg').textContent = '';
    show('access');
  }

  const msg = (id, text, kind = '') => {
    const el = $(id);
    el.textContent = text;
    el.className = `form-msg ${kind}`;
  };
  const REASONS = {
    invalid: 'Kod düzgün deyil. Göndərilən kodu tam köçürün.',
    expired: 'Bu kodun müddəti bitib. Yeniləmək üçün müraciət edin.',
    network: 'İnternet bağlantısı yoxdur. Bağlantını yoxlayıb yenidən cəhd edin.',
    empty: 'Kodu daxil edin.',
  };

  async function activateCode(code) {
    msg('codeMsg', 'Yoxlanılır…');
    const res = await License.activate(code);
    if (res.ok) {
      msg('codeMsg', '', 'ok');
      $('codeInput').value = '';
      return true;
    }
    msg('codeMsg', REASONS[res.reason] || 'Kod yoxlanıla bilmədi. Bir az sonra yenidən cəhd edin.', 'err');
    return false;
  }

  function bindAccess() {
    License.onChange(renderAccess);
    $('openAccess').addEventListener('click', openAccess);
    $('landAccess').addEventListener('click', openAccess);
    $('closeAccess').addEventListener('click', () => show('menu'));
    $('openProBtn').addEventListener('click', () => {
      if (!License.isPro()) { openAccess(true); return; }
      Report.abc.render($('abcBody'), settings.child); show('pro');
    });
    $('licLogout').addEventListener('click', () => {
      if (confirm('Paket bu cihazdan silinsin? Yenidən açmaq üçün kod lazım olacaq.')) License.logout();
    });
    $('codeForm').addEventListener('submit', async e => {
      e.preventDefault();
      await activateCode($('codeInput').value);
    });
    $('reqForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      msg('reqMsg', 'Göndərilir…');
      const tierLabel = $('reqTier').selectedOptions[0].textContent.split(' — ')[0];
      const waText = [`Salam! Sehrli Döşəmə üçün müraciət edirəm.`, `Ad: ${$('reqName').value.trim()}`, `Telefon: ${$('reqPhone').value.trim()}`, `Paket: ${tierLabel}`, $('reqNote').value.trim() ? `Qeyd: ${$('reqNote').value.trim()}` : ''].filter(Boolean).join('\n');
      $('reqWa').href = `https://wa.me/${OWNER_WA}?text=${encodeURIComponent(waText)}`;
      let res;
      try {
        res = await License.request({
          name: $('reqName').value, phone: $('reqPhone').value, tier: $('reqTier').value,
          note: $('reqNote').value, website: $('reqWebsite').value,
        });
      } catch { res = { ok: false, reason: 'network' }; }
      btn.disabled = false;
      if (res.ok) {
        msg('reqMsg', 'Müraciətiniz qəbul olundu. Tezliklə WhatsApp və ya zəng ilə əlaqə saxlayacağıq.', 'ok');
        $('reqWa').classList.remove('hidden');
        e.target.reset();
      } else if (res.reason === 'fields') {
        msg('reqMsg', 'Adınızı və düzgün telefon nömrəsini yazın.', 'err');
      } else {
        msg('reqMsg', 'Müraciət göndərilmədi. Aşağıdakı düymə ilə WhatsApp-da yazın.', 'err');
        $('reqWa').classList.remove('hidden');
      }
    });

    let pin = '';
    $('pinForm').addEventListener('submit', async e => {
      e.preventDefault();
      msg('pinMsg', 'Yoxlanılır…');
      let res;
      try { res = await License.issue({ pin: $('adminPin').value, check: true }); } catch { res = { reason: 'network' }; }
      if (res.ok) {
        pin = $('adminPin').value;
        $('adminPin').value = '';
        msg('pinMsg', '');
        $('pinForm').classList.add('hidden');
        $('issueForm').classList.remove('hidden');
      } else {
        msg('pinMsg', res.reason === 'pin' ? 'PIN səhvdir.' : 'Server cavab vermədi. Bir az sonra yenidən cəhd edin.', 'err');
      }
    });
    $('issueForm').addEventListener('submit', async e => {
      e.preventDefault();
      msg('issMsg', 'Yaradılır…');
      let res;
      try {
        res = await License.issue({ pin, name: $('issName').value, phone: $('issPhone').value, tier: $('issTier').value, months: Number($('issMonths').value) });
      } catch { res = { reason: 'network' }; }
      if (!res.ok) {
        msg('issMsg', res.reason === 'fields' ? 'Adı yazın.' : 'Kod yaradılmadı. Yenidən cəhd edin.', 'err');
        return;
      }
      msg('issMsg', '');
      const link = `${location.origin}/#kod=${res.code}`;
      const name = $('issName').value.trim();
      $('issInfo').textContent = `${name} · ${License.TIER_NAMES[res.tier]} · ${res.exp} tarixinədək`;
      $('issLink').value = res.code;
      $('issLink').dataset.link = link;
      const text = `Salam, ${name}! Sehrli Döşəmə — ${License.TIER_NAMES[res.tier]} paketiniz hazırdır (${res.exp} tarixinədək). Bu linki həmin cihazda açın, oyunlar avtomatik açılacaq:\n${link}\n\nLink açılmasa, saytda “Bütün oyunları aç” bölməsində bu kodu yazın:\n${res.code}`;
      const digits = $('issPhone').value.replace(/\D/g, '');
      const wa = digits.length === 10 && digits[0] === '0' ? `994${digits.slice(1)}` : digits.length === 9 ? `994${digits}` : digits;
      $('issWa').href = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
      $('issResult').classList.remove('hidden');
    });
    const copyBtn = (id, label, get) => $(id).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(get()); $(id).textContent = 'Kopyalandı'; }
      catch { $('issLink').select(); }
      setTimeout(() => { $(id).textContent = label; }, 1600);
    });
    copyBtn('issCopy', 'Kodu kopyala', () => $('issLink').value);
    copyBtn('issCopyLink', 'Linki kopyala', () => $('issLink').dataset.link);
    $('closeAdmin').addEventListener('click', () => {
      pin = '';
      $('pinForm').classList.remove('hidden');
      $('issueForm').classList.add('hidden');
      $('issResult').classList.add('hidden');
      show('menu');
    });
  }

  async function handleDeepLink() {
    const adm = location.hash.match(/^#admin=([\w-]+)$/);
    if (adm) {
      history.replaceState(null, '', location.pathname + location.search);
      try {
        const bin = atob(adm[1].replace(/-/g, '+').replace(/_/g, '/'));
        const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
        $('issName').value = String(d.n || '').slice(0, 60);
        $('issPhone').value = String(d.p || '').slice(0, 20);
        if (['valideyn', 'mutexessis', 'merkez'].includes(d.t)) $('issTier').value = d.t;
      } catch { /* malformed link, open empty form */ }
      show('admin');
      return;
    }
    const m = location.hash.match(/^#kod=([\w.-]+)$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    openAccess();
    if (await activateCode(m[1])) show('menu');
  }

  function sizePreview(p) {
    const r = p.cv.getBoundingClientRect();
    if (!r.width) return false;
    if (Math.abs(r.width - p.w) > 1) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      p.w = r.width;
      p.h = r.height;
      p.cv.width = Math.round(p.w * dpr);
      p.cv.height = Math.round(p.h * dpr);
      p.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      p.inst.resize(p.w, p.h);
    }
    return true;
  }

  function updatePreviews(dt) {
    Sound.setSilent(true);
    for (const p of previews) {
      if (!sizePreview(p)) continue;
      p.t += dt;
      const S = Math.min(p.w, p.h);
      const px = p.w * (0.5 + 0.38 * Math.sin(p.t * 0.7 + p.off));
      const py = p.h * (0.5 + 0.32 * Math.sin(p.t * 1.13 + p.off * 1.3));
      const fake = {
        hit(x, y, r) {
          const near = Math.hypot(x - px, y - py) < r + S * 0.05;
          return { level: near ? 1 : 0, here: near ? 1 : 0, x: px, y: py };
        },
        active(fn) {
          fn(px, py, 1);
          fn(px + S * 0.03, py, 0.8);
          fn(px, py + S * 0.03, 0.8);
        },
      };
      p.inst.update(dt, fake);
      p.inst.draw(p.ctx);
    }
    Sound.setSilent(false);
  }

  function drawCalibrationStage() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const s = Math.min(W, H) * 0.09;
    const pts = [[0, 0], [W, 0], [W, H], [0, H]];
    ctx.lineWidth = Math.max(6, s * 0.18);
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fde047';
    ctx.font = `900 ${Math.round(s * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pts.forEach(([x, y], i) => {
      const dx = x === 0 ? 1 : -1;
      const dy = y === 0 ? 1 : -1;
      const ox = x + dx * ctx.lineWidth / 2;
      const oy = y + dy * ctx.lineWidth / 2;
      ctx.beginPath();
      ctx.moveTo(ox + dx * s * 1.6, oy);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox, oy + dy * s * 1.6);
      ctx.stroke();
      ctx.fillText(String(i + 1), x + dx * s * 1.1, y + dy * s * 1.1);
    });
  }

  function drawCalView() {
    const cv = $('calView');
    const c = cv.getContext('2d');
    const w = cv.width;
    const h = cv.height;
    Motion.drawCamera(c, w, h);
    const pts = calCorners.map(([x, y]) => [x * w, y * h]);
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 2;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.stroke();
    c.font = '800 15px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    pts.forEach(([x, y], i) => {
      c.fillStyle = i === calDrag ? '#fde047' : '#38bdf8';
      c.beginPath();
      c.arc(x, y, 13, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#0a0f1f';
      c.fillText(String(i + 1), x, y + 1);
    });
    if (!Motion.isOn()) {
      c.fillStyle = 'rgba(255, 255, 255, 0.8)';
      c.font = '600 16px system-ui, sans-serif';
      c.fillText('Kamera bağlıdır', w / 2, h / 2);
    }
  }

  function calPoint(e) {
    const cv = $('calView');
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  function bindCalibration() {
    const cv = $('calView');
    cv.addEventListener('pointerdown', e => {
      const [x, y] = calPoint(e);
      let best = -1;
      let bestD = 0.08;
      calCorners.forEach(([cx, cy], i) => {
        const d = Math.hypot(cx - x, (cy - y) * 0.75);
        if (d < bestD) { bestD = d; best = i; }
      });
      calDrag = best;
      if (best >= 0) cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', e => {
      if (calDrag < 0) return;
      const [x, y] = calPoint(e);
      calCorners[calDrag] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
    });
    const end = () => { calDrag = -1; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    $('calMirror').addEventListener('click', () => {
      settings.mirror = !settings.mirror;
      calCorners = Motion.defaultCorners(settings.mirror);
    });
    $('calReset').addEventListener('click', () => {
      calCorners = Motion.defaultCorners(settings.mirror);
    });
    $('calSave').addEventListener('click', () => {
      settings.corners = calCorners.map(p => [p[0], p[1]]);
      Motion.setCorners(settings.corners);
      save();
      mode = 'menu';
      show('settings');
    });
  }

  async function openCalibration() {
    if (!Motion.isOn()) await startCamera();
    calCorners = (settings.corners || Motion.defaultCorners(settings.mirror)).map(p => [p[0], p[1]]);
    mode = 'calibrate';
    show('calibrate');
  }

  function bindUi() {
    $('camToggle').addEventListener('click', () => (Motion.isOn() ? stopCamera() : startCamera()));
    $('modeProjector').addEventListener('click', () => setView('projector'));
    $('modeMirror').addEventListener('click', () => setView('mirror'));
    $('openSettings').addEventListener('click', () => show('settings'));
    $('closeSettings').addEventListener('click', () => show('menu'));
    $('openCalibrate').addEventListener('click', openCalibration);
    $('backToMenu').addEventListener('click', toMenu);
    $('openChoose').addEventListener('click', openChoose);
    const renderReport = () => Report.render($('reportBody'), settings.child);
    $('openReport').addEventListener('click', () => { renderReport(); show('report'); });
    $('closeReport').addEventListener('click', () => show('menu'));
    $('openGuide').addEventListener('click', () => show('guide'));
    $('closeGuide').addEventListener('click', () => show('menu'));
    $('openManual').addEventListener('click', () => show('manual'));
    $('topManual').addEventListener('click', () => show('manual'));
    $('closeManual').addEventListener('click', () => show('menu'));
    $('openProGuide').addEventListener('click', () => show('proGuide'));
    $('closeProGuide').addEventListener('click', () => show('pro'));
    $('childName').addEventListener('input', e => {
      settings.child = e.target.value.trim();
      settings.tokenFills = 0;
      save();
      $('proChild').value = settings.child;
      renderReport();
    });
    $('reportCsv').addEventListener('click', () => Report.csv(settings.child));
    $('reportPrint').addEventListener('click', () => window.print());
    $('reportClear').addEventListener('click', () => {
      const who = settings.child;
      if (!confirm(who ? `${who} üçün bütün seanslar silinsin?` : 'Bütün seanslar silinsin?')) return;
      Report.clear(who);
      renderReport();
    });
    const setChild = v => {
      settings.child = v.trim();
      settings.tokenFills = 0;
      save();
      $('childName').value = settings.child;
      $('proChild').value = settings.child;
    };
    const renderAbc = () => Report.abc.render($('abcBody'), settings.child);
        $('proChild').addEventListener('input', e => { setChild(e.target.value); renderAbc(); });
    $('proFct').addEventListener('change', e => { settings.proFct = e.target.checked; save(); });
    $('proRir').addEventListener('change', e => {
      settings.proRir = e.target.checked;
      $('rirBtn').classList.toggle('hidden', !(settings.proRir && License.isPro()));
      save();
    });
    $('breakSec').addEventListener('change', e => { settings.breakSec = Number(e.target.value) || 60; save(); });
    $('lessonSet').addEventListener('change', e => { settings.lessonSet = e.target.value; save(); });
    $('lessonTrials').addEventListener('change', e => { settings.lessonTrials = Number(e.target.value) || 10; save(); });
    $('lessonStart').addEventListener('click', () => play(Games.lesson(settings.lessonSet, settings.lessonTrials, Number(settings.lessonDelay) || 0)));
    $('lessonDelay').addEventListener('change', e => { settings.lessonDelay = Number(e.target.value) || 0; save(); });
    $('proToken').addEventListener('change', e => { settings.proToken = e.target.checked; save(); });
    bindFidelity();
    $('proSelf').addEventListener('change', e => { settings.proSelf = e.target.checked; save(); });
    $('selfGoal').addEventListener('input', e => { settings.selfGoal = e.target.value.trim(); save(); });
    $('tokenGoal').addEventListener('change', e => { settings.tokenGoal = Number(e.target.value) || 5; settings.tokenFills = 0; save(); });
    $('tokenAuto').addEventListener('change', e => { settings.tokenAuto = e.target.checked; settings.tokenFills = 0; save(); });
    $('tokenReward').addEventListener('change', e => { settings.tokenReward = e.target.value.trim().slice(0, 30); save(); });
    bindSchedule();
    $('abcForm').addEventListener('submit', e => {
      e.preventDefault();
      const b = $('abcB').value.trim();
      if (!b) return;
      Report.abc.add({ child: settings.child, a: $('abcA').value, b, c: $('abcC').value, note: $('abcNote').value.trim() });
      $('abcB').value = '';
      $('abcNote').value = '';
      renderAbc();
    });
    $('abcCsv').addEventListener('click', () => Report.abc.csv(settings.child));
    $('abcClear').addEventListener('click', () => {
      const who = settings.child;
      if (!confirm(who ? `${who} üçün bütün ABC qeydləri silinsin?` : 'Bütün ABC qeydləri silinsin?')) return;
      Report.abc.clear(who);
      renderAbc();
    });
    $('proSettings').addEventListener('click', () => show('settings'));
    $('closePro').addEventListener('click', () => show('menu'));
    $('rirBtn').addEventListener('click', startRedirect);
    $('sessionLen').addEventListener('change', e => { settings.sessionMin = Number(e.target.value) || 0; save(); });

    $('fullscreen').addEventListener('click', () => {
      const el = document.documentElement;
      if (document.fullscreenElement) document.exitFullscreen?.();
      else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    });

    $('sensitivity').addEventListener('input', e => {
      settings.sensitivity = e.target.value / 100;
      $('sensOut').textContent = e.target.value;
      Motion.setSensitivity(settings.sensitivity);
      save();
    });
    $('soundOn').addEventListener('change', e => { settings.sound = e.target.checked; Sound.setEnabled(settings.sound); save(); });
    $('calmOn').addEventListener('change', e => {
      settings.calm = e.target.checked;
      Sound.setCalm(settings.calm);
      Games.setCalm(settings.calm);
      save();
    });
    $('debugOn').addEventListener('change', e => { settings.debug = e.target.checked; save(); });
    $('camSelect').addEventListener('change', async e => {
      settings.deviceId = e.target.value;
      save();
      if (Motion.isOn()) await startCamera();
    });

    let taps = 0;
    let tapTimer = 0;
    $('logo').addEventListener('click', () => {
      taps++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { taps = 0; }, 1500);
      if (taps >= 5) { taps = 0; show('admin'); }
    });

    const pokeAt = e => {
      if (mode !== 'play' && mode !== 'choose' && mode !== 'redirect') return;
      if (e.pointerType === 'mouse' && !e.buttons) return;
      Motion.poke(e.clientX / W, e.clientY / H, 0.045);
    };
    stage.addEventListener('pointerdown', e => { Sound.unlock(); held = { x: e.clientX, y: e.clientY }; pokeAt(e); });
    stage.addEventListener('pointermove', e => { if (held) held = { x: e.clientX, y: e.clientY }; pokeAt(e); });
    // A finger resting on the screen keeps "touching" so hold-to-select works without wiggling.
    const release = () => { held = null; };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => stage.addEventListener(n, release));

    window.addEventListener('keydown', e => {
      if ((e.key === 'y' || e.key === 'Y') && settings.proRir && License.isPro()) { startRedirect(); return; }
      if (e.key !== 'Escape') return;
      if (['play', 'choose', 'self', 'done', 'break', 'redirect', 'reward'].includes(mode)) toMenu();
      else if (mode === 'calibrate') { mode = 'menu'; show('settings'); }
      else if (OVERLAYS.some(k => !screens[k].classList.contains('hidden'))) show('menu');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && mode !== 'menu' && mode !== 'calibrate') keepAwake();
    });
    window.addEventListener('resize', resize);
  }

  function txt(text, x, y, size, color, weight = 800) {
    ctx.font = `${weight} ${Math.round(size)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  function box(x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  const preview = def => previews.find(p => p.def === def);

  // Before/after card: the child sees what happens now and what comes next.
  function drawIntro() {
    const S = Math.min(W, H);
    ctx.fillStyle = 'rgba(8, 12, 28, 0.86)';
    ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W * 0.36, S * 0.62);
    const bh = bw * 0.72;
    const gap = S * 0.07;
    const y = H / 2 - bh / 2;
    const x1 = W / 2 - bw - gap / 2;
    const x2 = W / 2 + gap / 2;
    txt('İndi', x1 + bw / 2, y - S * 0.05, S * 0.045, '#7dd3fc');
    txt('Sonra', x2 + bw / 2, y - S * 0.05, S * 0.045, '#c4b5fd');
    box(x1, y, bw, bh, S * 0.03, '#1e293b');
    const p = preview(current);
    if (p && p.cv.width) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x1, y, bw, bh * 0.74, [S * 0.03, S * 0.03, 0, 0]);
      ctx.clip();
      ctx.drawImage(p.cv, x1, y, bw, bh * 0.74);
      ctx.restore();
    }
    txt(current.title, x1 + bw / 2, y + bh * 0.87, bw * 0.09, '#f8fafc');
    box(x2, y, bw, bh, S * 0.03, '#2e1065');
    ctx.font = `${Math.round(bh * 0.38)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText('🧃', x2 + bw / 2, y + bh * 0.4);
    txt('Fasilə', x2 + bw / 2, y + bh * 0.87, bw * 0.09, '#f8fafc');
    txt('→', W / 2, H / 2, S * 0.07, '#e2e8f0', 900);
    if (limit) txt(`Oyun ${limit / 60} dəqiqə davam edəcək`, W / 2, y + bh + S * 0.08, S * 0.04, '#cbd5e1', 600);
    const k = 1 - intro / 3;
    box(W * 0.3, H - S * 0.08, W * 0.4, S * 0.012, S * 0.006, 'rgba(255,255,255,0.15)');
    box(W * 0.3, H - S * 0.08, W * 0.4 * k, S * 0.012, S * 0.006, '#38bdf8');
  }

  function drawTimer() {
    const left = Math.max(0, limit - elapsed);
    const S = Math.min(W, H);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, H - 8, W, 8);
    ctx.fillStyle = left < 30 ? '#f59e0b' : '#38bdf8';
    ctx.fillRect(0, H - 8, W * (left / limit), 8);
    if (left <= 10) {
      if (!warned) { warned = true; Sound.soft(0); }
      ctx.save();
      ctx.globalAlpha = 0.85;
      txt(String(Math.ceil(left)), W / 2, S * 0.12, S * 0.1, '#fde047', 900);
      ctx.restore();
    }
  }

  function drawDone() {
    const S = Math.min(W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1e1b4b');
    g.addColorStop(1, '#0b1026');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    txt('Oyun bitdi', W / 2, H * 0.2, S * 0.1, '#f8fafc', 900);
    txt(doneInfo.title, W / 2, H * 0.3, S * 0.045, '#a5b4fc', 700);
    const n = doneInfo.stars;
    const shown = Math.min(n, 10);
    const size = S * 0.08;
    ctx.font = `${Math.round(size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    for (let i = 0; i < shown; i++) ctx.fillText('⭐', W / 2 + (i - (shown - 1) / 2) * size * 1.15, H * 0.46);
    txt(n ? `Bu oyunda ${n} ulduz qazandın` : 'Bu dəfə ulduz yoxdur, növbəti dəfə alınacaq', W / 2, H * 0.58, S * 0.05, '#fde68a', 800);
    txt(`Bu gün cəmi: ${doneInfo.today} ulduz`, W / 2, H * 0.67, S * 0.04, '#cbd5e1', 600);
    txt('İndi fasilə vaxtıdır 🧃', W / 2, H * 0.82, S * 0.05, '#c4b5fd', 800);
    if (doneInfo.self) txt(`Sən özünü qiymətləndirdin ${doneInfo.self}`, W / 2, H * 0.92, S * 0.035, '#94a3b8', 700);
  }

  // The child picks the game by holding a hand over one of three pictures.
  function drawChoose(dt) {
    const S = Math.min(W, H);
    ctx.fillStyle = '#0b1026';
    ctx.fillRect(0, 0, W, H);
    txt('Nə oynayaq?', W / 2, H * 0.1, S * 0.08, '#f8fafc', 900);
    const land = W >= H * 1.1;
    let picked = null;
    choice.forEach((c, i) => {
      let tw, th, cx, cy;
      if (land) { tw = W * 0.28; th = Math.min(tw * 0.85, H * 0.62); cx = W * (0.2 + 0.3 * i); cy = H * 0.57; }
      else { th = H * 0.24; tw = Math.min(W * 0.84, th * 1.6); cx = W / 2; cy = H * (0.31 + 0.27 * i); }
      const x = cx - tw / 2;
      const y = cy - th / 2;
      const lvl = liveInput.hit(cx, cy, Math.min(tw, th) * 0.42).level;
      c.hold = lvl > 0.45 ? c.hold + dt : Math.max(0, c.hold - dt * 1.5);
      const k = Math.min(1, c.hold / 1.2);
      box(x - 6, y - 6, tw + 12, th + 12, S * 0.035, k > 0 ? `rgba(250, 204, 21, ${0.3 + k * 0.7})` : 'rgba(255,255,255,0.08)');
      box(x, y, tw, th, S * 0.03, '#1e293b');
      if (c.p.cv.width) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, tw, th * 0.78, [S * 0.03, S * 0.03, 0, 0]);
        ctx.clip();
        ctx.drawImage(c.p.cv, x, y, tw, th * 0.78);
        ctx.restore();
      }
      txt(c.p.def.title, cx, y + th * 0.89, Math.min(tw * 0.08, th * 0.1), '#f8fafc');
      box(x, y + th * 0.78 - 6, tw * k, 6, 3, '#facc15');
      if (c.hold >= 1.2) picked = c.p.def;
    });
    if (picked) play(picked, true);
  }

  let held = null;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    Motion.update(dt);
    if (held && (mode === 'play' || mode === 'choose' || mode === 'self' || mode === 'redirect')) Motion.poke(held.x / W, held.y / H, 0.045);

    if (mode === 'play' && game) {
      if (intro > 0) intro -= dt;
      else {
        game.update(dt, liveInput);
        elapsed += dt;
      }
      const behind = isMirror() && Motion.drawVideo(ctx, W, H, true);
      Games.setOverlay(behind);
      game.draw(ctx);
      Games.setOverlay(false);
      if (settings.debug) Motion.drawDebug(ctx, W, H);
      if (intro > 0) drawIntro();
      else {
        updateFct(dt);
        drawFct();
        drawTokens();
        if (limit) drawTimer();
      }
      const t = game.hud();
      if (hudText.textContent !== t) hudText.textContent = t;
      if (limit && elapsed >= limit) endSession();
    } else if (mode === 'break') {
      drawBreak(dt);
    } else if (mode === 'reward') {
      drawReward(dt);
    } else if (mode === 'redirect') {
      drawRedirect(dt);
    } else if (mode === 'choose') {
      drawChoose(dt);
    } else if (mode === 'self') {
      drawSelf(dt);
    } else if (mode === 'done') {
      drawDone();
    } else if (mode === 'calibrate') {
      drawCalibrationStage();
      drawCalView();
    } else if (!screens.menu.classList.contains('hidden')) {
      updatePreviews(dt);
    }
    requestAnimationFrame(frame);
  }

  buildMenu();
  bindUi();
  bindAccess();
  handleDeepLink();
  License.refresh();
  bindCalibration();
  applySettings();
  resize();
  requestAnimationFrame(frame);
})();

// Install (PWA): Chrome/Edge/Android get the browser prompt; iPhone/iPad Safari get short instructions.
(() => {
  const btn = document.getElementById('installBtn');
  const dlg = document.getElementById('iosInstall');
  if (!btn) return;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  if (standalone()) return;
  if (ios) btn.classList.remove('hidden');
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    btn.classList.remove('hidden');
  });
  addEventListener('appinstalled', () => { deferred = null; btn.classList.add('hidden'); });
  btn.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === 'accepted') btn.classList.add('hidden');
    } else if (ios && dlg && dlg.showModal) {
      dlg.showModal();
    }
  });
})();
