// Camera-based motion detection mapped onto the projected game area.
// The camera image is reduced to PW×PH, compared with the previous frame,
// and the resulting motion mask is sampled per game-grid cell through a
// homography defined by the four calibrated projection corners.
const Motion = (() => {
  const PW = 160;
  const PH = 120;
  const GW = 64;
  const GH = 36;
  const SAMPLES = 3;

  const grid = new Float32Array(GW * GH);
  const mask = new Uint8Array(PW * PH);
  // Presence: difference from a slowly adapting background, so a hand that
  // stops over a target stays visible for a few seconds instead of vanishing
  // like it does in the frame-to-frame motion mask.
  const pres = new Float32Array(GW * GH);
  const pmask = new Uint8Array(PW * PH);
  let back = null;
  let prev = null;
  let cellMap = new Int32Array(GW * GH * SAMPLES * SAMPLES);

  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  const proc = document.createElement('canvas');
  proc.width = PW;
  proc.height = PH;
  const pctx = proc.getContext('2d', { willReadFrequently: true });

  let stream = null;
  let sensitivity = 0.5;
  let corners = defaultCorners(false);
  let lastGlobal = 0;
  let viewRatio = GH / GW;
  // Only the part of the camera image that holds the projection is analysed,
  // so a small, distant projection still gets the full PW×PH detail.
  let crop = { x0: 0, y0: 0, x1: 1, y1: 1 };

  function cropFromCorners(c) {
    let x0 = 1;
    let y0 = 1;
    let x1 = 0;
    let y1 = 0;
    c.forEach(([x, y]) => {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    });
    const mx = (x1 - x0) * 0.04;
    const my = (y1 - y0) * 0.04;
    x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my);
    x1 = Math.min(1, x1 + mx); y1 = Math.min(1, y1 + my);
    if (x1 - x0 < 0.12 || y1 - y0 < 0.12) return { x0: 0, y0: 0, x1: 1, y1: 1 };
    return { x0, y0, x1, y1 };
  }

  function defaultCorners(mirror) {
    return mirror
      ? [[1, 0], [0, 0], [0, 1], [1, 1]]
      : [[0, 0], [1, 0], [1, 1], [0, 1]];
  }

  function solve(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-10) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, i) => row[n] / row[i]);
  }

  function homography(dst) {
    const src = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const [u, v] = src[i];
      const [x, y] = dst[i];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    const h = solve(A, b);
    if (!h) return null;
    return (u, v) => {
      const w = h[6] * u + h[7] * v + 1;
      return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
    };
  }

  function rebuildMap() {
    const H = homography(corners) || homography(defaultCorners(false));
    crop = cropFromCorners(corners);
    const cw = crop.x1 - crop.x0;
    const ch = crop.y1 - crop.y0;
    let k = 0;
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        for (let sy = 0; sy < SAMPLES; sy++) {
          for (let sx = 0; sx < SAMPLES; sx++) {
            const u = (gx + (sx + 0.5) / SAMPLES) / GW;
            const v = (gy + (sy + 0.5) / SAMPLES) / GH;
            const [x, y] = H(u, v);
            const px = Math.floor(((x - crop.x0) / cw) * PW);
            const py = Math.floor(((y - crop.y0) / ch) * PH);
            cellMap[k++] = px >= 0 && px < PW && py >= 0 && py < PH ? py * PW + px : -1;
          }
        }
      }
    }
  }

  async function start(deviceId, facing = 'environment') {
    stop();
    const video$ = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } }
      : { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } };
    stream = await navigator.mediaDevices.getUserMedia({ video: video$, audio: false });
    video.srcObject = stream;
    await video.play();
    prev = null;
    back = null;
  }

  function stop() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    video.srcObject = null;
    prev = null;
    back = null;
    mask.fill(0);
    pmask.fill(0);
    pres.fill(0);
  }

  async function listCameras() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter(d => d.kind === 'videoinput');
  }

  let lastTime = 0;
  function readFrame() {
    if (!stream || video.readyState < 2) return false;
    const now = video.currentTime;
    if (now === lastTime) return false;
    const fdt = Math.min(0.2, Math.max(0.01, now - lastTime || 0.033));
    lastTime = now;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    pctx.drawImage(video, crop.x0 * vw, crop.y0 * vh, (crop.x1 - crop.x0) * vw, (crop.y1 - crop.y0) * vh, 0, 0, PW, PH);
    const d = pctx.getImageData(0, 0, PW, PH).data;
    const thr = 60 - sensitivity * 48;
    const pthr = thr * 1.25;
    const first = !prev;
    if (first) { prev = new Uint8Array(PW * PH); back = new Float32Array(PW * PH); }
    // Background half-life ≈ 2 s: a still hand stays "present" for about 3–4 s.
    const alpha = 1 - Math.pow(0.5, fdt / 2);
    let moving = 0;
    let present = 0;
    for (let i = 0, j = 0; i < PW * PH; i++, j += 4) {
      const g = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
      const m = !first && Math.abs(g - prev[i]) > thr ? 1 : 0;
      mask[i] = m;
      moving += m;
      prev[i] = g;
      if (first) back[i] = g;
      const pm = !first && Math.abs(g - back[i]) > pthr ? 1 : 0;
      pmask[i] = pm;
      present += pm;
      back[i] += (g - back[i]) * alpha;
    }
    lastGlobal = moving / (PW * PH);
    // A sudden change across most of the image is a lighting or exposure
    // shift, not a child moving — ignore the frame.
    if (lastGlobal > 0.45) mask.fill(0);
    if (present / (PW * PH) > 0.55) {
      for (let i = 0, j = 0; i < PW * PH; i++, j += 4) back[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
      pmask.fill(0);
    }
    return true;
  }

  function update(dt) {
    const decay = Math.pow(0.02, dt);
    const fresh = readFrame();
    const minFrac = 0.34 - sensitivity * 0.26;
    const n = SAMPLES * SAMPLES;
    for (let c = 0, k = 0; c < GW * GH; c++) {
      let hits = 0;
      let phits = 0;
      let valid = 0;
      for (let s = 0; s < n; s++, k++) {
        const idx = cellMap[k];
        if (idx < 0) continue;
        valid++;
        hits += mask[idx];
        phits += pmask[idx];
      }
      let a = grid[c] * decay;
      if (fresh && valid) {
        const frac = hits / valid;
        if (frac >= minFrac) a = Math.max(a, Math.min(1, 0.55 + frac));
      }
      grid[c] = a;
      if (fresh && valid) {
        const pf = phits / valid;
        pres[c] = pf >= minFrac ? Math.min(1, 0.55 + pf) : pres[c] * 0.5;
      } else pres[c] *= decay;
    }
  }

  function poke(nx, ny, nr) {
    const x0 = Math.max(0, Math.floor((nx - nr) * GW));
    const x1 = Math.min(GW - 1, Math.floor((nx + nr) * GW));
    const y0 = Math.max(0, Math.floor((ny - nr / viewRatio) * GH));
    const y1 = Math.min(GH - 1, Math.floor((ny + nr / viewRatio) * GH));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5) / GW - nx;
        const dy = ((y + 0.5) / GH - ny) * viewRatio;
        if (dx * dx + dy * dy <= nr * nr) { grid[y * GW + x] = 1; pres[y * GW + x] = 1; }
      }
    }
  }

  // Maximum activation and weighted centroid of active cells within a
  // circle given in normalized game coordinates (radius relative to width).
  function probe(nx, ny, nr) {
    let max = 0;
    let here = 0;
    let sx = 0;
    let sy = 0;
    let sw = 0;
    const ry = nr / viewRatio;
    const x0 = Math.max(0, Math.floor((nx - nr) * GW));
    const x1 = Math.min(GW - 1, Math.floor((nx + nr) * GW));
    const y0 = Math.max(0, Math.floor((ny - ry) * GH));
    const y1 = Math.min(GH - 1, Math.floor((ny + ry) * GH));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const a = grid[y * GW + x];
        const pa = pres[y * GW + x];
        if (a < 0.3 && pa < 0.3) continue;
        const cx = (x + 0.5) / GW;
        const cy = (y + 0.5) / GH;
        const dx = cx - nx;
        const dy = (cy - ny) * viewRatio;
        if (dx * dx + dy * dy > nr * nr) continue;
        if (pa > here) here = pa;
        if (a < 0.3) continue;
        if (a > max) max = a;
        sx += cx * a; sy += cy * a; sw += a;
      }
    }
    return { level: max, here: Math.max(max, here), x: sw ? sx / sw : nx, y: sw ? sy / sw : ny };
  }

  function forEachActive(fn, min = 0.5) {
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const a = grid[y * GW + x];
        if (a >= min) fn((x + 0.5) / GW, (y + 0.5) / GH, a);
      }
    }
  }

  function drawDebug(ctx, w, h) {
    const cw = w / GW;
    const ch = h / GH;
    ctx.save();
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const a = grid[y * GW + x];
        if (a < 0.05) continue;
        ctx.fillStyle = `rgba(253, 224, 71, ${Math.min(0.6, a * 0.6)})`;
        ctx.fillRect(x * cw, y * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  function drawCamera(ctx, w, h) {
    if (stream && video.readyState >= 2) ctx.drawImage(video, 0, 0, w, h);
    else {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    const sx = (w * (crop.x1 - crop.x0)) / PW;
    const sy = (h * (crop.y1 - crop.y0)) / PH;
    const ox = w * crop.x0;
    const oy = h * crop.y0;
    for (let i = 0; i < PW * PH; i++) {
      if (mask[i]) ctx.fillRect(ox + (i % PW) * sx, oy + Math.floor(i / PW) * sy, sx, sy);
    }
    ctx.restore();
  }

  // Mirror mode shows the camera full-screen, cropped like object-fit: cover.
  // The same crop is used for drawing and for motion mapping so the child's
  // hand on screen lines up with what the game detects.
  function coverRect(w, h) {
    const vw = video.videoWidth || 4;
    const vh = video.videoHeight || 3;
    const va = vw / vh;
    const sa = w / h;
    if (sa > va) {
      const f = va / sa;
      return { x0: 0, y0: (1 - f) / 2, x1: 1, y1: (1 + f) / 2 };
    }
    const f = sa / va;
    return { x0: (1 - f) / 2, y0: 0, x1: (1 + f) / 2, y1: 1 };
  }

  function coverCorners(w, h, mirror) {
    const { x0, y0, x1, y1 } = coverRect(w, h);
    return mirror
      ? [[x1, y0], [x0, y0], [x0, y1], [x1, y1]]
      : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }

  function drawVideo(ctx, w, h, mirror) {
    if (!stream || video.readyState < 2) return false;
    const { x0, y0, x1, y1 } = coverRect(w, h);
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    ctx.save();
    if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, x0 * vw, y0 * vh, (x1 - x0) * vw, (y1 - y0) * vh, 0, 0, w, h);
    ctx.restore();
    return true;
  }

  function setCorners(c) {
    corners = c.map(p => [p[0], p[1]]);
    rebuildMap();
    prev = null;
    back = null;
  }

  rebuildMap();

  return {
    start,
    stop,
    listCameras,
    update,
    poke,
    probe,
    forEachActive,
    drawDebug,
    drawCamera,
    defaultCorners,
    coverCorners,
    drawVideo,
    hasVideo: () => !!stream && video.readyState >= 2 && video.videoWidth > 0,
    setCorners,
    getCorners: () => corners.map(p => [p[0], p[1]]),
    setSensitivity: v => { sensitivity = Math.max(0, Math.min(1, v)); },
    isOn: () => !!stream,
    globalMotion: () => lastGlobal,
    setView: (w, h) => { if (w > 0 && h > 0) viewRatio = h / w; },
  };
})();
