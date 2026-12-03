const Games = (() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  // In mirror mode the camera image sits under the game, so backgrounds
  // are painted translucent to keep the child visible.
  let overlay = false;
  let calm = false;
  let tracker = null;
  // Levels: success raises the level (1-3), three misses in a row quietly lower it,
  // so the child keeps succeeding (errorless learning). Each game remembers its level
  // for the rest of the session. Only counted during real play (tracker set).
  const levelMem = {};
  const freshLevel = (id, need) => ({ id, need, n: need ? (levelMem[id] || 1) : 1, ok: 0, miss: 0, show: 0 });
  let LV = freshLevel('', 0);
  const L = () => LV.n;
  function levelStep(kind) {
    if (!LV.need) return;
    if (kind === 'ok') {
      LV.miss = 0;
      if (++LV.ok >= LV.need && LV.n < 3) {
        LV.n++; LV.ok = 0; LV.show = 2.6; levelMem[LV.id] = LV.n;
        Sound.success();
        tracker('note', `səviyyə ${LV.n}`);
      }
    } else if (kind === 'miss') {
      if (++LV.miss >= 3 && LV.n > 1) {
        LV.n--; LV.ok = 0; LV.miss = 0; levelMem[LV.id] = LV.n;
        tracker('note', `səviyyə ${LV.n} (asanlaşdı)`);
      }
    }
  }
  const track = (kind, detail) => { if (tracker) { tracker(kind, detail); levelStep(kind); } };
  function drawLevel(ctx, w, h, dt) {
    if (LV.show <= 0) return;
    LV.show = Math.max(0, LV.show - dt);
    const S = Math.min(w, h);
    const a = Math.min(1, LV.show * 2, (2.6 - LV.show) * 4);
    const k = 1 + 0.15 * Math.max(0, 1 - (2.6 - LV.show) * 3);
    const bw = S * 0.78 * k, bh = S * 0.15 * k, x = (w - bw) / 2, y = h * 0.4 - bh / 2;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath(); ctx.roundRect(x, y, bw, bh, bh / 2); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = S * 0.008; ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = `900 ${Math.round(bh * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`Səviyyə ${LV.n} ` + '⭐'.repeat(LV.n), w / 2, y + bh / 2);
    ctx.restore();
  }
  function bg(ctx, w, h, fill) {
    ctx.save();
    if (overlay) ctx.globalAlpha = 0.35;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Each launch of a game starts from a different scene, theme or story, so the same
  // picture does not open every time. The first launch in a session is random.
  const rotation = {};
  function nextOf(key, n) {
    const v = key in rotation ? (rotation[key] + 1) % n : Math.floor(Math.random() * n);
    rotation[key] = v;
    return v;
  }
  function emojiOn(c, ch, x, y, size) {
    c.save();
    c.font = `${Math.round(size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ch, x, y);
    c.restore();
  }

  function angleTo(a, target, maxStep) {
    let d = ((target - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (d > maxStep) d = maxStep;
    if (d < -maxStep) d = -maxStep;
    return a + d;
  }

  function pond() {
    const THEMES = [
      { bg: ['#0c4a6e', '#134e4a'], light: '125, 211, 252', fish: ['#fb923c', '#facc15', '#f472b6', '#fda4af', '#fdba74', '#fef08a'], deco: 'lily' },
      { bg: ['#1e3a8a', '#0e7490'], light: '165, 243, 252', fish: ['#facc15', '#22d3ee', '#f472b6', '#a3e635', '#fb7185', '#ffffff'], deco: 'reef' },
      { bg: ['#020617', '#1e1b4b'], light: '196, 181, 253', fish: ['#fde047', '#67e8f9', '#f0abfc', '#86efac'], deco: 'night', glow: true },
    ];
    const TH = THEMES[nextOf('pond', THEMES.length)];
    const COLORS = TH.fish;
    let w = 1, h = 1, S = 1, t = 0;
    const fish = [];
    const ripples = [];
    let pads = [];

    function spawn() {
      return {
        x: rand(0.1, 0.9) * w, y: rand(0.1, 0.9) * h,
        a: rand(0, TAU), base: rand(0.05, 0.08), size: rand(0.05, 0.075),
        color: pick(COLORS), wag: rand(0, 6), flee: 0, seed: rand(0, 10),
      };
    }

    return {
      resize(nw, nh) {
        w = nw; h = nh; S = Math.min(w, h);
        if (!fish.length) for (let i = 0; i < 9; i++) fish.push(spawn());
        fish.forEach(f => { f.x = Math.min(f.x, w); f.y = Math.min(f.y, h); });
        pads = Array.from({ length: TH.deco === 'night' ? 14 : 4 }, () => ({ x: rand(0.05, 0.95) * w, y: rand(0.05, 0.95) * h, r: rand(0.06, 0.1) * S, rot: rand(0, TAU), ph: rand(0, TAU) }));
      },
      update(dt, input) {
        t += dt;
        input.active((x, y, a) => {
          if (ripples.length < 36 && Math.random() < 0.05 * a) ripples.push({ x, y, r: S * 0.01, life: 1 });
        });
        for (const f of fish) {
          const p = input.hit(f.x, f.y, S * 0.2);
          if (p.level > 0.4) {
            f.a = angleTo(f.a, Math.atan2(f.y - p.y, f.x - p.x), Math.PI);
            if (f.flee < 0.3) Sound.splash();
            f.flee = 1;
          }
          f.flee = Math.max(0, f.flee - dt * 0.7);
          f.a += Math.sin(t * 0.6 + f.seed) * 0.8 * dt;
          const m = S * 0.12;
          if (f.x < m || f.x > w - m || f.y < m || f.y > h - m) {
            f.a = angleTo(f.a, Math.atan2(h / 2 - f.y, w / 2 - f.x), 2.2 * dt);
          }
          const sp = S * (f.base + f.flee * 0.45);
          f.x += Math.cos(f.a) * sp * dt;
          f.y += Math.sin(f.a) * sp * dt;
          f.wag += dt * (5 + f.flee * 16);
        }
        for (const r of ripples) { r.r += S * 0.22 * dt; r.life -= dt * 0.7; }
        for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].life <= 0) ripples.splice(i, 1);
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, TH.bg[0]);
        g.addColorStop(1, TH.bg[1]);
        bg(ctx, w, h, g);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
          const cx = (0.5 + 0.45 * Math.sin(t * 0.13 + i * 1.7)) * w;
          const cy = (0.5 + 0.45 * Math.cos(t * 0.11 + i * 2.3)) * h;
          const rr = S * (0.25 + 0.08 * Math.sin(t * 0.4 + i));
          const lg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
          lg.addColorStop(0, `rgba(${TH.light}, 0.10)`);
          lg.addColorStop(1, `rgba(${TH.light}, 0)`);
          ctx.fillStyle = lg;
          ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        }
        ctx.restore();

        for (const p of pads) {
          if (TH.deco === 'reef') {
            // Seaweed swaying from the bottom plus a starfish here and there.
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.75)';
            ctx.lineWidth = S * 0.018;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.x, h);
            for (let k = 1; k <= 6; k++) ctx.lineTo(p.x + Math.sin(t * 1.1 + p.ph + k * 0.7) * S * 0.025 * k * 0.4, h - k * p.r * 0.9);
            ctx.stroke();
            emoji(ctx, '⭐', p.x + p.r, h - p.r * 0.5, p.r * 0.5);
            continue;
          }
          if (TH.deco === 'night') {
            // Fireflies drifting above the dark water.
            const fx = p.x + Math.sin(t * 0.5 + p.ph) * S * 0.05;
            const fy = p.y + Math.cos(t * 0.4 + p.ph) * S * 0.04;
            const a = 0.35 + 0.35 * Math.sin(t * 2 + p.ph);
            const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, S * 0.03);
            fg.addColorStop(0, `rgba(254, 240, 138, ${a})`);
            fg.addColorStop(1, 'rgba(254, 240, 138, 0)');
            ctx.fillStyle = fg;
            ctx.fillRect(fx - S * 0.03, fy - S * 0.03, S * 0.06, S * 0.06);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot + Math.sin(t * 0.3) * 0.05);
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, p.r, 0.35, TAU - 0.05);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(187, 247, 208, 0.35)';
          ctx.lineWidth = Math.max(1, S * 0.003);
          ctx.stroke();
          ctx.restore();
        }

        ctx.lineWidth = Math.max(1.5, S * 0.005);
        for (const r of ripples) {
          ctx.strokeStyle = `rgba(224, 242, 254, ${r.life * 0.5})`;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, TAU);
          ctx.stroke();
        }

        for (const f of fish) {
          const L = f.size * S;
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.a);
          if (TH.glow) {
            ctx.shadowColor = f.color;
            ctx.shadowBlur = L * 0.9;
          } else {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
            ctx.beginPath();
            ctx.ellipse(L * 0.15, L * 0.18, L, L * 0.42, 0, 0, TAU);
            ctx.fill();
          }
          const sw = Math.sin(f.wag) * L * 0.25;
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.moveTo(-L * 0.8, 0);
          ctx.lineTo(-L * 1.55, -L * 0.45 + sw);
          ctx.lineTo(-L * 1.45, sw * 0.3);
          ctx.lineTo(-L * 1.55, L * 0.45 + sw);
          ctx.closePath();
          ctx.fill();
          const bg = ctx.createLinearGradient(0, -L * 0.4, 0, L * 0.4);
          bg.addColorStop(0, '#fff7ed');
          bg.addColorStop(0.35, f.color);
          bg.addColorStop(1, f.color);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.ellipse(0, 0, L, L * 0.4, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(L * 0.55, -L * 0.1, L * 0.08, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      },
      hud: () => '',
    };
  }

  function balloons() {
    const PALETTE = [
      { name: 'Qırmızı', c: '#ef4444' }, { name: 'Sarı', c: '#facc15' },
      { name: 'Yaşıl', c: '#22c55e' }, { name: 'Mavi', c: '#3b82f6' },
      { name: 'Narıncı', c: '#f97316' }, { name: 'Bənövşəyi', c: '#a855f7' },
    ];
    const SKIES = [
      { top: '#1e3a8a', bottom: '#0ea5e9', cloud: 'rgba(255, 255, 255, 0.08)' },
      { top: '#7c2d12', bottom: '#fb923c', cloud: 'rgba(254, 215, 170, 0.12)' },
      { top: '#0f172a', bottom: '#312e81', cloud: 'rgba(196, 181, 253, 0.07)', stars: true },
      { top: '#065f46', bottom: '#a7f3d0', cloud: 'rgba(255, 255, 255, 0.12)' },
    ];
    const SKY = SKIES[nextOf('balloons', SKIES.length)];
    const GOLD = { name: 'Qızıl şar!', c: '#fbbf24' };
    let w = 1, h = 1, S = 1, t = 0, timer = 0, score = 0;
    const list = [];
    const bits = [];
    const labels = [];

    function spawn() {
      // Every few pops a golden balloon appears; the pace grows slowly with the score.
      const gold = score > 0 && score % 8 === 0 && !list.some(b => b.col === GOLD);
      const col = gold ? GOLD : pick(PALETTE);
      const r = S * (gold ? 0.11 : rand(0.07, 0.095) * [1, 1, 0.85, 0.72][L()]);
      const pace = (1 + Math.min(score, 40) * 0.012) * [1, 1, 1.1, 1.25][L()];
      list.push({ x: rand(0.1, 0.9) * w, y: h + r * 1.5, r, col, vy: S * rand(0.07, 0.11) * pace, ph: rand(0, TAU) });
    }

    function burst(b) {
      for (let i = 0; i < 22; i++) {
        const a = rand(0, TAU);
        const sp = S * rand(0.15, 0.5);
        bits.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: b.col.c });
      }
      labels.push({ text: b.col.name, x: b.x, y: b.y, life: 1.6, c: b.col.c });
    }

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        timer -= dt;
        if (timer <= 0 && list.length < 7) { spawn(); timer = rand(0.7, 1.3); }
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          b.y -= b.vy * dt;
          b.x += Math.sin(t * 0.9 + b.ph) * S * 0.03 * [1, 1, 2.5, 4][L()] * dt;
          if (input.hit(b.x, b.y, b.r * 1.15).level > 0.45) {
            burst(b);
            if (b.col === GOLD) { for (let k = 0; k < 3; k++) burst({ ...b, col: pick(PALETTE) }); Sound.success(); }
            list.splice(i, 1);
            score++;
            Sound.pop();
            track('ok');
          } else if (b.y < -b.r * 3) list.splice(i, 1);
        }
        for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += S * 0.6 * dt; p.life -= dt * 1.3; }
        for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
        for (const l of labels) { l.y -= S * 0.08 * dt; l.life -= dt; }
        for (let i = labels.length - 1; i >= 0; i--) if (labels[i].life <= 0) labels.splice(i, 1);
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, SKY.top);
        g.addColorStop(1, SKY.bottom);
        bg(ctx, w, h, g);
        if (SKY.stars) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          for (let i = 0; i < 40; i++) {
            const sx = ((i * 97.3) % 100) / 100 * w;
            const sy = ((i * 53.7) % 60) / 100 * h;
            ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 2 + i);
            ctx.fillRect(sx, sy, 2, 2);
          }
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = SKY.cloud;
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 0.31 + t * 0.012) % 1.3 - 0.15) * w;
          const cy = (0.15 + i * 0.2) * h;
          ctx.beginPath();
          ctx.ellipse(cx, cy, S * 0.22, S * 0.06, 0, 0, TAU);
          ctx.fill();
        }

        for (const b of list) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = Math.max(1, S * 0.003);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + b.r * 1.15);
          ctx.quadraticCurveTo(b.x + Math.sin(t * 2 + b.ph) * b.r * 0.4, b.y + b.r * 1.9, b.x, b.y + b.r * 2.6);
          ctx.stroke();
          ctx.fillStyle = b.col.c;
          ctx.beginPath();
          ctx.moveTo(b.x - b.r * 0.12, b.y + b.r * 1.22);
          ctx.lineTo(b.x + b.r * 0.12, b.y + b.r * 1.22);
          ctx.lineTo(b.x, b.y + b.r * 1.08);
          ctx.fill();
          const rg = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r * 1.2);
          rg.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
          rg.addColorStop(0.25, b.col.c);
          rg.addColorStop(1, b.col.c);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, b.r, b.r * 1.15, 0, 0, TAU);
          ctx.fill();
        }

        for (const p of bits) {
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, S * 0.008, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round(S * 0.075)}px system-ui, sans-serif`;
        ctx.lineJoin = 'round';
        for (const l of labels) {
          ctx.globalAlpha = Math.min(1, l.life);
          ctx.lineWidth = S * 0.012;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
          ctx.strokeText(l.text, l.x, l.y);
          ctx.fillStyle = l.c;
          ctx.fillText(l.text, l.x, l.y);
        }
        ctx.globalAlpha = 1;
      },
      hud: () => `Partladılan: ${score}`,
    };
  }

  function stars() {
    const WORDS = ['bir', 'iki', 'üç', 'dörd', 'beş', 'altı', 'yeddi', 'səkkiz', 'doqquz', 'on'];
    let w = 1, h = 1, S = 1, t = 0;
    let level = 1, got = 0, party = 0;
    let items = [];
    let flying = [];
    let sky = [];
    const confetti = [];

    function slotPos(i) {
      const gap = Math.min(S * 0.09, (w * 0.8) / level);
      return { x: w / 2 + (i - (level - 1) / 2) * gap, y: h * 0.1 };
    }

    function setup() {
      items = [];
      flying = [];
      got = 0;
      const minD = S * 0.2;
      for (let n = 0, tries = 0; n < level && tries < 800; tries++) {
        const x = rand(0.1, 0.9) * w;
        const y = rand(0.28, 0.88) * h;
        if (items.every(s => Math.hypot(s.x - x, s.y - y) > minD)) {
          items.push({ x, y, ph: rand(0, TAU), taken: false });
          n++;
        }
      }
      // Very small screens may not fit every star with full spacing.
      while (items.length < level) items.push({ x: rand(0.1, 0.9) * w, y: rand(0.3, 0.88) * h, ph: rand(0, TAU), taken: false });
    }

    function starPath(ctx, x, y, r, rot) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r;
        const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
    }

    return {
      resize(nw, nh) {
        w = nw; h = nh; S = Math.min(w, h);
        sky = Array.from({ length: 90 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(0.6, 1.8), ph: rand(0, TAU) }));
        setup();
      },
      update(dt, input) {
        t += dt;
        if (party > 0) {
          party -= dt;
          for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += S * 0.25 * dt; c.rot += c.vr * dt; }
          for (let i = confetti.length - 1; i >= 0; i--) if (confetti[i].y > h + 20) confetti.splice(i, 1);
          if (party <= 0) { confetti.length = 0; level = level % 10 + 1; setup(); }
          return;
        }
        const drift = [0, 0, 0.05, 0.1][L()];
        for (const s of items) {
          if (s.taken) continue;
          if (drift) {
            s.x += Math.cos(t * 0.7 + s.ph) * S * drift * dt;
            s.y += Math.sin(t * 0.9 + s.ph * 1.3) * S * drift * dt;
            s.x = Math.min(w * 0.93, Math.max(w * 0.07, s.x));
            s.y = Math.min(h * 0.9, Math.max(h * 0.26, s.y));
          }
          if (input.hit(s.x, s.y, S * (L() === 3 ? 0.09 : 0.11)).here > 0.45) {
            s.taken = true;
            const to = slotPos(got);
            flying.push({ x: s.x, y: s.y, sx: s.x, sy: s.y, tx: to.x, ty: to.y, p: 0 });
            got++;
            Sound.chime(got - 1);
            track('ok');
          }
        }
        for (const f of flying) {
          f.p = Math.min(1, f.p + dt * 1.6);
          const e = 1 - Math.pow(1 - f.p, 3);
          f.x = f.sx + (f.tx - f.sx) * e;
          f.y = f.sy + (f.ty - f.sy) * e - Math.sin(f.p * Math.PI) * S * 0.12;
        }
        if (got === level && flying.every(f => f.p >= 1)) {
          party = 2.8;
          Sound.success();
          const cols = ['#facc15', '#f472b6', '#38bdf8', '#a3e635', '#fb923c'];
          for (let i = 0; i < 120; i++) {
            confetti.push({ x: rand(0, w), y: rand(-h * 0.3, 0), vx: rand(-1, 1) * S * 0.08, vy: rand(0.1, 0.4) * S, rot: rand(0, TAU), vr: rand(-6, 6), c: pick(cols), s: S * rand(0.008, 0.016) });
          }
        }
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0b1026');
        g.addColorStop(1, '#312e81');
        bg(ctx, w, h, g);
        for (const d of sky) {
          ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + d.ph);
          ctx.fillStyle = '#e0e7ff';
          ctx.fillRect(d.x, d.y, d.r, d.r);
        }
        ctx.globalAlpha = 1;

        for (let i = 0; i < level; i++) {
          const p = slotPos(i);
          const r = S * 0.03;
          starPath(ctx, p.x, p.y, r, 0);
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.5)';
          ctx.lineWidth = Math.max(1, S * 0.003);
          ctx.stroke();
        }
        for (const f of flying) {
          starPath(ctx, f.x, f.y, S * (0.03 + 0.03 * (1 - f.p)), f.p * 4);
          ctx.fillStyle = '#fde047';
          ctx.fill();
        }

        for (const s of items) {
          if (s.taken) continue;
          const r = S * (0.06 + 0.006 * Math.sin(t * 3 + s.ph));
          const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.2);
          glow.addColorStop(0, 'rgba(253, 224, 71, 0.35)');
          glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(s.x - r * 2.2, s.y - r * 2.2, r * 4.4, r * 4.4);
          starPath(ctx, s.x, s.y, r, Math.sin(t + s.ph) * 0.2);
          ctx.fillStyle = '#fde047';
          ctx.fill();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (party > 0) {
          for (const c of confetti) {
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.rot);
            ctx.fillStyle = c.c;
            ctx.fillRect(-c.s, -c.s * 0.5, c.s * 2, c.s);
            ctx.restore();
          }
          ctx.fillStyle = '#fff';
          ctx.font = `900 ${Math.round(S * 0.22)}px system-ui, sans-serif`;
          ctx.fillText(String(level), w / 2, h * 0.48);
          ctx.font = `800 ${Math.round(S * 0.08)}px system-ui, sans-serif`;
          ctx.fillStyle = '#fde047';
          ctx.fillText(`Əla! ${WORDS[level - 1]} ulduz`, w / 2, h * 0.66);
        } else {
          ctx.fillStyle = 'rgba(224, 231, 255, 0.55)';
          ctx.font = `700 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
          ctx.fillText(`${WORDS[level - 1][0].toUpperCase() + WORDS[level - 1].slice(1)} ulduz topla`, w / 2, h * 0.95);
        }
      },
      hud: () => `Say: ${level}`,
    };
  }

  function trails() {
    let w = 1, h = 1, S = 1, t = 0;
    const layer = document.createElement('canvas');
    const lctx = layer.getContext('2d');

    return {
      resize(nw, nh) {
        w = nw; h = nh; S = Math.min(w, h);
        layer.width = Math.max(1, Math.round(w));
        layer.height = Math.max(1, Math.round(h));
        lctx.fillStyle = '#070a18';
        lctx.fillRect(0, 0, layer.width, layer.height);
      },
      update(dt, input) {
        t += dt;
        const fade = 1 - Math.pow(1 - 0.03, dt * 60);
        lctx.globalCompositeOperation = 'source-over';
        lctx.fillStyle = `rgba(7, 10, 24, ${fade})`;
        lctx.fillRect(0, 0, layer.width, layer.height);
        lctx.globalCompositeOperation = 'lighter';
        let count = 0;
        let sumX = 0;
        input.active((x, y, a) => {
          count++;
          sumX += x;
          const hue = (t * 35 + (x / w) * 160 + (y / h) * 60) % 360;
          const r = S * 0.06 * a;
          const g = lctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, `hsla(${hue}, 95%, 62%, 0.1)`);
          g.addColorStop(1, `hsla(${hue}, 95%, 62%, 0)`);
          lctx.fillStyle = g;
          lctx.fillRect(x - r, y - r, r * 2, r * 2);
        });
        if (count) Sound.soft(Math.floor((sumX / count / w) * 8));
      },
      draw(ctx) {
        ctx.save();
        if (overlay) ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(layer, 0, 0, w, h);
        ctx.restore();
      },
      hud: () => '',
    };
  }

  function burstInto(arr, x, y, color, S, n = 18) {
    if (calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = S * rand(0.12, 0.45);
      arr.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: color });
    }
  }
  function stepBits(arr, dt, S, gravity = 0.6) {
    for (const p of arr) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += S * gravity * dt; p.life -= dt * 1.3; }
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].life <= 0) arr.splice(i, 1);
  }
  function drawBits(ctx, arr, size) {
    for (const p of arr) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Shrinks the font when a line would run off a narrow (portrait) screen.
  function fitFont(ctx, text, x, size, weight, align) {
    const m = ctx.getTransform();
    const k = m.a || 1;
    const viewW = ctx.canvas.width / k;
    x = (m.a * x + m.e) / k;
    const room = (align === 'center' ? 2 * Math.min(x, viewW - x) : align === 'left' ? viewW - x : x) * 0.94;
    ctx.font = `${weight} ${Math.round(size)}px system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    if (room > 0 && tw > room) {
      size *= room / tw;
      ctx.font = `${weight} ${Math.round(size)}px system-ui, sans-serif`;
    }
    return size;
  }

  function label(ctx, text, x, y, size, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    size = fitFont(ctx, text, x, size, 800, 'center');
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function bubbles() {
    const ROOMS = [
      { a: '#0f766e', b: '#164e63' },
      { a: '#e0f2fe', b: '#7dd3fc', tiles: true },
      { a: '#4c1d95', b: '#db2777' },
      { a: '#14532d', b: '#65a30d' },
    ];
    const ROOM = ROOMS[nextOf('bubbles', ROOMS.length)];
    let w = 1, h = 1, S = 1, t = 0, timer = 0, score = 0;
    const list = [];
    const rings = [];

    function spawn() {
      const r = S * rand(0.045, 0.09) * [1, 1, 0.8, 0.65][L()];
      list.push({ x: rand(0.08, 0.92) * w, y: h + r, r, vy: S * rand(0.035, 0.07) * [1, 1, 1.25, 1.5][L()], ph: rand(0, TAU), hue: rand(0, 360) });
    }

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        timer -= dt;
        if (timer <= 0 && list.length < 14) { spawn(); timer = rand(0.35, 0.8); }
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          b.y -= b.vy * dt;
          b.x += Math.sin(t * 0.8 + b.ph) * S * 0.04 * [1, 1, 1.5, 2.2][L()] * dt;
          if (input.hit(b.x, b.y, b.r).level > 0.45) {
            rings.push({ x: b.x, y: b.y, r: b.r, life: 1, hue: b.hue });
            list.splice(i, 1);
            score++;
            Sound.chime(Math.floor(b.x / w * 8));
            track('ok');
          } else if (b.y < -b.r * 2) list.splice(i, 1);
        }
        for (const r of rings) { r.r += S * 0.25 * dt; r.life -= dt * 1.8; }
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) rings.splice(i, 1);
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, ROOM.a);
        g.addColorStop(1, ROOM.b);
        bg(ctx, w, h, g);
        if (ROOM.tiles) {
          // Bathroom tiles.
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 1;
          const ts = S * 0.12;
          for (let x = 0; x < w; x += ts) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
          for (let y = 0; y < h; y += ts) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        }
        for (const b of list) {
          const hue = (b.hue + t * 40) % 360;
          const rg = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.05, b.x, b.y, b.r);
          rg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
          rg.addColorStop(0.55, `hsla(${hue}, 90%, 75%, 0.10)`);
          rg.addColorStop(0.9, `hsla(${(hue + 80) % 360}, 90%, 70%, 0.35)`);
          rg.addColorStop(1, `hsla(${(hue + 160) % 360}, 90%, 80%, 0.7)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = Math.max(1, S * 0.002);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          ctx.ellipse(b.x - b.r * 0.38, b.y - b.r * 0.42, b.r * 0.18, b.r * 0.09, -0.6, 0, TAU);
          ctx.fill();
        }
        ctx.lineWidth = Math.max(1.5, S * 0.004);
        for (const r of rings) {
          ctx.strokeStyle = `hsla(${r.hue}, 90%, 80%, ${r.life * 0.8})`;
          ctx.setLineDash([S * 0.01, S * 0.015]);
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      },
      hud: () => `Köpük: ${score}`,
    };
  }

  // Find-the-target game shared by the colour and shape variants: one
  // target is named, only matching items respond, wrong ones just wobble.
  function shape(ctx, id, x, y, r) {
    ctx.beginPath();
    if (id === 'circle') ctx.arc(x, y, r, 0, TAU);
    else if (id === 'square') ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    else if (id === 'triangle') { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.75); ctx.lineTo(x - r * 0.95, y + r * 0.75); ctx.closePath(); }
    else if (id === 'star') {
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
    } else {
      ctx.moveTo(x, y + r * 0.85);
      ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.6, y - r * 1.15, x, y - r * 0.45);
      ctx.bezierCurveTo(x + r * 0.6, y - r * 1.15, x + r * 1.4, y - r * 0.1, x, y + r * 0.85);
    }
  }

  function hunt(kind) {
    const COLORS = [
      { name: 'Qırmızı rəngi', c: '#ef4444' }, { name: 'Sarı rəngi', c: '#facc15' },
      { name: 'Yaşıl rəngi', c: '#22c55e' }, { name: 'Mavi rəngi', c: '#3b82f6' },
      { name: 'Narıncı rəngi', c: '#f97316' }, { name: 'Bənövşəyi rəngi', c: '#a855f7' },
    ];
    const SHAPES = [
      { id: 'circle', name: 'Dairəni' }, { id: 'square', name: 'Kvadratı' },
      { id: 'triangle', name: 'Üçbucağı' }, { id: 'star', name: 'Ulduzu' }, { id: 'heart', name: 'Ürəyi' },
    ];
    const TINTS = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#a855f7', '#ec4899'];
    const PER_ROUND = 3;
    // Prompting with time delay: if no correct answer comes, the targets start to pulse.
    const PROMPT_AFTER = 5;
    let w = 1, h = 1, S = 1, t = 0, found = 0, total = 0, party = 0, idle = 0, round = 0;
    let prompted = false;
    let target = null;
    let items = [];
    const bits = [];

    function setup() {
      const pool = kind === 'color' ? COLORS : SHAPES;
      let next = pick(pool);
      while (target && next === target && pool.length > 1) next = pick(pool);
      target = next;
      found = 0;
      idle = 0;
      prompted = false;
      items = [];
      // Behavioral momentum: two easy rounds (one distractor), then a harder one.
      // Level 2: more distractors; level 3: a full field and the pieces drift slowly.
      const n = L() === 1 ? (round++ % 3 === 2 ? 9 : 4) : L() === 2 ? (round++ % 2 ? 9 : 6) : 10;
      const minD = S * 0.19;
      for (let i = 0, tries = 0; items.length < n && tries < 1500; tries++) {
        const x = rand(0.1, 0.9) * w;
        const y = rand(0.24, 0.9) * h;
        if (!items.every(o => Math.hypot(o.x - x, o.y - y) > minD) && tries < 1400) continue;
        const good = i < PER_ROUND;
        let look;
        if (kind === 'color') {
          look = good ? target : pick(COLORS.filter(c => c !== target));
          items.push({ x, y, good, color: look.c, shape: 'circle', ph: rand(0, TAU), wob: 0, done: false });
        } else {
          look = good ? target : pick(SHAPES.filter(s => s !== target));
          items.push({ x, y, good, color: pick(TINTS), shape: look.id, ph: rand(0, TAU), wob: 0, done: false });
        }
        i++;
      }
    }

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); setup(); },
      update(dt, input) {
        t += dt;
        stepBits(bits, dt, S);
        if (party > 0) {
          party -= dt;
          if (party <= 0) setup();
          return;
        }
        idle += dt;
        if (idle > PROMPT_AFTER && !prompted) { prompted = true; track('hint'); }
        const move = L() === 3 ? S * 0.035 : 0;
        for (const o of items) {
          if (o.done) continue;
          if (move) {
            o.x = Math.min(w * 0.93, Math.max(w * 0.07, o.x + Math.cos(t * 0.6 + o.ph) * move * dt));
            o.y = Math.min(h * 0.92, Math.max(h * 0.22, o.y + Math.sin(t * 0.5 + o.ph * 2) * move * dt));
          }
          o.wob = Math.max(0, o.wob - dt * 1.5);
          if (input.hit(o.x, o.y, S * 0.075).level < 0.45) continue;
          if (o.good) {
            o.done = true;
            found++;
            total++;
            idle = 0;
            prompted = false;
            track('ok');
            burstInto(bits, o.x, o.y, o.color, S);
            Sound.chime(found + 1);
            if (found === PER_ROUND) { party = 2.4; Sound.success(); }
          } else if (o.wob <= 0) {
            o.wob = 1;
            track('miss');
          }
        }
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, kind === 'color' ? '#1e1b4b' : '#3b0764');
        g.addColorStop(1, kind === 'color' ? '#0f172a' : '#1e1b4b');
        bg(ctx, w, h, g);
        const r = S * 0.065;
        for (const o of items) {
          if (o.done) continue;
          const dx = Math.sin(t * 22) * o.wob * S * 0.012;
          const y = o.y + Math.sin(t * 1.6 + o.ph) * S * 0.008;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
          ctx.shadowBlur = S * 0.02;
          ctx.shadowOffsetY = S * 0.008;
          shape(ctx, o.shape, o.x + dx, y, r);
          ctx.fillStyle = o.color;
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
          ctx.lineWidth = Math.max(1.5, S * 0.004);
          shape(ctx, o.shape, o.x + dx, y, r);
          ctx.stroke();
          if (o.good && idle > PROMPT_AFTER && party <= 0) {
            const p = (Math.sin(t * 4) + 1) / 2;
            ctx.save();
            ctx.globalAlpha = 0.35 + p * 0.5;
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = S * 0.008;
            ctx.beginPath();
            ctx.arc(o.x, y, r * (1.35 + p * 0.25), 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
        drawBits(ctx, bits, S * 0.008);

        const ty = h * 0.1;
        const text = `${target.name} tap`;
        let fs = S * 0.06;
        ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
        let tw = ctx.measureText(text).width;
        const room = w * 0.9;
        const need = tw + fs * 1.64;
        if (need > room) { fs *= room / need; tw *= room / need; }
        const ir = fs * 0.62;
        const gap = fs * 0.4;
        const left = w / 2 - (tw + ir * 2 + gap) / 2;
        if (kind === 'color') {
          ctx.fillStyle = target.c;
          ctx.beginPath();
          ctx.arc(left + ir, ty, ir, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = '#e2e8f0';
          shape(ctx, target.id, left + ir, ty, ir);
          ctx.fill();
        }
        label(ctx, text, left + ir * 2 + gap + tw / 2, ty, fs, '#fff');
        if (party > 0) label(ctx, 'Əla!', w / 2, h * 0.5, S * 0.16, '#fde047', Math.min(1, party));
      },
      hud: () => `Tapılan: ${total}`,
    };
  }

  function music() {
    const KEYS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7'];
    let w = 1, h = 1, S = 1, t = 0;
    const glow = new Float32Array(KEYS.length);
    const cool = new Float32Array(KEYS.length);
    const notes = [];

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        const kw = w / KEYS.length;
        for (let i = 0; i < KEYS.length; i++) {
          glow[i] = Math.max(0, glow[i] - dt * 1.6);
          cool[i] = Math.max(0, cool[i] - dt);
          let hit = 0;
          for (let k = 0; k < 4 && !hit; k++) {
            const p = input.hit(kw * (i + 0.5), h * (0.2 + k * 0.2), Math.min(kw * 0.45, h * 0.12));
            if (p.level > 0.45) hit = 1;
          }
          if (hit && cool[i] <= 0) {
            glow[i] = 1;
            cool[i] = 0.35;
            Sound.note(i);
            notes.push({ x: kw * (i + 0.5), y: h * 0.75, vy: -S * rand(0.18, 0.3), life: 1.4, c: KEYS[i], s: rand(-1, 1) });
          }
        }
        for (const n of notes) { n.y += n.vy * dt; n.x += Math.sin(t * 3 + n.s) * S * 0.04 * dt; n.life -= dt * 0.7; }
        for (let i = notes.length - 1; i >= 0; i--) if (notes[i].life <= 0) notes.splice(i, 1);
      },
      draw(ctx) {
        bg(ctx, w, h, '#0b1020');
        const kw = w / KEYS.length;
        const pad = kw * 0.08;
        for (let i = 0; i < KEYS.length; i++) {
          const x = i * kw + pad;
          const g = glow[i];
          ctx.save();
          ctx.globalAlpha = (overlay ? 0.25 : 0.35) + g * 0.6;
          if (g > 0) { ctx.shadowColor = KEYS[i]; ctx.shadowBlur = S * 0.08 * g; }
          ctx.fillStyle = KEYS[i];
          ctx.beginPath();
          ctx.roundRect(x, h * 0.06, kw - pad * 2, h * 0.88, Math.min(kw * 0.25, S * 0.04));
          ctx.fill();
          ctx.restore();
        }
        for (const n of notes) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, n.life);
          ctx.fillStyle = n.c;
          ctx.strokeStyle = n.c;
          const r = S * 0.022;
          ctx.beginPath();
          ctx.ellipse(n.x, n.y, r * 1.2, r * 0.9, -0.4, 0, TAU);
          ctx.fill();
          ctx.lineWidth = Math.max(2, S * 0.006);
          ctx.beginPath();
          ctx.moveTo(n.x + r * 1.05, n.y);
          ctx.lineTo(n.x + r * 1.05, n.y - r * 3.2);
          ctx.lineTo(n.x + r * 2.2, n.y - r * 2.6);
          ctx.stroke();
          ctx.restore();
        }
      },
      hud: () => '',
    };
  }

  function reveal() {
    const SCENES = ['Kənd evi', 'Dəniz', 'Gecə', 'Bağ', 'Dənizin dibi'];
    const COLS = 24;
    const ROWS = 14;
    let w = 1, h = 1, S = 1, t = 0, idx = -1, party = 0, pct = 0;
    const art = document.createElement('canvas');
    const actx = art.getContext('2d');
    const cover = document.createElement('canvas');
    const cctx = cover.getContext('2d');
    const cleared = new Uint8Array(COLS * ROWS);
    const bits = [];

    function paintScene(c, W, H, k) {
      const s = Math.min(W, H);
      if (k === 0) {
        let g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#7dd3fc'); g.addColorStop(1, '#e0f2fe');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = '#fde047'; c.beginPath(); c.arc(W * 0.82, H * 0.2, s * 0.1, 0, TAU); c.fill();
        c.fillStyle = '#4ade80'; c.beginPath(); c.ellipse(W * 0.3, H * 1.05, W * 0.6, H * 0.4, 0, 0, TAU); c.fill();
        c.fillStyle = '#22c55e'; c.beginPath(); c.ellipse(W * 0.85, H * 1.1, W * 0.5, H * 0.45, 0, 0, TAU); c.fill();
        const hx = W * 0.42, hy = H * 0.5, hw = s * 0.36;
        c.fillStyle = '#fef3c7'; c.fillRect(hx - hw / 2, hy, hw, hw * 0.7);
        c.fillStyle = '#dc2626'; c.beginPath(); c.moveTo(hx - hw * 0.62, hy); c.lineTo(hx, hy - hw * 0.5); c.lineTo(hx + hw * 0.62, hy); c.closePath(); c.fill();
        c.fillStyle = '#92400e'; c.fillRect(hx - hw * 0.1, hy + hw * 0.32, hw * 0.2, hw * 0.38);
        c.fillStyle = '#38bdf8'; c.fillRect(hx - hw * 0.4, hy + hw * 0.15, hw * 0.18, hw * 0.16); c.fillRect(hx + hw * 0.22, hy + hw * 0.15, hw * 0.18, hw * 0.16);
        c.fillStyle = '#78350f'; c.fillRect(W * 0.75, H * 0.5, s * 0.04, s * 0.25);
        c.fillStyle = '#16a34a'; c.beginPath(); c.arc(W * 0.75 + s * 0.02, H * 0.47, s * 0.11, 0, TAU); c.fill();
        c.fillStyle = '#ef4444'; [[-0.05, -0.03], [0.04, 0.02], [0.0, -0.08]].forEach(([dx, dy]) => { c.beginPath(); c.arc(W * 0.77 + s * dx, H * 0.47 + s * dy, s * 0.015, 0, TAU); c.fill(); });
      } else if (k === 1) {
        let g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#fdba74'); g.addColorStop(0.5, '#fde68a'); g.addColorStop(0.5, '#0ea5e9'); g.addColorStop(1, '#0369a1');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = '#fb923c'; c.beginPath(); c.arc(W * 0.5, H * 0.5, s * 0.14, Math.PI, 0); c.fill();
        c.strokeStyle = 'rgba(255, 255, 255, 0.6)'; c.lineWidth = s * 0.008;
        for (let i = 0; i < 6; i++) { c.beginPath(); const y = H * (0.6 + i * 0.07); for (let x = 0; x <= W; x += s * 0.05) c.lineTo(x, y + Math.sin(x / (s * 0.05) + i) * s * 0.01); c.stroke(); }
        const bx = W * 0.3, by = H * 0.58;
        c.fillStyle = '#7c2d12'; c.beginPath(); c.moveTo(bx - s * 0.16, by); c.lineTo(bx + s * 0.16, by); c.lineTo(bx + s * 0.11, by + s * 0.07); c.lineTo(bx - s * 0.11, by + s * 0.07); c.closePath(); c.fill();
        c.fillStyle = '#f8fafc'; c.beginPath(); c.moveTo(bx, by - s * 0.25); c.lineTo(bx, by - s * 0.01); c.lineTo(bx + s * 0.14, by - s * 0.01); c.closePath(); c.fill();
        c.fillStyle = '#334155'; c.fillRect(bx - s * 0.006, by - s * 0.26, s * 0.012, s * 0.26);
        c.strokeStyle = '#1e293b'; c.lineWidth = s * 0.006;
        [[0.7, 0.25], [0.76, 0.2], [0.64, 0.3]].forEach(([x, y]) => { c.beginPath(); c.arc(W * x - s * 0.02, H * y, s * 0.02, Math.PI * 1.1, Math.PI * 1.9); c.arc(W * x + s * 0.02, H * y, s * 0.02, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); });
      } else {
        let g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#4c1d95');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255, 255, 255, ${rand(0.4, 1)})`; c.fillRect(rand(0, W), rand(0, H * 0.6), rand(1, 3), rand(1, 3)); }
        c.fillStyle = '#fef9c3'; c.beginPath(); c.arc(W * 0.75, H * 0.25, s * 0.11, 0, TAU); c.fill();
        c.fillStyle = '#0f172a'; c.beginPath(); c.arc(W * 0.75 + s * 0.05, H * 0.23, s * 0.1, 0, TAU); c.fill();
        c.fillStyle = '#1e1b4b'; c.beginPath(); c.moveTo(0, H); c.lineTo(W * 0.25, H * 0.5); c.lineTo(W * 0.5, H); c.fill();
        c.fillStyle = '#312e81'; c.beginPath(); c.moveTo(W * 0.3, H); c.lineTo(W * 0.62, H * 0.42); c.lineTo(W, H); c.fill();
        c.fillStyle = '#f8fafc'; c.beginPath(); c.moveTo(W * 0.62, H * 0.42); c.lineTo(W * 0.57, H * 0.51); c.lineTo(W * 0.67, H * 0.51); c.fill();
      }
      if (k === 3) {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#bae6fd'); g.addColorStop(0.55, '#f0f9ff'); g.addColorStop(0.55, '#86efac'); g.addColorStop(1, '#16a34a');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        const fl = ['🌷', '🌼', '🌻', '🌸', '🌹'];
        for (let i = 0; i < 9; i++) emojiOn(c, fl[i % fl.length], W * (0.08 + i * 0.105), H * (0.72 + (i % 2) * 0.12), s * 0.13);
        emojiOn(c, '🦋', W * 0.3, H * 0.3, s * 0.15);
        emojiOn(c, '🐝', W * 0.68, H * 0.4, s * 0.11);
        emojiOn(c, '🌳', W * 0.86, H * 0.42, s * 0.3);
        emojiOn(c, '☀️', W * 0.12, H * 0.16, s * 0.15);
      } else if (k === 4) {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0891b2'); g.addColorStop(1, '#1e3a8a');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = '#fde68a'; c.beginPath(); c.ellipse(W * 0.5, H * 1.02, W * 0.7, H * 0.16, 0, 0, TAU); c.fill();
        emojiOn(c, '🐠', W * 0.25, H * 0.35, s * 0.15);
        emojiOn(c, '🐙', W * 0.7, H * 0.62, s * 0.2);
        emojiOn(c, '🐢', W * 0.45, H * 0.5, s * 0.17);
        emojiOn(c, '🐡', W * 0.8, H * 0.25, s * 0.12);
        emojiOn(c, '🦀', W * 0.18, H * 0.86, s * 0.12);
        emojiOn(c, '🐚', W * 0.58, H * 0.9, s * 0.1);
        emojiOn(c, '🌿', W * 0.92, H * 0.82, s * 0.18);
      }
    }

    function setup() {
      idx = (idx + 1) % SCENES.length;
      art.width = cover.width = Math.max(1, Math.round(w));
      art.height = cover.height = Math.max(1, Math.round(h));
      paintScene(actx, art.width, art.height, idx);
      cctx.globalCompositeOperation = 'source-over';
      const g = cctx.createLinearGradient(0, 0, cover.width, cover.height);
      g.addColorStop(0, '#334155'); g.addColorStop(1, '#1e293b');
      cctx.fillStyle = g;
      cctx.fillRect(0, 0, cover.width, cover.height);
      cctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      cctx.font = `900 ${Math.round(S * 0.22)}px system-ui, sans-serif`;
      cctx.textAlign = 'center';
      cctx.textBaseline = 'middle';
      cctx.fillText('?', cover.width / 2, cover.height / 2);
      cleared.fill(0);
      pct = 0;
    }

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); if (idx < 0) idx = nextOf('reveal', SCENES.length) - 1; else idx--; setup(); },
      update(dt, input) {
        t += dt;
        stepBits(bits, dt, S, 0.3);
        if (party > 0) {
          party -= dt;
          if (party <= 0) setup();
          return;
        }
        cctx.globalCompositeOperation = 'destination-out';
        let wiped = false;
        input.active((x, y, a) => {
          const r = S * [0, 0.07, 0.055, 0.045][L()] * a;
          const g = cctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, 'rgba(0, 0, 0, 1)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          cctx.fillStyle = g;
          cctx.fillRect(x - r, y - r, r * 2, r * 2);
          const cx = Math.floor(x / w * COLS);
          const cy = Math.floor(y / h * ROWS);
          if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && !cleared[cy * COLS + cx]) { cleared[cy * COLS + cx] = 1; wiped = true; }
          if (Math.random() < 0.04) bits.push({ x, y, vx: rand(-1, 1) * S * 0.1, vy: -S * rand(0.05, 0.2), life: 1, c: '#fde68a' });
        });
        if (wiped) {
          let n = 0;
          for (let i = 0; i < cleared.length; i++) n += cleared[i];
          pct = n / cleared.length;
          Sound.soft(Math.floor(pct * 8));
          if (pct >= [0, 0.8, 0.85, 0.9][L()]) {
            party = 3.2;
            cctx.globalCompositeOperation = 'source-over';
            cctx.clearRect(0, 0, cover.width, cover.height);
            Sound.success();
            track('ok');
            for (let i = 0; i < 40; i++) burstInto(bits, rand(0, w), rand(0, h * 0.6), pick(['#facc15', '#f472b6', '#38bdf8', '#a3e635']), S, 1);
          }
        }
      },
      draw(ctx) {
        ctx.save();
        if (overlay) ctx.globalAlpha = 0.85;
        ctx.drawImage(art, 0, 0, w, h);
        ctx.globalAlpha = overlay ? 0.7 : 1;
        ctx.drawImage(cover, 0, 0, w, h);
        ctx.restore();
        drawBits(ctx, bits, S * 0.007);
        if (party > 0) label(ctx, SCENES[idx], w / 2, h * 0.12, S * 0.09, '#fff', Math.min(1, party));
      },
      hud: () => `Açılıb: ${Math.round(pct * 100)}%`,
    };
  }

  function football() {
    let w = 1, h = 1, S = 1, t = 0, score = 0, party = 0, kickCool = 0;
    const ball = { x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
    const bits = [];

    function reset() {
      ball.x = w / 2;
      ball.y = h / 2;
      ball.vx = 0;
      ball.vy = 0;
    }
    // On a portrait phone the pitch turns: goals go to the top and bottom.
    const vert = () => h > w;
    const goalH = () => (vert() ? w : h) * (L() === 3 ? 0.3 : 0.36);
    // Goalkeepers slide along both goal mouths from level 2; faster at level 3.
    const keepers = () => {
      if (L() < 2) return [];
      const top = ((vert() ? w : h) - goalH()) / 2;
      const len = goalH() * 0.42;
      const sp = L() === 3 ? 1.5 : 0.9;
      const span = vert() ? h : w;
      return [0, 1].map(side => ({
        along: top + goalH() * (0.5 + 0.34 * Math.sin(t * sp + side * 2.1)),
        across: side ? span - goalD() * 1.9 : goalD() * 1.9,
        len, side,
      }));
    };
    const goalD = () => S * 0.06;

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); reset(); },
      update(dt, input) {
        t += dt;
        stepBits(bits, dt, S);
        if (party > 0) {
          party -= dt;
          if (party <= 0) reset();
          return;
        }
        const R = S * 0.055;
        kickCool = Math.max(0, kickCool - dt);
        const p = input.hit(ball.x, ball.y, R * 2.3);
        if (p.level > 0.45 && kickCool <= 0) {
          let dx = ball.x - p.x;
          let dy = ball.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < R * 0.2) { const a = rand(0, TAU); dx = Math.cos(a); dy = Math.sin(a); } else { dx /= d; dy /= d; }
          const sp = S * 1.4;
          ball.vx = dx * sp;
          ball.vy = dy * sp;
          kickCool = 0.3;
          Sound.pop();
        }
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        for (const k of keepers()) {
          const bAlong = vert() ? ball.x : ball.y;
          const bAcross = vert() ? ball.y : ball.x;
          const thick = goalD() * 0.7;
          if (Math.abs(bAlong - k.along) < k.len / 2 + R * 0.6 && Math.abs(bAcross - k.across) < thick + R) {
            const out = k.side ? k.across - thick - R : k.across + thick + R;
            if (vert()) { ball.y = out; ball.vy = (k.side ? -1 : 1) * Math.abs(ball.vy) * 0.7; }
            else { ball.x = out; ball.vx = (k.side ? -1 : 1) * Math.abs(ball.vx) * 0.7; }
            if (kickCool <= 0.15) { Sound.soft(2); kickCool = 0.3; }
          }
        }
        const fr = Math.pow(0.45, dt);
        ball.vx *= fr;
        ball.vy *= fr;
        ball.rot += ((ball.vx + ball.vy) / R) * dt;
        const along = vert() ? ball.x : ball.y;
        const across = vert() ? ball.y : ball.x;
        const span = vert() ? h : w;
        const top = ((vert() ? w : h) - goalH()) / 2;
        const inMouth = along > top && along < top + goalH();
        if (inMouth && (across < goalD() || across > span - goalD())) {
          score++;
          party = 2.2;
          Sound.success();
          track('ok');
          for (let i = 0; i < 4; i++) burstInto(bits, ball.x, ball.y, pick(['#facc15', '#f8fafc', '#22c55e', '#38bdf8']), S, 14);
          return;
        }
        if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx) * 0.8; }
        if (ball.x > w - R) { ball.x = w - R; ball.vx = -Math.abs(ball.vx) * 0.8; }
        if (ball.y < R) { ball.y = R; ball.vy = Math.abs(ball.vy) * 0.8; }
        if (ball.y > h - R) { ball.y = h - R; ball.vy = -Math.abs(ball.vy) * 0.8; }
      },
      draw(ctx) {
        bg(ctx, w, h, '#15803d');
        ctx.save();
        if (overlay) ctx.globalAlpha = 0.5;
        const v = vert();
        const stripe = (v ? h : w) / 10;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        for (let i = 0; i < 10; i += 2) {
          if (v) ctx.fillRect(0, i * stripe, w, stripe); else ctx.fillRect(i * stripe, 0, stripe, h);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = Math.max(2, S * 0.006);
        ctx.strokeRect(S * 0.02, S * 0.02, w - S * 0.04, h - S * 0.04);
        ctx.beginPath();
        if (v) { ctx.moveTo(S * 0.02, h / 2); ctx.lineTo(w - S * 0.02, h / 2); } else { ctx.moveTo(w / 2, S * 0.02); ctx.lineTo(w / 2, h - S * 0.02); }
        ctx.stroke();
        ctx.beginPath(); ctx.arc(w / 2, h / 2, S * 0.14, 0, TAU); ctx.stroke();
        ctx.restore();
        const top = ((v ? w : h) - goalH()) / 2;
        const goals = v
          ? [[top, 0, goalH(), goalD()], [top, h - goalD(), goalH(), goalD()]]
          : [[0, top, goalD(), goalH()], [w - goalD(), top, goalD(), goalH()]];
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        goals.forEach(g => ctx.fillRect(...g));
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(3, S * 0.01);
        goals.forEach(g => ctx.strokeRect(...g));
        for (const k of keepers()) {
          const thick = goalD() * 0.7;
          const kx = v ? k.along : k.across, ky = v ? k.across : k.along;
          const kw = v ? k.len : thick * 2, kh = v ? thick * 2 : k.len;
          rr(ctx, kx - kw / 2, ky - kh / 2, kw, kh, Math.min(kw, kh) / 2, '#f97316', '#fff', Math.max(2, S * 0.005));
          emoji(ctx, '🧤', kx, ky, Math.min(kw, kh) * 1.1);
        }

        const R = S * 0.055;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath(); ctx.ellipse(ball.x + R * 0.2, ball.y + R * 0.3, R, R * 0.7, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(ball.x, ball.y);
        ctx.rotate(ball.rot);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.clip();
        const pent = (cx, cy, r, rot) => {
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const a = rot + (i / 5) * TAU - Math.PI / 2;
            ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
        };
        ctx.fillStyle = '#0f172a';
        pent(0, 0, R * 0.32, 0);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(1, R * 0.05);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * R * 0.32, Math.sin(a) * R * 0.32);
          ctx.lineTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72);
          ctx.stroke();
          pent(Math.cos(a + Math.PI / 5) * R * 1.02, Math.sin(a + Math.PI / 5) * R * 1.02, R * 0.34, a + Math.PI / 5);
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.lineWidth = Math.max(1, S * 0.003);
        ctx.beginPath(); ctx.arc(ball.x, ball.y, R, 0, TAU); ctx.stroke();
        drawBits(ctx, bits, S * 0.008);
        if (party > 0) label(ctx, 'QOL!', w / 2, h * 0.3, S * 0.18, '#fde047', Math.min(1, party));
      },
      hud: () => `Qol: ${score}`,
    };
  }

  // A simple drawn child. Arm/leg angles are measured from straight down,
  // positive values swing the limb outward. Height of the figure is s.
  const POSES = {
    rest: { la: 0.18, ra: 0.18, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
    up: { la: 2.75, ra: 2.75, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
    out: { la: 1.57, ra: 1.57, ll: 0.12, rl: 0.12, dy: 0, crouch: 0 },
    waveA: { la: 0.18, ra: 2.3, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
    waveB: { la: 0.18, ra: 2.9, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
    leftUp: { la: 2.8, ra: 0.18, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
    squat: { la: 1.2, ra: 1.2, ll: 0.5, rl: 0.5, dy: 0.16, crouch: 1 },
    jump: { la: 2.6, ra: 2.6, ll: 0.25, rl: 0.25, dy: -0.14, crouch: 0 },
    hands: { la: 0.9, ra: 0.9, ll: 0.1, rl: 0.1, dy: 0, crouch: 0 },
  };
  function mixPose(a, b, k) {
    const o = {};
    for (const key in a) o[key] = a[key] + (b[key] - a[key]) * k;
    return o;
  }
  function kid(ctx, x, y, s, pose, color, skin = '#f5c9a3') {
    const p = pose || POSES.rest;
    const by = y + p.dy * s;
    const lw = s * 0.075;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const hipY = by - s * 0.32;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = lw * 1.1;
    for (const side of [-1, 1]) {
      const a = side < 0 ? p.ll : p.rl;
      const hx = x + side * s * 0.06;
      const len = s * 0.32;
      ctx.beginPath();
      ctx.moveTo(hx, hipY);
      if (p.crouch > 0) {
        const kx = hx + side * len * 0.55;
        const ky = hipY + len * 0.35;
        ctx.lineTo(kx, ky);
        ctx.lineTo(hx + side * len * 0.2, by);
      } else {
        ctx.lineTo(hx + side * Math.sin(a) * len, hipY + Math.cos(a) * len);
      }
      ctx.stroke();
    }
    const shY = by - s * 0.62;
    ctx.strokeStyle = skin;
    ctx.lineWidth = lw * 0.85;
    for (const side of [-1, 1]) {
      const a = side < 0 ? p.la : p.ra;
      const sx = x + side * s * 0.1;
      const len = s * 0.3;
      ctx.beginPath();
      ctx.moveTo(sx, shY);
      ctx.lineTo(sx + side * Math.sin(a) * len, shY + Math.cos(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - s * 0.13, shY - s * 0.03, s * 0.26, hipY - shY + s * 0.06, s * 0.08);
    ctx.fill();
    const hy = shY - s * 0.17;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, hy, s * 0.13, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3f2a1d';
    ctx.beginPath();
    ctx.arc(x, hy - s * 0.03, s * 0.135, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(x - s * 0.045, hy, s * 0.018, 0, TAU);
    ctx.arc(x + s * 0.045, hy, s * 0.018, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = s * 0.012;
    ctx.beginPath();
    ctx.arc(x, hy + s * 0.03, s * 0.045, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();
  }

  function rr(ctx, x, y, w, h, r, fill, stroke, lw = 2) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function textLine(ctx, text, x, y, size, color, weight = 700, align = 'center') {
    ctx.save();
    fitFont(ctx, text, x, size, weight, align);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  function emoji(ctx, ch, x, y, size) {
    ctx.save();
    ctx.font = `${Math.round(size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, x, y);
    ctx.restore();
  }
  // Holding a hand over a spot for a moment selects it; a single sweep does not.
  function dwell(obj, level, dt, need) {
    if (level > 0.45) obj.hold = Math.min(need, (obj.hold || 0) + dt);
    else obj.hold = Math.max(0, (obj.hold || 0) - dt * 1.5);
    return obj.hold >= need;
  }
  // Several targets on screen: a target fills only while it is the single one being touched.
  // When a body covers two or more targets at once nothing fills, so walking past selects nothing.
  function pickDwell(holds, levels, dt, need) {
    const n = levels.filter(l => l > 0.45).length;
    const best = n === 1 ? levels.findIndex(l => l > 0.45) : -1;
    holds.forEach((o, i) => {
      if (i === best) o.hold = Math.min(need, (o.hold || 0) + dt);
      else o.hold = Math.max(0, (o.hold || 0) - dt * 1.5);
    });
    return best >= 0 && holds[best].hold >= need ? best : -1;
  }
  function ring(ctx, x, y, r, k, color, lw) {
    if (k <= 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, k));
    ctx.stroke();
    ctx.restore();
  }

  // Modeling and video modeling: watch a short clip, then copy the move
  // while the figure keeps demonstrating beside the child.
  function mimic() {
    const MOVES = [
      { say: 'Əllərini yuxarı qaldır', frames: ['rest', 'up'], zones: ['UL', 'UR'] },
      { say: 'Qollarını yana aç', frames: ['rest', 'out'], zones: ['ML', 'MR'] },
      { say: 'Əl yellə', frames: ['waveA', 'waveB'], zones: ['UR'] },
      { say: 'Sol əlini qaldır', frames: ['rest', 'leftUp'], zones: ['UL'] },
      { say: 'Çömbəl və qalx', frames: ['rest', 'squat'], zones: ['C'] },
      { say: 'Yerində tullan', frames: ['rest', 'jump'], zones: ['C', 'UL', 'UR'] },
    ];
    const ZONES = {
      UL: [0.24, 0.08, 0.18, 0.27], UR: [0.58, 0.08, 0.18, 0.27],
      ML: [0.06, 0.3, 0.2, 0.26], MR: [0.74, 0.3, 0.2, 0.26],
      C: [0.36, 0.38, 0.28, 0.34],
    };
    const PRAISE = ['Bəli, elə belə!', 'Eynisini etdin!', 'Gözəl təkrarladın!', 'Lap düz!'];
    const HINT_AFTER = 7;
    let w = 1, h = 1, S = 1, t = 0, phase = 'watch', pt = 0, idx = -1, prog = 0, party = 0, praise = '', hinted = false;
    const seen = {};
    const bits = [];

    function next() {
      // Level 1 uses the three easiest moves; later levels use all and ask to hold longer.
      const pool = L() === 1 ? 3 : MOVES.length;
      let n = Math.floor(rand(0, pool));
      if (n === idx) n = (n + 1) % pool;
      idx = n;
      phase = 'watch';
      pt = 0;
      prog = 0;
      hinted = false;
      for (const k in ZONES) seen[k] = 0;
    }
    function poseAt(move, time) {
      const k = (Math.sin(time * 3.2) + 1) / 2;
      return mixPose(POSES[move.frames[0]], POSES[move.frames[1]], k);
    }
    function zoneRect(k) {
      const z = ZONES[k];
      return [z[0] * w, z[1] * h, z[2] * w, z[3] * h];
    }
    next();

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        pt += dt;
        stepBits(bits, dt, S, 0.3);
        if (party > 0) {
          party -= dt;
          if (party <= 0) next();
          return;
        }
        if (phase === 'watch') {
          if (pt > (L() === 3 ? 2.8 : 3.4)) { phase = 'do'; pt = 0; }
          return;
        }
        const move = MOVES[idx];
        for (const k in seen) seen[k] = Math.max(0, seen[k] - dt);
        input.active((x, y, a) => {
          if (a < 0.4) return;
          for (const k of move.zones) {
            const [zx, zy, zw, zh] = zoneRect(k);
            if (x > zx && x < zx + zw && y > zy && y < zy + zh) seen[k] = 0.6;
          }
        });
        const all = move.zones.every(k => seen[k] > 0);
        prog = all ? prog + dt : Math.max(0, prog - dt * 0.4);
        if (!hinted && pt > HINT_AFTER) { hinted = true; track('hint'); }
        if (prog >= [0, 1.2, 1.8, 2.5][L()]) {
          party = 2.4;
          praise = pick(PRAISE);
          Sound.success();
          track('ok', move.say);
          for (const k of move.zones) {
            const [zx, zy, zw, zh] = zoneRect(k);
            burstInto(bits, zx + zw / 2, zy + zh / 2, pick(['#f9a8d4', '#fde68a', '#a5f3fc']), S, 16);
          }
        }
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#fef3c7');
        g.addColorStop(1, '#fbcfe8');
        bg(ctx, w, h, g);
        const move = MOVES[idx];
        if (phase === 'watch') {
          const pw = Math.min(w * (w > h ? 0.62 : 0.92), h * 0.95);
          const ph = pw * 0.62;
          const px = (w - pw) / 2;
          const py = (h - ph) / 2 + h * 0.03;
          rr(ctx, px, py, pw, ph, S * 0.03, '#0f172a');
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, S * 0.03);
          ctx.clip();
          const sg = ctx.createLinearGradient(0, py, 0, py + ph);
          sg.addColorStop(0, '#bae6fd');
          sg.addColorStop(1, '#e0f2fe');
          ctx.fillStyle = sg;
          ctx.fillRect(px, py, pw, ph);
          ctx.fillStyle = '#86efac';
          ctx.fillRect(px, py + ph * 0.84, pw, ph * 0.16);
          kid(ctx, px + pw / 2, py + ph * 0.88, ph * 0.72, poseAt(move, t), '#f97316');
          ctx.restore();
          const bar = Math.min(1, pt / 3.4);
          rr(ctx, px + pw * 0.05, py + ph - S * 0.03, pw * 0.9, S * 0.008, S * 0.004, 'rgba(255,255,255,0.35)');
          rr(ctx, px + pw * 0.05, py + ph - S * 0.03, pw * 0.9 * bar, S * 0.008, S * 0.004, '#ef4444');
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          const tx = px + S * 0.04;
          const ty = py + S * 0.04;
          ctx.moveTo(tx, ty - S * 0.016);
          ctx.lineTo(tx + S * 0.028, ty);
          ctx.lineTo(tx, ty + S * 0.016);
          ctx.fill();
          textLine(ctx, 'Bax: ' + move.say.toLowerCase(), w / 2, py - S * 0.06, S * 0.05, '#7c2d12', 800);
          return;
        }
        const pulse = pt > HINT_AFTER ? (Math.sin(t * 5) + 1) / 2 : 0;
        for (const k of move.zones) {
          const [zx, zy, zw, zh] = zoneRect(k);
          const on = seen[k] > 0;
          ctx.save();
          ctx.setLineDash([S * 0.02, S * 0.014]);
          rr(ctx, zx, zy, zw, zh, S * 0.03,
            on ? 'rgba(34, 197, 94, 0.28)' : `rgba(249, 115, 22, ${0.1 + pulse * 0.2})`,
            on ? '#16a34a' : '#ea580c', S * (0.006 + pulse * 0.006));
          ctx.restore();
        }
        const mx = w * 0.12;
        const my = h * 0.96;
        rr(ctx, mx - S * 0.1, my - S * 0.31, S * 0.2, S * 0.32, S * 0.03, 'rgba(255,255,255,0.55)');
        kid(ctx, mx, my - S * 0.02, S * 0.26, poseAt(move, t), '#f97316');
        textLine(ctx, 'İndi sən: ' + move.say.toLowerCase(), w / 2, h * 0.05 + S * 0.01, S * 0.05, '#7c2d12', 800);
        rr(ctx, w * 0.3, h * 0.93, w * 0.4, S * 0.022, S * 0.011, 'rgba(124, 45, 18, 0.15)');
        rr(ctx, w * 0.3, h * 0.93, w * 0.4 * Math.min(1, prog / 1.2), S * 0.022, S * 0.011, '#16a34a');
        drawBits(ctx, bits, S * 0.009);
        if (party > 0) label(ctx, praise, w / 2, h * 0.5, S * 0.1, '#fff', Math.min(1, party));
      },
      hud: () => '',
    };
  }

  // Differential reinforcement: moving freely is fine, and holding still
  // when the music stops is what earns the star.
  function statue() {
    let NEED = 2.5;
    let w = 1, h = 1, S = 1, t = 0, phase = 'dance', left = 5, still = 0, moved = false, stars = 0, beat = 0, flash = 0;
    const spots = Array.from({ length: 6 }, (_, i) => ({ ph: i * 1.1, hue: i * 60 }));

    function busy(input) {
      let n = 0;
      input.active((x, y, a) => { if (a > 0.35) n++; });
      return n;
    }
    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        flash = Math.max(0, flash - dt);
        if (phase === 'dance') {
          left -= dt;
          beat -= dt;
          if (beat <= 0) { beat = 0.38; Sound.note(Math.floor(rand(0, 8))); }
          if (left <= 0) { phase = 'stop'; still = 0; moved = false; NEED = [0, 2.5, 4, 5.5][L()]; Sound.splash(); }
          return;
        }
        const n = busy(input);
        if (n <= 1) still += dt;
        else {
          still = Math.max(0, still - dt * 2.5);
          if (n > 3 && !moved) { moved = true; track('miss'); }
        }
        if (still >= NEED) {
          stars++;
          flash = 1.6;
          Sound.success();
          track('ok');
          phase = 'dance';
          left = rand(4, 7);
        }
      },
      draw(ctx) {
        const dancing = phase === 'dance';
        bg(ctx, w, h, dancing ? '#1e1035' : '#0c2340');
        if (dancing) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (const s of spots) {
            const x = w * (0.5 + 0.4 * Math.sin(t * 0.9 + s.ph));
            const y = h * (0.55 + 0.3 * Math.cos(t * 1.3 + s.ph * 1.7));
            const r = S * 0.22;
            const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `hsla(${(s.hue + t * 40) % 360}, 90%, 60%, 0.45)`);
            gr.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
            ctx.fillStyle = gr;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
          }
          ctx.restore();
          textLine(ctx, 'Rəqs et!', w / 2, h * 0.12, S * 0.09, '#f0abfc', 900);
          const k = (Math.sin(t * 8) + 1) / 2;
          kid(ctx, w / 2, h * 0.9, S * 0.5, mixPose(POSES.out, POSES.jump, k), '#a855f7');
        } else {
          textLine(ctx, 'Dur! Heykəl ol', w / 2, h * 0.12, S * 0.08, '#bae6fd', 900);
          ctx.save();
          ctx.globalAlpha = 0.85;
          kid(ctx, w / 2, h * 0.9, S * 0.5, POSES.hands, '#94a3b8', '#cbd5e1');
          ctx.restore();
          ring(ctx, w / 2, h * 0.5, S * 0.3, 1, 'rgba(186, 230, 253, 0.15)', S * 0.03);
          ring(ctx, w / 2, h * 0.5, S * 0.3, still / NEED, '#38bdf8', S * 0.03);
        }
        for (let i = 0; i < Math.min(stars, 12); i++) {
          emoji(ctx, '⭐', w * 0.06 + i * S * 0.07, h * 0.06 + S * 0.15, S * 0.05);
        }
        if (flash > 0) label(ctx, 'Tam hərəkətsiz idin!', w / 2, h * 0.5, S * 0.08, '#fde047', Math.min(1, flash));
      },
      hud: () => `Ulduz: ${stars}`,
    };
  }

  // Social narratives: short picture stories about everyday situations.
  function stories() {
    const STORIES = [
      {
        title: 'Növbəmi gözləyirəm',
        pages: [
          { text: 'Parkda uşaqlar sürüşkəndə oynayır.', scene: 'park' },
          { text: 'İndi Leylanın növbəsidir. Mən gözləyirəm.', scene: 'wait' },
          { text: 'Gözləmək çətindir. Dərindən nəfəs alıram.', scene: 'breathe' },
          { text: 'Sonra mənim növbəm gəlir. Sürüşürəm!', scene: 'slide' },
        ],
      },
      {
        title: 'Səs çox olanda',
        pages: [
          { text: 'Bəzən ətrafda səs çox olur.', scene: 'noise' },
          { text: 'Qulaqlarım narahat olur.', scene: 'ears' },
          { text: 'Böyüyə deyirəm: “Səs çoxdur.”', scene: 'tell' },
          { text: 'Qulaqlıq taxıram və sakitləşirəm.', scene: 'phones' },
        ],
      },
      {
        title: 'Yeni yerə gedirik',
        pages: [
          { text: 'Bu gün anamla yeni yerə gedirik.', scene: 'go' },
          { text: 'Orada tanımadığım adamlar olacaq.', scene: 'people' },
          { text: 'Çətin olsa, anamın əlindən tuturam.', scene: 'hold' },
          { text: 'Sonra evə qayıdırıq.', scene: 'home' },
        ],
      },
      {
        title: 'Həkimə gedirik',
        pages: [
          { text: 'Bu gün həkimə gedirik.', e: ['🏥'] },
          { text: 'Həkim məni yoxlayır. Bir az soyuq ola bilər.', e: ['👩‍⚕️', '🩺'] },
          { text: 'Sakit otururam və nəfəs alıram.', e: ['😌'], pose: 'hands' },
          { text: 'Sonra evə gedirik. Mən bacardım!', e: ['⭐'], pose: 'up' },
        ],
      },
      {
        title: 'Saçımı kəsdirirəm',
        pages: [
          { text: 'Bərbərə gəldik.', e: ['💈'] },
          { text: 'Qayçı səs çıxarır. Bu normaldır.', e: ['✂️'] },
          { text: 'Gözlərimi yumuram və onadək sayıram.', e: ['🔟'], pose: 'hands' },
          { text: 'Saçım qısa və təmiz oldu!', e: ['🪞', '✨'], pose: 'up' },
        ],
      },
      {
        title: 'Yatmaq vaxtı',
        pages: [
          { text: 'Axşam oldu. Oyuncaqları yığıram.', e: ['🧸', '🧺'] },
          { text: 'Dişlərimi fırçalayıram.', e: ['🪥'] },
          { text: 'Yatağıma uzanıram.', e: ['🛏️'], pose: 'hands' },
          { text: 'Gecən xeyrə! Səhər yenə oynayacağam.', e: ['🌙', '⭐'] },
        ],
      },
    ];
    let w = 1, h = 1, S = 1, t = 0, si = nextOf('stories', STORIES.length), pi = 0, cool = 0, done = 0;
    const arrow = { hold: 0 };

    function house(ctx, x, y, s, wall, roof) {
      ctx.fillStyle = wall;
      ctx.fillRect(x - s * 0.5, y - s * 0.6, s, s * 0.6);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.6, y - s * 0.6);
      ctx.lineTo(x, y - s * 1.05);
      ctx.lineTo(x + s * 0.6, y - s * 0.6);
      ctx.fill();
      ctx.fillStyle = '#7c4a1e';
      ctx.fillRect(x - s * 0.1, y - s * 0.3, s * 0.2, s * 0.3);
    }
    function slide(ctx, x, y, s) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.4, y);
      ctx.lineTo(x - s * 0.4, y - s * 0.7);
      ctx.moveTo(x - s * 0.25, y);
      ctx.lineTo(x - s * 0.25, y - s * 0.7);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.3, y - s * 0.7);
      ctx.quadraticCurveTo(x + s * 0.1, y - s * 0.55, x + s * 0.4, y - s * 0.05);
      ctx.stroke();
    }
    function waves(ctx, x, y, s, n) {
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = s * 0.02;
      for (let i = 1; i <= n; i++) {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.08 * i, -0.6, 0.6);
        ctx.stroke();
      }
    }
    function scene(ctx, name, x0, y0, sw, sh, pg) {
      const s = sh;
      const gy = y0 + sh * 0.88;
      ctx.fillStyle = '#bbf7d0';
      ctx.fillRect(x0, gy, sw, sh * 0.12);
      const cx = x0 + sw / 2;
      const bob = Math.sin(t * 2) * s * 0.01;
      if (pg && pg.e) {
        kid(ctx, cx - sw * 0.22, gy, s * 0.55, POSES[pg.pose] || POSES.rest, '#3b82f6');
        pg.e.forEach((ch, i) => emoji(ctx, ch, cx + sw * (0.12 + i * 0.2), gy - s * 0.38 + bob * (i % 2 ? -1 : 1), s * 0.26));
        return;
      }
      switch (name) {
        case 'park':
          slide(ctx, cx, gy, s * 0.9);
          kid(ctx, cx - sw * 0.3, gy, s * 0.5, POSES.out, '#3b82f6');
          kid(ctx, cx + sw * 0.32, gy, s * 0.5, POSES.waveA, '#ec4899');
          break;
        case 'wait':
          slide(ctx, cx + sw * 0.1, gy, s * 0.9);
          kid(ctx, cx + sw * 0.05, gy - s * 0.5, s * 0.4, POSES.up, '#ec4899');
          kid(ctx, cx - sw * 0.3, gy, s * 0.5, POSES.rest, '#3b82f6');
          emoji(ctx, '⏳', cx - sw * 0.3, gy - s * 0.68 + bob, s * 0.13);
          break;
        case 'breathe': {
          const k = (Math.sin(t * 1.4) + 1) / 2;
          ctx.fillStyle = `rgba(56, 189, 248, ${0.15 + k * 0.2})`;
          ctx.beginPath();
          ctx.arc(cx, gy - s * 0.32, s * (0.25 + k * 0.12), 0, TAU);
          ctx.fill();
          kid(ctx, cx, gy, s * 0.55, POSES.hands, '#3b82f6');
          break;
        }
        case 'slide':
          slide(ctx, cx, gy, s * 0.9);
          kid(ctx, cx + s * 0.05, gy - s * 0.38, s * 0.42, POSES.up, '#3b82f6');
          emoji(ctx, '✨', cx + s * 0.35, gy - s * 0.65 + bob, s * 0.1);
          break;
        case 'noise':
          kid(ctx, cx, gy, s * 0.55, POSES.rest, '#3b82f6');
          waves(ctx, cx + s * 0.25, gy - s * 0.45, s, 3);
          ctx.save();
          ctx.translate(cx - s * 0.25, gy - s * 0.45);
          ctx.scale(-1, 1);
          waves(ctx, 0, 0, s, 3);
          ctx.restore();
          emoji(ctx, '📢', cx + sw * 0.35, gy - s * 0.5, s * 0.16);
          break;
        case 'ears':
          kid(ctx, cx, gy, s * 0.55, { ...POSES.up, la: 2.4, ra: 2.4 }, '#3b82f6');
          emoji(ctx, '😣', cx + sw * 0.28, gy - s * 0.55, s * 0.16);
          break;
        case 'tell':
          kid(ctx, cx - sw * 0.18, gy, s * 0.5, POSES.waveA, '#3b82f6');
          kid(ctx, cx + sw * 0.2, gy, s * 0.72, POSES.rest, '#0d9488', '#e8b48f');
          rr(ctx, cx - sw * 0.2, gy - s * 0.86, sw * 0.28, s * 0.13, s * 0.04, '#fff', '#94a3b8', 2);
          textLine(ctx, 'Səs çoxdur', cx - sw * 0.06, gy - s * 0.795, s * 0.055, '#0f172a');
          break;
        case 'phones':
          kid(ctx, cx, gy, s * 0.55, POSES.rest, '#3b82f6');
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = s * 0.025;
          ctx.beginPath();
          ctx.arc(cx, gy - s * 0.44, s * 0.085, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.arc(cx - s * 0.08, gy - s * 0.43, s * 0.03, 0, TAU);
          ctx.arc(cx + s * 0.08, gy - s * 0.43, s * 0.03, 0, TAU);
          ctx.fill();
          emoji(ctx, '😌', cx + sw * 0.3, gy - s * 0.55, s * 0.14);
          break;
        case 'go':
          house(ctx, cx + sw * 0.28, gy, s * 0.45, '#fde68a', '#dc2626');
          kid(ctx, cx - sw * 0.25, gy, s * 0.72, POSES.hands, '#0d9488', '#e8b48f');
          kid(ctx, cx - sw * 0.1, gy, s * 0.48, POSES.hands, '#3b82f6');
          break;
        case 'people':
          kid(ctx, cx - sw * 0.3, gy, s * 0.5, POSES.rest, '#3b82f6');
          kid(ctx, cx + sw * 0.05, gy, s * 0.7, POSES.waveA, '#a16207', '#d6a77a');
          kid(ctx, cx + sw * 0.3, gy, s * 0.66, POSES.rest, '#7c3aed', '#c68b59');
          break;
        case 'hold':
          kid(ctx, cx - sw * 0.08, gy, s * 0.72, { ...POSES.rest, ra: 0.6 }, '#0d9488', '#e8b48f');
          kid(ctx, cx + sw * 0.1, gy, s * 0.48, { ...POSES.rest, la: 0.9 }, '#3b82f6');
          emoji(ctx, '❤️', cx + sw * 0.01, gy - s * 0.62 + bob, s * 0.1);
          break;
        default:
          house(ctx, cx, gy, s * 0.55, '#bfdbfe', '#2563eb');
          kid(ctx, cx - sw * 0.3, gy, s * 0.5, POSES.out, '#3b82f6');
          emoji(ctx, '🌙', cx + sw * 0.35, y0 + sh * 0.18, s * 0.13);
      }
    }
    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        cool = Math.max(0, cool - dt);
        done = Math.max(0, done - dt);
        if (cool > 0) return;
        const ax = w * 0.88;
        const ay = h * 0.8;
        if (dwell(arrow, input.hit(ax, ay, S * 0.09).here, dt, 0.8)) {
          arrow.hold = 0;
          cool = 0.8;
          Sound.chime(pi + 2);
          const st = STORIES[si];
          if (pi < st.pages.length - 1) pi++;
          else {
            track('ok', st.title);
            Sound.success();
            done = 2;
            si = (si + 1) % STORIES.length;
            pi = 0;
          }
        }
      },
      draw(ctx) {
        bg(ctx, w, h, '#fdf6e3');
        const st = STORIES[si];
        const pg = st.pages[pi];
        const wide = w > h;
        const sw = Math.min(w * (wide ? 0.74 : 0.92), h * 1.05);
        const sh = sw * 0.56;
        const shift = wide ? w * 0.04 : 0;
        const x0 = (w - sw) / 2 - shift;
        const y0 = h * 0.17;
        rr(ctx, x0 - S * 0.012, y0 - S * 0.012, sw + S * 0.024, sh + S * 0.024, S * 0.03, '#e7d7b5');
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x0, y0, sw, sh, S * 0.025);
        ctx.clip();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x0, y0, sw, sh);
        scene(ctx, pg.scene, x0, y0, sw, sh, pg);
        ctx.restore();
        textLine(ctx, st.title, w / 2 - shift, h * 0.08, S * 0.045, '#92400e', 800);
        textLine(ctx, pg.text, w / 2 - shift, y0 + sh + S * 0.08, S * 0.05, '#1f2937', 700);
        for (let i = 0; i < st.pages.length; i++) {
          ctx.fillStyle = i === pi ? '#b45309' : '#e7d7b5';
          ctx.beginPath();
          ctx.arc(w / 2 - shift + (i - 1.5) * S * 0.04, y0 + sh + S * 0.15, S * 0.011, 0, TAU);
          ctx.fill();
        }
        const ax = w * 0.88;
        const ay = h * 0.8;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(ax, ay, S * 0.075, 0, TAU);
        ctx.fill();
        ring(ctx, ax, ay, S * 0.095, arrow.hold / 0.8, '#b45309', S * 0.014);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(ax - S * 0.025, ay - S * 0.035);
        ctx.lineTo(ax + S * 0.035, ay);
        ctx.lineTo(ax - S * 0.025, ay + S * 0.035);
        ctx.fill();
        textLine(ctx, 'Əlini saxla', ax, ay + S * 0.13, S * 0.028, '#92400e', 600);
        if (done > 0) label(ctx, 'Hekayə bitdi', w / 2, h * 0.5, S * 0.09, '#fbbf24', Math.min(1, done));
      },
      hud: () => '',
    };
  }

  // Task analysis: a daily routine split into steps laid out as stones.
  function steps() {
    const TASKS = [
      { title: 'Əl yuma', steps: [['🚰', 'Suyu aç'], ['💧', 'Əllərini islat'], ['🧼', 'Sabun götür'], ['👐', 'Əllərini ovuşdur'], ['🚿', 'Sabunu yu'], ['🧻', 'Əllərini qurula']] },
      { title: 'Diş fırçalama', steps: [['🪥', 'Fırçanı götür'], ['🧴', 'Pasta sıx'], ['😁', 'Dişlərini fırçala'], ['🥛', 'Ağzını çalxala'], ['🚰', 'Fırçanı yu'], ['✅', 'Yerinə qoy']] },
      { title: 'Geyinmə', steps: [['👕', 'Köynəyi geyin'], ['👖', 'Şalvarı geyin'], ['🧦', 'Corabı geyin'], ['👟', 'Ayaqqabını geyin'], ['🧥', 'Gödəkçəni geyin'], ['🎒', 'Çantanı götür']] },
      { title: 'Yemək vaxtı', steps: [['🧼', 'Əllərini yu'], ['🪑', 'Stula otur'], ['🍽️', 'Boşqabı götür'], ['🥄', 'Qaşığı götür'], ['😋', 'Yeməyini ye'], ['🧻', 'Ağzını sil']] },
      { title: 'Oyuncaqları yığ', steps: [['🧸', 'Ayıcığı götür'], ['🚗', 'Maşını götür'], ['🧩', 'Pazlı yığ'], ['📚', 'Kitabı rəfə qoy'], ['🧺', 'Səbətə qoy'], ['✅', 'Hamısı yerində']] },
    ];
    // Prompt fading: the hint waits longer as the level rises.
    const hintAfter = () => 6 * [1, 1, 1.6, 2.2][L()];
    let w = 1, h = 1, S = 1, t = 0, ti = nextOf('steps', TASKS.length), cur = 0, idle = 0, hinted = false, party = 0;
    let stones = [];
    const bits = [];

    function layout() {
      const n = TASKS[ti].steps.length;
      stones = [];
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        stones.push({ x: w * (0.1 + 0.8 * k), y: h * (0.6 + 0.16 * Math.sin(k * Math.PI * 1.6)) });
      }
    }
    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); layout(); },
      update(dt, input) {
        t += dt;
        stepBits(bits, dt, S);
        if (party > 0) {
          party -= dt;
          if (party <= 0) { ti = (ti + 1) % TASKS.length; cur = 0; idle = 0; hinted = false; layout(); }
          return;
        }
        idle += dt;
        if (idle > hintAfter() && !hinted) { hinted = true; track('hint'); }
        const s = stones[cur];
        if (input.hit(s.x, s.y, S * 0.07).level > 0.45) {
          track('ok', TASKS[ti].steps[cur][1]);
          burstInto(bits, s.x, s.y, '#5eead4', S, 12);
          Sound.chime(cur);
          cur++;
          idle = 0;
          hinted = false;
          if (cur === stones.length) { party = 3; Sound.success(); track('ok', TASKS[ti].title + ' tamamlandı'); }
        }
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#ecfeff');
        g.addColorStop(1, '#cffafe');
        bg(ctx, w, h, g);
        const task = TASKS[ti];
        textLine(ctx, task.title, w / 2, h * 0.08, S * 0.06, '#155e75', 900);
        const st = task.steps[Math.min(cur, task.steps.length - 1)];
        if (party <= 0) {
          emoji(ctx, st[0], w / 2 - S * 0.22, h * 0.24, S * 0.12);
          textLine(ctx, `${cur + 1}. ${st[1]}`, w / 2 - S * 0.13, h * 0.24, S * 0.065, '#0f172a', 800, 'left');
        }
        ctx.strokeStyle = 'rgba(14, 116, 144, 0.25)';
        ctx.lineWidth = S * 0.012;
        ctx.setLineDash([S * 0.015, S * 0.02]);
        ctx.beginPath();
        stones.forEach((s, i) => (i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        const r = S * 0.065;
        stones.forEach((s, i) => {
          const isCur = i === cur && party <= 0;
          const doneStep = i < cur;
          const pulse = isCur ? (Math.sin(t * (idle > hintAfter() ? 7 : 3)) + 1) / 2 : 0;
          ctx.fillStyle = doneStep ? '#14b8a6' : isCur ? '#fef08a' : '#e2e8f0';
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, r * (1 + pulse * 0.12), r * 0.8 * (1 + pulse * 0.12), 0, 0, TAU);
          ctx.fill();
          if (isCur && idle > hintAfter()) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = S * 0.008;
            ctx.beginPath();
            ctx.ellipse(s.x, s.y, r * 1.45, r * 1.15, 0, 0, TAU);
            ctx.stroke();
          }
          if (doneStep || isCur) emoji(ctx, task.steps[i][0], s.x, s.y, r * 0.9);
          else textLine(ctx, String(i + 1), s.x, s.y, r * 0.7, '#94a3b8', 800);
        });
        drawBits(ctx, bits, S * 0.008);
        if (party > 0) label(ctx, `${task.title} hazırdır!`, w / 2, h * 0.3, S * 0.08, '#0d9488', Math.min(1, party));
      },
      hud: () => '',
    };
  }

  // Two children share the floor: they take turns filling a basket, and
  // now and then both have to hold the middle together.
  function turns() {
    const FRUITS = ['🍎', '🍐', '🍊', '🍋', '🍑', '🍇'];
    let w = 1, h = 1, S = 1, t = 0, side = 0, fruit = null, basket = 0, phase = 'turn', waitWarn = 0, warned = false, together = 0, party = 0;
    const pads = [{ hold: 0 }, { hold: 0 }];
    let flying = [];
    let flowers = 0;

    function place() {
      const x = side === 0 ? rand(0.08, 0.38) : rand(0.62, 0.92);
      fruit = { x: x * w, y: rand(0.25, 0.7) * h, ch: pick(FRUITS) };
      warned = false;
    }
    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); place(); },
      update(dt, input) {
        t += dt;
        waitWarn = Math.max(0, waitWarn - dt);
        for (const f of flying) f.p = Math.min(1, f.p + dt * 1.8);
        flying = flying.filter(f => f.p < 1);
        if (party > 0) {
          party -= dt;
          if (party <= 0) { basket = 0; flowers = 0; place(); }
          return;
        }
        if (phase === 'together') {
          const a = input.hit(w * 0.38, h * 0.55, S * 0.08).level > 0.4;
          const b = input.hit(w * 0.62, h * 0.55, S * 0.08).level > 0.4;
          pads[0].hold = a ? 0.5 : Math.max(0, pads[0].hold - dt);
          pads[1].hold = b ? 0.5 : Math.max(0, pads[1].hold - dt);
          together = pads[0].hold > 0 && pads[1].hold > 0 ? together + dt : Math.max(0, together - dt * 0.5);
          if (together >= 1.5) {
            flowers++;
            track('ok', 'birlikdə');
            Sound.success();
            phase = 'turn';
            together = 0;
            if (flowers >= 2) party = 3;
            else place();
          }
          return;
        }
        if (input.hit(fruit.x, fruit.y, S * 0.075).level > 0.45) {
          flying.push({ sx: fruit.x, sy: fruit.y, p: 0, ch: fruit.ch });
          basket++;
          track('ok', side === 0 ? 'sol' : 'sağ');
          Sound.chime(basket);
          side = 1 - side;
          if (basket % 4 === 0) { phase = 'together'; together = 0; }
          else place();
          return;
        }
        let other = 0;
        input.active((x, y, a) => {
          if (a < 0.4) return;
          if (side === 0 ? x > w * 0.55 : x < w * 0.45) other++;
        });
        if (other > 2) {
          waitWarn = 1;
          if (!warned) { warned = true; track('miss', 'növbəni gözləmədi'); }
        }
      },
      draw(ctx) {
        const L = '#fed7aa';
        const R = '#a7f3d0';
        bg(ctx, w / 2, h, L);
        ctx.save();
        ctx.translate(w / 2, 0);
        bg(ctx, w / 2, h, R);
        ctx.restore();
        const bx = w / 2;
        const by = h * 0.86;
        if (phase === 'turn' && party <= 0) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
          if (side === 0) ctx.fillRect(w / 2, 0, w / 2, h);
          else ctx.fillRect(0, 0, w / 2, h);
          const wx = side === 0 ? w * 0.75 : w * 0.25;
          emoji(ctx, '⏳', wx, h * 0.45, S * 0.12);
          textLine(ctx, 'Gözlə', wx, h * 0.56, S * 0.05, waitWarn > 0 ? '#fde047' : '#fff', 800);
          const ax = side === 0 ? w * 0.25 : w * 0.75;
          textLine(ctx, 'Sənin növbən', ax, h * 0.1, S * 0.055, '#0f172a', 900);
          const bob = Math.sin(t * 3) * S * 0.01;
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath();
          ctx.arc(fruit.x, fruit.y + bob, S * 0.075, 0, TAU);
          ctx.fill();
          emoji(ctx, fruit.ch, fruit.x, fruit.y + bob, S * 0.1);
        }
        if (phase === 'together') {
          textLine(ctx, 'İndi ikiniz birlikdə!', w / 2, h * 0.12, S * 0.06, '#0f172a', 900);
          const k = Math.min(1, together / 1.5);
          [[w * 0.38, pads[0]], [w * 0.62, pads[1]]].forEach(([x, p]) => {
            ctx.fillStyle = p.hold > 0 ? '#fde047' : 'rgba(255,255,255,0.8)';
            ctx.beginPath();
            ctx.arc(x, h * 0.55, S * 0.08, 0, TAU);
            ctx.fill();
            emoji(ctx, '✋', x, h * 0.55, S * 0.08);
          });
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(w / 2 - S * 0.006, h * 0.5 - S * 0.25 * k, S * 0.012, S * 0.25 * k);
          if (k > 0.2) emoji(ctx, k >= 0.95 ? '🌻' : '🌱', w / 2, h * 0.48 - S * 0.25 * k, S * (0.06 + k * 0.08));
        }
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.roundRect(bx - S * 0.14, by - S * 0.05, S * 0.28, S * 0.11, S * 0.03);
        ctx.fill();
        textLine(ctx, String(basket), bx, by + S * 0.005, S * 0.055, '#fff', 900);
        for (let i = 0; i < flowers; i++) emoji(ctx, '🌻', bx - S * 0.2 - i * S * 0.07, by, S * 0.07);
        for (const f of flying) {
          const e = 1 - Math.pow(1 - f.p, 3);
          emoji(ctx, f.ch, f.sx + (bx - f.sx) * e, f.sy + (by - f.sy) * e - Math.sin(f.p * Math.PI) * S * 0.15, S * 0.08);
        }
        if (party > 0) label(ctx, 'Səbət doldu, birlikdə bacardınız!', w / 2, h * 0.4, S * 0.06, '#fff', Math.min(1, party));
      },
      hud: () => '',
    };
  }

  // Picture cards for asking: holding a hand on a card speaks the word.
  function cards() {
    const CARDS = [
      { ch: '💧', word: 'Su', c: '#bae6fd' }, { ch: '🍎', word: 'Yemək', c: '#fecaca' },
      { ch: '🧸', word: 'Oyun', c: '#fde68a' }, { ch: '🛋️', word: 'Fasilə', c: '#ddd6fe' },
      { ch: '🚽', word: 'Tualet', c: '#bbf7d0' }, { ch: '🙋', word: 'Kömək', c: '#fbcfe8' },
    ];
    const NEED = 1.2;
    let w = 1, h = 1, S = 1, t = 0, shown = null, showT = 0, armed = true;
    const holds = CARDS.map(() => ({ hold: 0 }));

    function cell(i) {
      const cols = w > h ? 3 : 2;
      const rows = Math.ceil(CARDS.length / cols);
      const gw = w * 0.9;
      const gh = h * 0.78;
      const cw = gw / cols;
      const ch = gh / rows;
      const c = i % cols;
      const r = Math.floor(i / cols);
      return { x: w * 0.05 + c * cw + cw / 2, y: h * 0.17 + r * ch + ch / 2, cw: cw * 0.86, ch: ch * 0.84 };
    }
    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        if (showT > 0) { showT -= dt; return; }
        const levels = CARDS.map((_, i) => { const c = cell(i); return input.hit(c.x, c.y, Math.min(c.cw, c.ch) * 0.3).here; });
        // After a choice the hand has to leave the cards before the next one can start filling.
        if (!armed) { if (levels.every(l => l < 0.45)) armed = true; else return; }
        const i = pickDwell(holds, levels, dt, NEED);
        if (i < 0) return;
        const card = CARDS[i];
        holds.forEach(o => { o.hold = 0; });
        shown = card;
        showT = 2.4;
        armed = false;
        Sound.chime(i);
        Sound.say(card.word);
        track('ok', card.word);
      },
      draw(ctx) {
        bg(ctx, w, h, '#f8fafc');
        textLine(ctx, 'Nə istəyirsən?', w / 2, h * 0.08, S * 0.06, '#334155', 900);
        CARDS.forEach((card, i) => {
          const c = cell(i);
          const k = holds[i].hold / NEED;
          const sc = 1 + k * 0.05;
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.scale(sc, sc);
          ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
          ctx.shadowBlur = S * 0.02;
          rr(ctx, -c.cw / 2, -c.ch / 2, c.cw, c.ch, S * 0.03, card.c);
          ctx.restore();
          emoji(ctx, card.ch, c.x, c.y - c.ch * 0.1, Math.min(c.cw, c.ch) * 0.45);
          textLine(ctx, card.word, c.x, c.y + c.ch * 0.32, Math.min(c.cw, c.ch) * 0.15, '#0f172a', 800);
          ring(ctx, c.x, c.y - c.ch * 0.1, Math.min(c.cw, c.ch) * 0.36, k, '#0ea5e9', S * 0.01);
        });
        if (showT > 0 && shown) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
          ctx.fillRect(0, 0, w, h);
          const s = S * (0.62 + Math.min(0.06, (2.4 - showT) * 0.2));
          rr(ctx, w / 2 - s / 2, h / 2 - s / 2, s, s, S * 0.05, shown.c);
          emoji(ctx, shown.ch, w / 2, h / 2 - s * 0.08, s * 0.5);
          textLine(ctx, shown.word, w / 2, h / 2 + s * 0.33, s * 0.14, '#0f172a', 900);
        }
      },
      hud: () => '',
    };
  }

  // Cognitive-behavioral strategy: the child rates the feeling, breathes along
  // with the circle, then rates it again so the change is visible.
  function breathe() {
    const LEVELS = [
      { n: 1, ch: '😌', word: 'Çox sakit', c: '#22c55e' },
      { n: 2, ch: '🙂', word: 'Sakit', c: '#84cc16' },
      { n: 3, ch: '😐', word: 'Belə-belə', c: '#eab308' },
      { n: 4, ch: '😟', word: 'Narahat', c: '#f97316' },
      { n: 5, ch: '😣', word: 'Çox əsəbi', c: '#ef4444' },
    ];
    const PHASES = [{ text: 'Nəfəs al', len: 4 }, { text: 'Saxla', len: 1.5 }, { text: 'Burax', len: 5 }];
    const CYCLES = 5;
    let w = 1, h = 1, S = 1, t = 0;
    let stage = 'before', ph = 0, phT = 0, cycle = 0, before = 0, after = 0, endT = 0;
    const holds = LEVELS.map(() => ({ hold: 0 }));

    function slot(i) {
      if (w >= h) return { x: w * (0.14 + i * 0.18), y: h * 0.56, r: Math.min(w * 0.075, h * 0.15) };
      return { x: w / 2, y: h * (0.24 + i * 0.15), r: Math.min(w * 0.2, h * 0.06) };
    }
    function radius() {
      const lo = S * 0.16;
      const hi = S * 0.3;
      const k = phT / PHASES[ph].len;
      const ease = 0.5 - Math.cos(Math.PI * k) / 2;
      if (ph === 0) return lo + (hi - lo) * ease;
      if (ph === 1) return hi;
      return hi - (hi - lo) * ease;
    }
    function choose(dt, input) {
      const levels = LEVELS.map((_, i) => { const s = slot(i); return input.hit(s.x, s.y, s.r).here; });
      const i = pickDwell(holds, levels, dt, 1);
      if (i < 0) return 0;
      holds.forEach(o => { o.hold = 0; });
      Sound.chime(i);
      return LEVELS[i].n;
    }

    return {
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); },
      update(dt, input) {
        t += dt;
        if (stage === 'before') {
          const n = choose(dt, input);
          if (n) { before = n; track('note', `hiss əvvəl: ${n}`); stage = 'breath'; ph = 0; phT = 0; cycle = 0; Sound.soft(0); }
        } else if (stage === 'breath') {
          phT += dt;
          if (phT >= PHASES[ph].len) {
            phT = 0;
            ph = (ph + 1) % PHASES.length;
            if (ph === 0) {
              cycle++;
              track('ok');
              if (cycle >= CYCLES) { stage = 'after'; return; }
            }
            Sound.soft(ph);
          }
        } else if (stage === 'after') {
          const n = choose(dt, input);
          if (n) { after = n; track('note', `hiss sonra: ${n}`); stage = 'end'; endT = 6; Sound.success(); }
        } else {
          endT -= dt;
          if (endT <= 0) { stage = 'before'; before = 0; after = 0; }
        }
      },
      draw(ctx) {
        const g = ctx.createRadialGradient(w / 2, h / 2, S * 0.05, w / 2, h / 2, Math.max(w, h) * 0.7);
        g.addColorStop(0, '#115e59');
        g.addColorStop(1, '#042f2e');
        bg(ctx, w, h, g);
        if (stage === 'before' || stage === 'after') {
          textLine(ctx, stage === 'before' ? 'İndi necəsən?' : 'Bəs indi?', w / 2, h * (w >= h ? 0.2 : 0.1), S * 0.075, '#ecfeff', 900);
          LEVELS.forEach((lv, i) => {
            const s = slot(i);
            const k = holds[i].hold;
            ctx.save();
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = lv.c;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r * (1 + k * 0.08), 0, TAU);
            ctx.fill();
            ctx.restore();
            emoji(ctx, lv.ch, s.x, s.y - s.r * 0.08, s.r * 1.05);
            if (w >= h) textLine(ctx, lv.word, s.x, s.y + s.r * 1.4, s.r * 0.32, '#ccfbf1', 700);
            else textLine(ctx, lv.word, s.x + s.r * 1.3, s.y, s.r * 0.42, '#ccfbf1', 700, 'left');
            ring(ctx, s.x, s.y, s.r * 1.18, k, '#ecfeff', S * 0.008);
          });
          return;
        }
        if (stage === 'breath') {
          const r = radius();
          for (let i = 3; i >= 1; i--) {
            ctx.fillStyle = `rgba(94, 234, 212, ${0.05 * i})`;
            ctx.beginPath();
            ctx.arc(w / 2, h / 2, r * (1 + i * 0.14), 0, TAU);
            ctx.fill();
          }
          const cg = ctx.createRadialGradient(w / 2, h / 2 - r * 0.3, r * 0.1, w / 2, h / 2, r);
          cg.addColorStop(0, '#99f6e4');
          cg.addColorStop(1, '#14b8a6');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, r, 0, TAU);
          ctx.fill();
          textLine(ctx, PHASES[ph].text, w / 2, h / 2, S * 0.07, '#042f2e', 900);
          for (let i = 0; i < CYCLES; i++) {
            ctx.fillStyle = i < cycle ? '#5eead4' : 'rgba(204, 251, 241, 0.25)';
            ctx.beginPath();
            ctx.arc(w / 2 + (i - (CYCLES - 1) / 2) * S * 0.06, h - S * 0.08, S * 0.018, 0, TAU);
            ctx.fill();
          }
          return;
        }
        const a = LEVELS[before - 1];
        const b = LEVELS[after - 1];
        textLine(ctx, after < before ? 'Bədənin sakitləşdi' : 'Yaxşı nəfəs aldın', w / 2, h * 0.24, S * 0.075, '#ecfeff', 900);
        emoji(ctx, a.ch, w / 2 - S * 0.2, h * 0.55, S * 0.18);
        textLine(ctx, '→', w / 2, h * 0.55, S * 0.09, '#5eead4', 900);
        emoji(ctx, b.ch, w / 2 + S * 0.2, h * 0.55, S * 0.18);
        textLine(ctx, `${a.word} → ${b.word}`, w / 2, h * 0.78, S * 0.045, '#ccfbf1', 700);
      },
      hud: () => (stage === 'breath' ? `Nəfəs: ${cycle}/${CYCLES}` : ''),
    };
  }

  // Direct instruction: a fixed script for every item — the app shows it,
  // the child touches it with help, then finds it alone. A wrong answer
  // sends the same item back to the start of the script.
  const LESSON_SETS = {
    color: {
      title: 'Rənglər',
      items: [
        { id: 'red', c: '#ef4444', is: 'Bu qırmızıdır', with: 'Birlikdə: qırmızı', ask: 'Qırmızını göstər', word: 'Qırmızı' },
        { id: 'yellow', c: '#facc15', is: 'Bu sarıdır', with: 'Birlikdə: sarı', ask: 'Sarını göstər', word: 'Sarı' },
        { id: 'green', c: '#22c55e', is: 'Bu yaşıldır', with: 'Birlikdə: yaşıl', ask: 'Yaşılı göstər', word: 'Yaşıl' },
        { id: 'blue', c: '#3b82f6', is: 'Bu mavidir', with: 'Birlikdə: mavi', ask: 'Mavini göstər', word: 'Mavi' },
      ],
    },
    shape: {
      title: 'Fiqurlar',
      items: [
        { id: 'circle', c: '#f472b6', is: 'Bu dairədir', with: 'Birlikdə: dairə', ask: 'Dairəni göstər', word: 'Dairə' },
        { id: 'square', c: '#38bdf8', is: 'Bu kvadratdır', with: 'Birlikdə: kvadrat', ask: 'Kvadratı göstər', word: 'Kvadrat' },
        { id: 'triangle', c: '#fbbf24', is: 'Bu üçbucaqdır', with: 'Birlikdə: üçbucaq', ask: 'Üçbucağı göstər', word: 'Üçbucaq' },
        { id: 'star', c: '#a78bfa', is: 'Bu ulduzdur', with: 'Birlikdə: ulduz', ask: 'Ulduzu göstər', word: 'Ulduz' },
      ],
    },
    animal: {
      title: 'Heyvanlar',
      items: [
        { id: 'cat', e: '🐱', c: '#fde68a', is: 'Bu pişikdir', with: 'Birlikdə: pişik', ask: 'Pişiyi göstər', word: 'Pişik' },
        { id: 'dog', e: '🐶', c: '#fed7aa', is: 'Bu itdir', with: 'Birlikdə: it', ask: 'İti göstər', word: 'İt' },
        { id: 'fish', e: '🐟', c: '#bae6fd', is: 'Bu balıqdır', with: 'Birlikdə: balıq', ask: 'Balığı göstər', word: 'Balıq' },
        { id: 'bird', e: '🐦', c: '#bbf7d0', is: 'Bu quşdur', with: 'Birlikdə: quş', ask: 'Quşu göstər', word: 'Quş' },
      ],
    },
    feel: {
      title: 'Hisslər',
      items: [
        { id: 'happy', e: '😊', c: '#fef08a', is: 'Bu sevincdir', with: 'Birlikdə: sevinc', ask: 'Sevinci göstər', word: 'Sevinc' },
        { id: 'sad', e: '😢', c: '#bfdbfe', is: 'Bu kədərdir', with: 'Birlikdə: kədər', ask: 'Kədəri göstər', word: 'Kədər' },
        { id: 'angry', e: '😠', c: '#fecaca', is: 'Bu hirsdir', with: 'Birlikdə: hirs', ask: 'Hirsi göstər', word: 'Hirs' },
        { id: 'scared', e: '😨', c: '#ddd6fe', is: 'Bu qorxudur', with: 'Birlikdə: qorxu', ask: 'Qorxunu göstər', word: 'Qorxu' },
      ],
    },
  };

  function lesson(setId, trials, delay = 0) {
    const set = LESSON_SETS[setId] || LESSON_SETS.color;
    // TD: in the "Özün" phase the correct answer is hinted only after `delay` seconds without a response.
    const ANSWER_WAIT = delay ? delay + 5 : 7;
    let w = 1, h = 1, S = 1, t = 0;
    let step = 0, phase = 'model', phT = 0, fb = '', fbT = 0, right = 0, helped = 0;
    function drawItem(ctx, it, x, y, r) {
      if (it.e) {
        ctx.fillStyle = it.c;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        emoji(ctx, it.e, x, y + r * 0.05, r * 1.25);
        return;
      }
      ctx.fillStyle = it.c;
      shape(ctx, setId === 'shape' ? it.id : 'circle', x, y, r);
      ctx.fill();
    }
    let order = [];
    let row = [];
    let item = null;

    function nextItem() {
      if (!order.length) order = set.items.slice().sort(() => Math.random() - 0.5);
      item = order.pop();
    }
    function layout() {
      const others = set.items.filter(i => i !== item).sort(() => Math.random() - 0.5).slice(0, 2);
      row = [item, ...others].sort(() => Math.random() - 0.5).map(it => ({ it, hold: 0 }));
    }
    function pos(i) {
      if (w >= h * 0.9) return { x: w * (0.22 + i * 0.28), y: h * 0.6 };
      return { x: w / 2, y: h * (0.34 + i * 0.22) };
    }
    function begin(p) {
      phase = p;
      phT = 0;
      row.forEach(o => { o.hold = 0; });
      if (p === 'model') Sound.say(item.is);
      else if (p === 'lead') { layout(); Sound.say(item.with); }
      else if (p === 'test') { layout(); Sound.say(item.ask); }
    }
    function picked(dt, input) {
      const r = S * 0.09;
      const levels = row.map((_, i) => { const p = pos(i); return input.hit(p.x, p.y, r).here; });
      const i = pickDwell(row, levels, dt, 0.6);
      return i >= 0 ? row[i].it : null;
    }

    return {
      resize(nw, nh) {
        w = nw; h = nh; S = Math.min(w, h);
        if (!item) { nextItem(); begin('model'); }
      },
      update(dt, input) {
        t += dt;
        if (phase === 'end') return;
        if (fbT > 0) { fbT -= dt; return; }
        phT += dt;
        if (phase === 'model') {
          if (phT > 2.8) begin('lead');
        } else if (phase === 'lead') {
          if (picked(dt, input) === item) { Sound.chime(1); begin('test'); }
        } else if (phase === 'test') {
          const got = picked(dt, input);
          if (got === item) {
            const prompted = delay > 0 && phT > delay;
            if (prompted) helped++; else right++;
            step++;
            track('ok', prompted ? `${item.word} ✓ ipucu ilə` : `${item.word} ✓`);
            Sound.chime(3);
            fb = `Düzdür, ${item.word.toLowerCase()}!`;
            fbT = 1.4;
            if (step >= trials) { phase = 'end'; Sound.success(); return; }
            nextItem();
            begin('model');
          } else if (got || phT > ANSWER_WAIT) {
            step++;
            track('miss', `${item.word} ✗`);
            fb = '';
            if (step >= trials) { phase = 'end'; return; }
            begin('model');
          }
        }
      },
      draw(ctx) {
        bg(ctx, w, h, '#fef3c7');
        if (phase === 'end') {
          textLine(ctx, 'Dərs bitdi', w / 2, h * 0.36, S * 0.1, '#78350f', 900);
          textLine(ctx, `${trials} addımdan ${right} düz cavab`, w / 2, h * 0.54, S * 0.055, '#92400e', 700);
          if (delay) textLine(ctx, `İpucu ilə: ${helped}`, w / 2, h * 0.64, S * 0.045, '#b45309', 700);
          return;
        }
        const r = S * 0.09;
        const title = phase === 'model' ? item.is : phase === 'lead' ? item.with : item.ask;
        textLine(ctx, `${Math.min(step + 1, trials)} / ${trials}`, w / 2, h - S * 0.06, S * 0.035, '#b45309', 800);
        textLine(ctx, title, w / 2, h * 0.14, S * 0.07, '#78350f', 900);
        const tabs = [['model', 'Göstər'], ['lead', 'Birlikdə'], ['test', 'Özün']];
        tabs.forEach(([id, txt], i) => {
          const x = w / 2 + (i - 1) * S * 0.24;
          const on = id === phase;
          rr(ctx, x - S * 0.1, h * 0.24, S * 0.2, S * 0.06, S * 0.03, on ? '#d97706' : 'rgba(146, 64, 14, 0.12)');
          textLine(ctx, txt, x, h * 0.24 + S * 0.03, S * 0.03, on ? '#fff' : '#92400e', 800);
        });
        if (phase === 'model') {
          const k = Math.min(1, phT / 0.4);
          drawItem(ctx, item, w / 2, h * 0.6, r * 1.6 * k);
          ring(ctx, w / 2, h * 0.6, r * 2.1, 1, '#f59e0b', S * 0.01);
        } else {
          row.forEach((o, i) => {
            const p = pos(i);
            ctx.save();
            ctx.shadowColor = 'rgba(120, 53, 15, 0.25)';
            ctx.shadowBlur = S * 0.02;
            drawItem(ctx, o.it, p.x, p.y, r);
            ctx.restore();
            const hinted = phase === 'lead' || (phase === 'test' && delay > 0 && phT > delay);
            if (hinted && o.it === item) {
              const pulse = (Math.sin(t * 5) + 1) / 2;
              ctx.save();
              ctx.globalAlpha = 0.5 + pulse * 0.5;
              ring(ctx, p.x, p.y, r * (1.35 + pulse * 0.15), 1, '#d97706', S * 0.012);
              ctx.restore();
            }
            ring(ctx, p.x, p.y, r * 1.2, o.hold / 0.6, '#78350f', S * 0.008);
          });
        }
        if (fbT > 0 && fb) {
          rr(ctx, w / 2 - S * 0.4, h / 2 - S * 0.1, S * 0.8, S * 0.2, S * 0.05, 'rgba(255, 251, 235, 0.96)', '#f59e0b', S * 0.006);
          textLine(ctx, fb, w / 2, h / 2, S * 0.07, '#b45309', 900);
        }
      },
      hud: () => '',
    };
  }

  const list = [
    {
      id: 'pond', title: 'Balıq gölü', create: pond,
      desc: 'Uşaq yaxınlaşanda balıqlar qaçır, suda dalğalar yaranır. Sakit, sensor oyun.',
      goal: 'Səbəb–nəticə, sakitləşmə',
      method: 'Sensor inteqrasiya',
    },
    {
      id: 'balloons', levels: 12, title: 'Rəngli şarlar', create: balloons,
      desc: 'Şarlar yuxarı qalxır. Toxunanda partlayır və rəngin adı ekranda görünür.',
      goal: 'Rənglər, göz–əl koordinasiyası',
      method: 'Hərəkət və məşq',
    },
    {
      id: 'stars', levels: 10, title: 'Ulduz say', create: stars,
      desc: 'Hər turda 1-dən 10-a qədər ulduz. Hamısını yığanda say və sözü göstərilir.',
      goal: 'Saymaq, növbəli hərəkət',
      method: 'Vizual dəstək · Möhkəmləndirmə',
    },
    {
      id: 'trails', title: 'Rəngli izlər', create: trails,
      desc: 'Hər hərəkət yumşaq rəngli iz buraxır və yavaş-yavaş sönür. Qayda yoxdur.',
      goal: 'Bədən hissi, sərbəst hərəkət',
      method: 'Sensor inteqrasiya',
    },
    {
      id: 'bubbles', levels: 15, title: 'Sabun köpükləri', create: bubbles,
      desc: 'Köpüklər yavaş-yavaş qalxır. Toxunanda partlayıb yumşaq səs çıxarır.',
      goal: 'Vizual izləmə, sakitləşmə',
      method: 'Sensor inteqrasiya',
    },
    {
      id: 'colors', levels: 6, title: 'Rəngi tap', create: () => hunt('color'),
      desc: 'Yuxarıda bir rəng yazılır. Yalnız o rəngdəki dairələr partlayır.',
      goal: 'Rəngləri tanımaq, diqqət',
      method: 'DTT · İpucu · Asandan çətinə',
    },
    {
      id: 'shapes', levels: 6, title: 'Fiqurlar', create: () => hunt('shape'),
      desc: 'Dairə, kvadrat, üçbucaq, ulduz, ürək. Adı çəkilən fiquru tapmaq lazımdır.',
      goal: 'Formaları tanımaq, təlimata əməl',
      method: 'DTT · İpucu · Asandan çətinə',
    },
    {
      id: 'music', title: 'Musiqi pilləsi', create: music,
      desc: 'Səkkiz rəngli pillə. Hər birinə toxunanda öz notu səslənir.',
      goal: 'Eşitmə, səbəb–nəticə',
      method: 'Musiqi ilə müdaxilə',
    },
    {
      id: 'reveal', levels: 2, title: 'Gizli şəkil', create: reveal,
      desc: 'Boz örtüyün altında şəkil gizlənib. Hərəkət etdikcə örtük silinir.',
      goal: 'Diqqət, iri motorika',
      method: 'Hərəkət · Möhkəmləndirmə',
    },
    {
      id: 'football', levels: 3, title: 'Futbol', create: football,
      desc: 'Topu vur və iki qapıdan birinə sal. Hər qol bayramla qeyd olunur.',
      goal: 'İri motorika, istiqamət',
      method: 'Hərəkət və məşq',
    },
    {
      id: 'mimic', levels: 3, title: 'Məni təkrarla', create: mimic,
      desc: 'Əvvəl qısa nümunə göstərilir, sonra uşaq hərəkəti təkrarlayır. Güzgü rejimində ən yaxşı işləyir.',
      goal: 'Təqlid, bədən sxemi',
      method: 'Modelləşdirmə · Video nümunə',
    },
    {
      id: 'statue', levels: 3, title: 'Heykəl', create: statue,
      desc: 'Musiqi çalanda rəqs, susanda hərəkətsiz durmaq. Ulduzu yalnız dayanmaq qazandırır.',
      goal: 'Özünü idarə, impulsa nəzarət',
      method: 'Diferensial möhkəmləndirmə',
    },
    {
      id: 'stories', title: 'Hekayələr', create: stories,
      desc: 'Növbə gözləmək, səs-küy, yeni yer haqqında şəkilli qısa hekayələr. Səhifəni əl saxlamaqla çevirmək olur.',
      goal: 'Gündəlik vəziyyətlərə hazırlıq',
      method: 'Sosial hekayə',
    },
    {
      id: 'steps', levels: 8, title: 'Addım-addım', create: steps,
      desc: 'Əl yuma, diş fırçalama və geyinmə daşlar üzərində ardıcıl addımlara bölünüb.',
      goal: 'Özünəxidmət, ardıcıllıq',
      method: 'Tapşırıq analizi · İpucu',
    },
    {
      id: 'turns', title: 'Növbə ilə', create: turns,
      desc: 'İki uşaq üçün. Növbə ilə meyvə yığırlar, ara-sıra isə ortadakı gülü birlikdə böyüdürlər.',
      goal: 'Növbə gözləmək, birgə iş',
      method: 'Həmyaşıdla təlim · Sosial bacarıq',
    },
    {
      id: 'cards', title: 'Seçim kartları', create: cards,
      desc: 'Su, yemək, oyun, fasilə, tualet, kömək. Kartın üstündə əl saxlayanda kart seçilir və böyük görünür.',
      goal: 'İstəyini bildirmək',
      method: 'Alternativ ünsiyyət (AAC)',
    },
    {
      id: 'breathe', title: 'Nəfəs al', create: breathe,
      desc: 'Uşaq əvvəlcə necə hiss etdiyini seçir, sonra dairə ilə birlikdə beş dəfə nəfəs alır və yenidən seçir.',
      goal: 'Hissini tanımaq, sakitləşmək',
      method: 'Koqnitiv-davranış strategiyası',
    },
  ];
  // Every game shares the level banner and shows its level next to the score.
  list.forEach(def => {
    const make = def.create;
    def.create = () => {
      LV = freshLevel(def.id, def.levels || 0);
      const g = make();
      let gw = 1, gh = 1, last = 0;
      const resize = g.resize, draw = g.draw, hud = g.hud;
      g.resize = (nw, nh) => { gw = nw; gh = nh; resize(nw, nh); };
      g.draw = ctx => {
        draw(ctx);
        const now = performance.now() / 1000;
        drawLevel(ctx, gw, gh, last ? Math.min(0.1, now - last) : 0);
        last = now;
      };
      if (def.levels) g.hud = () => `${hud ? hud() + ' · ' : ''}Səviyyə ${LV.n}`;
      return g;
    };
  });
  list.setOverlay = v => { overlay = !!v; };
  list.setCalm = v => { calm = !!v; };
  list.setTracker = fn => { tracker = fn; };
  list.lesson = (setId, trials, delay) => ({
    id: 'lesson', title: `Dərs: ${(LESSON_SETS[setId] || LESSON_SETS.color).title}`,
    create: () => { LV = freshLevel('', 0); return lesson(setId, trials, delay); },
  });
  return list;
})();
