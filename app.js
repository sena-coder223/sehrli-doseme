(() => {
  const STORE_KEY = 'sehrli-doseme:v1';
  const $ = id => document.getElementById(id);

  const stage = $('stage');
  const ctx = stage.getContext('2d');
  const screens = { menu: $('menu'), settings: $('settings'), calibrate: $('calibrate') };
  const hud = $('hud');
  const hudText = $('hudText');

  const settings = Object.assign(
    { sensitivity: 0.5, sound: true, debug: false, deviceId: '', corners: null, mirror: false, view: 'projector', calm: false },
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
      const p = Motion.probe(x / W, y / H, r / W);
      return { level: p.level, x: p.x * W, y: p.y * H };
    },
    active(fn) {
      Motion.forEachActive((nx, ny, a) => fn(nx * W, ny * H, a));
    },
  };

  function show(name) {
    Object.entries(screens).forEach(([k, el]) => {
      const visible = k === name || (name === 'settings' && k === 'menu');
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

  function play(def) {
    Sound.unlock();
    game = def.create();
    game.resize(W, H);
    mode = 'play';
    show(null);
    hud.classList.remove('hidden');
    keepAwake();
  }

  function toMenu() {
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
      card.append(cv, meta);
      card.addEventListener('click', () => play(def));
      list.append(card);
      previews.push({ cv, ctx: cv.getContext('2d'), inst: def.create(), w: 0, h: 0, off: i * 1.9, t: 0 });
    });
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
          return { level: near ? 1 : 0, x: px, y: py };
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
      if (taps >= 5) { taps = 0; show('settings'); }
    });

    const pokeAt = e => {
      if (mode !== 'play') return;
      if (e.pointerType === 'mouse' && !e.buttons) return;
      Motion.poke(e.clientX / W, e.clientY / H, 0.045);
    };
    stage.addEventListener('pointerdown', e => { Sound.unlock(); pokeAt(e); });
    stage.addEventListener('pointermove', pokeAt);

    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (mode === 'play') toMenu();
      else if (mode === 'calibrate') { mode = 'menu'; show('settings'); }
      else if (!screens.settings.classList.contains('hidden')) show('menu');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && mode === 'play') keepAwake();
    });
    window.addEventListener('resize', resize);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    Motion.update(dt);

    if (mode === 'play' && game) {
      game.update(dt, liveInput);
      const behind = isMirror() && Motion.drawVideo(ctx, W, H, true);
      Games.setOverlay(behind);
      game.draw(ctx);
      Games.setOverlay(false);
      if (settings.debug) Motion.drawDebug(ctx, W, H);
      const t = game.hud();
      if (hudText.textContent !== t) hudText.textContent = t;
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
  bindCalibration();
  applySettings();
  resize();
  requestAnimationFrame(frame);
})();
