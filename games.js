const Games = (() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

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
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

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
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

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
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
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
      draw(ctx) { ctx.drawImage(layer, 0, 0, w, h); },
      hud: () => '',
    };
  }

  return [
    {
      id: 'pond', title: 'Balıq gölü', create: pond,
      desc: 'Uşaq yaxınlaşanda balıqlar qaçır, suda dalğalar yaranır. Sakit, sensor oyun.',
      goal: 'Səbəb–nəticə, sakitləşmə',
    },
    {
      id: 'balloons', title: 'Rəngli şarlar', create: balloons,
      desc: 'Şarlar yuxarı qalxır. Toxunanda partlayır və rəngin adı ekranda görünür.',
      goal: 'Rənglər, göz–əl koordinasiyası',
    },
    {
      id: 'stars', title: 'Ulduz say', create: stars,
      desc: 'Hər səviyyədə 1-dən 10-a qədər ulduz. Hamısını yığanda say və sözü göstərilir.',
      goal: 'Saymaq, növbəli hərəkət',
    },
    {
      id: 'trails', title: 'Rəngli izlər', create: trails,
      desc: 'Hər hərəkət yumşaq rəngli iz buraxır və yavaş-yavaş sönür. Qayda yoxdur.',
      goal: 'Bədən hissi, sərbəst hərəkət',
    },
  ];
})();
