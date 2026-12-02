const Games = (() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  // In mirror mode the camera image sits under the game, so backgrounds
  // are painted translucent to keep the child visible.
  let overlay = false;
  let calm = false;
  function bg(ctx, w, h, fill) {
    ctx.save();
    if (overlay) ctx.globalAlpha = 0.35;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function angleTo(a, target, maxStep) {
    let d = ((target - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (d > maxStep) d = maxStep;
    if (d < -maxStep) d = -maxStep;
    return a + d;
  }

  function pond() {
    const COLORS = ['#fb923c', '#facc15', '#f472b6', '#fda4af', '#fdba74', '#fef08a'];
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
        pads = Array.from({ length: 4 }, () => ({ x: rand(0.05, 0.95) * w, y: rand(0.05, 0.95) * h, r: rand(0.06, 0.1) * S, rot: rand(0, TAU) }));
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
        g.addColorStop(0, '#0c4a6e');
        g.addColorStop(1, '#134e4a');
        bg(ctx, w, h, g);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
          const cx = (0.5 + 0.45 * Math.sin(t * 0.13 + i * 1.7)) * w;
          const cy = (0.5 + 0.45 * Math.cos(t * 0.11 + i * 2.3)) * h;
          const rr = S * (0.25 + 0.08 * Math.sin(t * 0.4 + i));
          const lg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
          lg.addColorStop(0, 'rgba(125, 211, 252, 0.10)');
          lg.addColorStop(1, 'rgba(125, 211, 252, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        }
        ctx.restore();

        for (const p of pads) {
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
          ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
          ctx.beginPath();
          ctx.ellipse(L * 0.15, L * 0.18, L, L * 0.42, 0, 0, TAU);
          ctx.fill();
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
    let w = 1, h = 1, S = 1, t = 0, timer = 0, score = 0;
    const list = [];
    const bits = [];
    const labels = [];

    function spawn() {
      const col = pick(PALETTE);
      const r = S * rand(0.07, 0.095);
      list.push({ x: rand(0.1, 0.9) * w, y: h + r * 1.5, r, col, vy: S * rand(0.07, 0.11), ph: rand(0, TAU) });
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
          b.x += Math.sin(t * 0.9 + b.ph) * S * 0.03 * dt;
          if (input.hit(b.x, b.y, b.r * 1.15).level > 0.45) {
            burst(b);
            list.splice(i, 1);
            score++;
            Sound.pop();
          } else if (b.y < -b.r * 3) list.splice(i, 1);
        }
        for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += S * 0.6 * dt; p.life -= dt * 1.3; }
        for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
        for (const l of labels) { l.y -= S * 0.08 * dt; l.life -= dt; }
        for (let i = labels.length - 1; i >= 0; i--) if (labels[i].life <= 0) labels.splice(i, 1);
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1e3a8a');
        g.addColorStop(1, '#0ea5e9');
        bg(ctx, w, h, g);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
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
        for (const s of items) {
          if (s.taken) continue;
          if (input.hit(s.x, s.y, S * 0.085).level > 0.45) {
            s.taken = true;
            const to = slotPos(got);
            flying.push({ x: s.x, y: s.y, sx: s.x, sy: s.y, tx: to.x, ty: to.y, p: 0 });
            got++;
            Sound.chime(got - 1);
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
      hud: () => `Səviyyə ${level}`,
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
  function label(ctx, text, x, y, size, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(size)}px system-ui, sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function bubbles() {
    let w = 1, h = 1, S = 1, t = 0, timer = 0, score = 0;
    const list = [];
    const rings = [];

    function spawn() {
      const r = S * rand(0.045, 0.09);
      list.push({ x: rand(0.08, 0.92) * w, y: h + r, r, vy: S * rand(0.035, 0.07), ph: rand(0, TAU), hue: rand(0, 360) });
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
          b.x += Math.sin(t * 0.8 + b.ph) * S * 0.04 * dt;
          if (input.hit(b.x, b.y, b.r).level > 0.45) {
            rings.push({ x: b.x, y: b.y, r: b.r, life: 1, hue: b.hue });
            list.splice(i, 1);
            score++;
            Sound.chime(Math.floor(b.x / w * 8));
          } else if (b.y < -b.r * 2) list.splice(i, 1);
        }
        for (const r of rings) { r.r += S * 0.25 * dt; r.life -= dt * 1.8; }
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) rings.splice(i, 1);
      },
      draw(ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0f766e');
        g.addColorStop(1, '#164e63');
        bg(ctx, w, h, g);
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
    let w = 1, h = 1, S = 1, t = 0, found = 0, total = 0, party = 0, idle = 0;
    let target = null;
    let items = [];
    const bits = [];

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

    function setup() {
      const pool = kind === 'color' ? COLORS : SHAPES;
      let next = pick(pool);
      while (target && next === target && pool.length > 1) next = pick(pool);
      target = next;
      found = 0;
      idle = 0;
      items = [];
      const n = 9;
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
        for (const o of items) {
          if (o.done) continue;
          o.wob = Math.max(0, o.wob - dt * 1.5);
          if (input.hit(o.x, o.y, S * 0.075).level < 0.45) continue;
          if (o.good) {
            o.done = true;
            found++;
            total++;
            idle = 0;
            burstInto(bits, o.x, o.y, o.color, S);
            Sound.chime(found + 1);
            if (found === PER_ROUND) { party = 2.4; Sound.success(); }
          } else if (o.wob <= 0) {
            o.wob = 1;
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

        const tx = w / 2;
        const ty = h * 0.1;
        if (kind === 'color') {
          ctx.fillStyle = target.c;
          ctx.beginPath();
          ctx.arc(tx - S * 0.25, ty, S * 0.04, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = '#e2e8f0';
          shape(ctx, target.id, tx - S * 0.25, ty, S * 0.04);
          ctx.fill();
        }
        label(ctx, `${target.name} tap`, tx + S * 0.05, ty, S * 0.06, '#fff');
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
    const SCENES = ['Kənd evi', 'Dəniz', 'Gecə'];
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
      resize(nw, nh) { w = nw; h = nh; S = Math.min(w, h); idx = -1; setup(); },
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
          const r = S * 0.07 * a;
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
          if (pct >= 0.8) {
            party = 3.2;
            cctx.globalCompositeOperation = 'source-over';
            cctx.clearRect(0, 0, cover.width, cover.height);
            Sound.success();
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
    const goalH = () => h * 0.36;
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
        const p = input.hit(ball.x, ball.y, R * 1.6);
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
        const fr = Math.pow(0.45, dt);
        ball.vx *= fr;
        ball.vy *= fr;
        ball.rot += (ball.vx / R) * dt;
        const top = (h - goalH()) / 2;
        const inMouth = ball.y > top && ball.y < top + goalH();
        if (inMouth && (ball.x < goalD() || ball.x > w - goalD())) {
          score++;
          party = 2.2;
          Sound.success();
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
        const stripe = w / 10;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        for (let i = 0; i < 10; i += 2) ctx.fillRect(i * stripe, 0, stripe, h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = Math.max(2, S * 0.006);
        ctx.strokeRect(S * 0.02, S * 0.02, w - S * 0.04, h - S * 0.04);
        ctx.beginPath(); ctx.moveTo(w / 2, S * 0.02); ctx.lineTo(w / 2, h - S * 0.02); ctx.stroke();
        ctx.beginPath(); ctx.arc(w / 2, h / 2, S * 0.14, 0, TAU); ctx.stroke();
        ctx.restore();
        const top = (h - goalH()) / 2;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(0, top, goalD(), goalH());
        ctx.fillRect(w - goalD(), top, goalD(), goalH());
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(3, S * 0.01);
        ctx.strokeRect(0, top, goalD(), goalH());
        ctx.strokeRect(w - goalD(), top, goalD(), goalH());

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

  const list = [
    {
      id: 'pond', title: 'Balıq gölü', create: pond,
      desc: 'Uşaq yaxınlaşanda balıqlar qaçır, suda dalğalar yaranır. Sakit, sensor oyun.',
      goal: 'Səbəb–nəticə, sakitləşmə',
      method: 'Sensor inteqrasiya',
    },
    {
      id: 'balloons', title: 'Rəngli şarlar', create: balloons,
      desc: 'Şarlar yuxarı qalxır. Toxunanda partlayır və rəngin adı ekranda görünür.',
      goal: 'Rənglər, göz–əl koordinasiyası',
      method: 'Hərəkət və məşq',
    },
    {
      id: 'stars', title: 'Ulduz say', create: stars,
      desc: 'Hər səviyyədə 1-dən 10-a qədər ulduz. Hamısını yığanda say və sözü göstərilir.',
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
      id: 'bubbles', title: 'Sabun köpükləri', create: bubbles,
      desc: 'Köpüklər yavaş-yavaş qalxır. Toxunanda partlayıb yumşaq səs çıxarır.',
      goal: 'Vizual izləmə, sakitləşmə',
      method: 'Sensor inteqrasiya',
    },
    {
      id: 'colors', title: 'Rəngi tap', create: () => hunt('color'),
      desc: 'Yuxarıda bir rəng yazılır. Yalnız o rəngdəki dairələr partlayır.',
      goal: 'Rəngləri tanımaq, diqqət',
      method: 'DTT · İpucu və gecikmə',
    },
    {
      id: 'shapes', title: 'Fiqurlar', create: () => hunt('shape'),
      desc: 'Dairə, kvadrat, üçbucaq, ulduz, ürək. Adı çəkilən fiquru tapmaq lazımdır.',
      goal: 'Formaları tanımaq, təlimata əməl',
      method: 'DTT · İpucu və gecikmə',
    },
    {
      id: 'music', title: 'Musiqi pilləsi', create: music,
      desc: 'Səkkiz rəngli pillə. Hər birinə toxunanda öz notu səslənir.',
      goal: 'Eşitmə, səbəb–nəticə',
      method: 'Musiqi ilə müdaxilə',
    },
    {
      id: 'reveal', title: 'Gizli şəkil', create: reveal,
      desc: 'Boz örtüyün altında şəkil gizlənib. Hərəkət etdikcə örtük silinir.',
      goal: 'Diqqət, iri motorika',
      method: 'Hərəkət · Möhkəmləndirmə',
    },
    {
      id: 'football', title: 'Futbol', create: football,
      desc: 'Topu vur və iki qapıdan birinə sal. Hər qol bayramla qeyd olunur.',
      goal: 'İri motorika, istiqamət',
      method: 'Hərəkət və məşq',
    },
  ];
  list.setOverlay = v => { overlay = !!v; };
  list.setCalm = v => { calm = !!v; };
  return list;
})();
