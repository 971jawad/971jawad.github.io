/* Flight deck — a miniature solar system where every body is a project.
   Steer the rocket; crashing into a body opens that project. */

window.SPACE = (() => {
  'use strict';

  const canvas = document.getElementById('space');
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);

  let W = 0, H = 0, S = 0; // S = scale unit

  const resize = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    S = Math.min(W, H);
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  /* ---------- bodies ---------- */
  // orbit = fraction of S; r = px-ish radius scaled by S/900

  const BODIES = [
    { id: 'sun', name: 'TIDEBOUND — THE GAME', url: 'https://971jawad.github.io/tidebound/', orbit: 0, speed: 0, r: 46, kind: 'sun' },
    { id: 'sakura', name: 'SAKURA ATELIER', url: 'https://971jawad.github.io/sakura-atelier/', orbit: 0.16, speed: 0.16, phase: 0.3, r: 15, kind: 'sakura' },
    { id: 'freshify', name: 'FRESHIFY', url: 'https://971jawad.github.io/freshify/', orbit: 0.225, speed: 0.12, phase: 2.4, r: 17, kind: 'freshify' },
    { id: 'nocturne', name: 'NOCTURNE STUDIO', url: 'https://971jawad.github.io/nocturne-studio/', orbit: 0.29, speed: 0.09, phase: 4.2, r: 16, kind: 'nocturne' },
    { id: 'spectra', name: 'SPECTRA', url: 'https://971jawad.github.io/spectra/', orbit: 0.35, speed: 0.07, phase: 1.2, r: 14, kind: 'spectra' },
    { id: 'opsdesk', name: 'OPSDESK — DJANGO', url: 'https://github.com/971jawad/opsdesk', orbit: 0.41, speed: 0.055, phase: 5.3, r: 19, kind: 'opsdesk' },
    { id: 'ledgerlens', name: 'LEDGERLENS — DJANGO', url: 'https://github.com/971jawad/ledgerlens', orbit: 0.465, speed: 0.045, phase: 3.1, r: 16, kind: 'ledgerlens' },
    { id: 'diffsense', name: 'DIFFSENSE — PYTHON', url: 'https://github.com/971jawad/diffsense', orbit: 0.52, speed: 0.038, phase: 0.9, r: 15, kind: 'diffsense' },
    { id: 'github', name: 'GITHUB / 971JAWAD', url: 'https://github.com/971jawad', orbit: 0.1, speed: 0.5, phase: 1.7, r: 9, kind: 'station' },
  ];

  const center = () => ({ x: W / 2, y: H * 0.54 });

  const bodyPos = (b, t) => {
    const c = center();
    if (b.orbit === 0) return { x: c.x, y: c.y };
    const a = b.phase + t * b.speed;
    return { x: c.x + Math.cos(a) * b.orbit * S * 1.05, y: c.y + Math.sin(a) * b.orbit * S * 0.72 };
  };

  const bodyR = (b) => b.r * (S / 760);

  /* ---------- stars ---------- */

  const stars = Array.from({ length: 220 }, () => ({
    x: Math.random(), y: Math.random(),
    z: 0.3 + Math.random() * 0.7,
    tw: Math.random() * Math.PI * 2,
  }));

  /* ---------- rocket ---------- */

  const rocket = {
    x: 0, y: 0, vx: 0, vy: 0,
    a: -Math.PI / 2,       // facing up
    thrusting: false,
    landing: null,          // {body, t}
    auto: null,             // autopilot target body
  };

  const resetRocket = () => {
    const c = center();
    rocket.x = c.x;
    rocket.y = c.y + S * 0.31;
    rocket.vx = 0; rocket.vy = 0;
    rocket.a = -Math.PI / 2;
    rocket.landing = null;
    rocket.auto = null;
  };
  resetRocket();

  const keys = { left: false, right: false, up: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'KeyA'].includes(e.code)) keys.left = true;
    if (['ArrowRight', 'KeyD'].includes(e.code)) keys.right = true;
    if (['ArrowUp', 'KeyW'].includes(e.code)) { keys.up = true; if (isDeckVisible()) e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'KeyA'].includes(e.code)) keys.left = false;
    if (['ArrowRight', 'KeyD'].includes(e.code)) keys.right = false;
    if (['ArrowUp', 'KeyW'].includes(e.code)) keys.up = false;
  });

  /* click / tap a body -> autopilot */
  canvas.addEventListener('pointerdown', (e) => {
    const t = time;
    for (const b of BODIES) {
      const p = bodyPos(b, t);
      const d = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (d < bodyR(b) + 26) { rocket.auto = b; return; }
    }
  });

  const isDeckVisible = () => {
    const r = canvas.getBoundingClientRect();
    return r.bottom > 80 && r.top < window.innerHeight;
  };

  /* ---------- painters ---------- */

  const paintBody = (b, p, r, t) => {
    ctx.save();
    ctx.translate(p.x, p.y);

    if (b.kind === 'sun') {
      const pulse = 1 + Math.sin(t * 1.6) * 0.05;
      for (let i = 4; i > 0; i--) {
        ctx.globalAlpha = 0.05 * i;
        ctx.fillStyle = '#ff9a3c';
        ctx.beginPath();
        ctx.arc(0, 0, r * (1 + i * 0.4) * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
      g.addColorStop(0, '#fff3c8');
      g.addColorStop(0.55, '#ffce7a');
      g.addColorStop(1, '#ff8a2a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
      ctx.fill();
      // flares
      ctx.strokeStyle = 'rgba(255,180,90,0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const fa = t * 0.6 + i * 1.26;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, fa, fa + 0.5);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (b.kind === 'station') {
      ctx.rotate(t * 0.8);
      ctx.fillStyle = '#c9d4e0';
      ctx.fillRect(-r * 1.6, -r * 0.3, r * 3.2, r * 0.6);      // truss
      ctx.fillStyle = '#66d9e8';
      ctx.fillRect(-r * 1.6, -r * 0.9, r * 0.8, r * 1.8);       // panels
      ctx.fillRect(r * 0.8, -r * 0.9, r * 0.8, r * 1.8);
      ctx.fillStyle = '#e8f0f8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // generic planet base
    const palette = {
      sakura:     ['#f4e6e0', '#e8a7b8', '#b3312e'],
      freshify:   ['#4b2160', '#8e5bb0', '#2b1138'],
      nocturne:   ['#111111', '#2a2a2a', '#ffd27a'],
      spectra:    ['#20240e', '#4a5220', '#d8e34a'],
      opsdesk:    ['#0f6b5c', '#17907c', '#083f36'],
      ledgerlens: ['#7a1f2b', '#a03242', '#4a1019'],
      diffsense:  ['#2f3e9e', '#4757c4', '#1a2260'],
    }[b.kind] || ['#555', '#777', '#333'];

    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
    g.addColorStop(0, palette[1]);
    g.addColorStop(1, palette[0]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // per-planet character
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = palette[2];
    if (b.kind === 'sakura') {
      for (let i = 0; i < 6; i++) { ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(-r * 0.6 + i * r * 0.26, Math.sin(i * 2.2) * r * 0.4, r * 0.09, 0, Math.PI * 2); ctx.fill(); }
    } else if (b.kind === 'freshify') {
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-r * 0.4 + i * r * 0.3, r * 0.2 - (i % 2) * r * 0.5, r * 0.14, 0, Math.PI * 2); ctx.fill(); }
    } else if (b.kind === 'spectra') {
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 26; i++) ctx.fillRect((Math.sin(i * 37.7) * 0.8) * r, (Math.cos(i * 21.3) * 0.8) * r, 1.6, 1.6);
    } else if (b.kind === 'opsdesk') {
      ctx.globalAlpha = 0.5;
      for (let i = -2; i <= 2; i++) ctx.fillRect(-r, i * r * 0.32, r * 2, 1.4);
    } else if (b.kind === 'ledgerlens') {
      ctx.globalAlpha = 0.5;
      ctx.fillRect(-r, -r * 0.15, r * 2, r * 0.3);
    } else if (b.kind === 'diffsense') {
      ctx.globalAlpha = 0.7;
      ctx.font = `${Math.max(8, r * 0.5)}px monospace`;
      ctx.fillText('±', -r * 0.2, r * 0.2);
    }
    ctx.restore();

    // rings
    if (b.kind === 'nocturne' || b.kind === 'sakura') {
      ctx.strokeStyle = b.kind === 'nocturne' ? 'rgba(255,210,122,0.65)' : 'rgba(232,167,184,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  };

  const paintRocket = () => {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.a + Math.PI / 2);
    const s = Math.max(0.8, S / 900);
    ctx.scale(s, s);

    // flame
    if (rocket.thrusting) {
      const f = 14 + Math.random() * 10;
      const g = ctx.createLinearGradient(0, 16, 0, 16 + f);
      g.addColorStop(0, '#ffce7a');
      g.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-5, 15);
      ctx.lineTo(0, 16 + f);
      ctx.lineTo(5, 15);
      ctx.closePath();
      ctx.fill();
    }

    // body
    ctx.fillStyle = '#e8f0f8';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(9, -6, 8, 8);
    ctx.lineTo(-8, 8);
    ctx.quadraticCurveTo(-9, -6, 0, -18);
    ctx.fill();
    // nose
    ctx.fillStyle = '#1a2233';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(5, -12, 6, -7);
    ctx.lineTo(-6, -7);
    ctx.quadraticCurveTo(-5, -12, 0, -18);
    ctx.fill();
    // window
    ctx.fillStyle = '#66d9e8';
    ctx.beginPath();
    ctx.arc(0, -2, 3.4, 0, Math.PI * 2);
    ctx.fill();
    // fins
    ctx.fillStyle = '#8fa3bd';
    ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-14, 14); ctx.lineTo(-7, 10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(14, 14); ctx.lineTo(7, 10); ctx.closePath(); ctx.fill();

    ctx.restore();
  };

  /* ---------- update & render ---------- */

  let time = 0;
  const tip = document.getElementById('target-tip');
  const telAlt = document.getElementById('tel-alt');
  const telVel = document.getElementById('tel-vel');
  const telSec = document.getElementById('tel-sec');

  const beginLanding = (b) => {
    if (rocket.landing) return;
    rocket.landing = { body: b, t: 0 };
  };

  const update = (dt) => {
    time += dt;

    if (rocket.landing) {
      rocket.landing.t += dt;
      if (rocket.landing.t > 0.85) {
        const url = rocket.landing.body.url;
        rocket.landing.t = -99; // guard against double-fire
        window.location.href = url;
      }
      return;
    }

    /* autopilot: steer toward clicked body */
    if (rocket.auto) {
      const p = bodyPos(rocket.auto, time);
      const want = Math.atan2(p.y - rocket.y, p.x - rocket.x);
      let da = want - rocket.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      rocket.a += da * Math.min(1, dt * 4);
      rocket.thrusting = true;
    } else {
      if (keys.left) rocket.a -= dt * 3.1;
      if (keys.right) rocket.a += dt * 3.1;
      rocket.thrusting = keys.up;
    }

    if (rocket.thrusting) {
      const power = 300 * (S / 900);
      rocket.vx += Math.cos(rocket.a) * power * dt;
      rocket.vy += Math.sin(rocket.a) * power * dt;
    }

    // drag + integrate
    rocket.vx *= 1 - dt * 0.7;
    rocket.vy *= 1 - dt * 0.7;
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;

    // soft wrap
    if (rocket.x < -30) rocket.x = W + 20;
    if (rocket.x > W + 30) rocket.x = -20;
    if (rocket.y < -30) rocket.y = H + 20;
    if (rocket.y > H + 30) rocket.y = -20;

    /* proximity + collision */
    let nearest = null;
    let nearestD = 1e9;
    for (const b of BODIES) {
      const p = bodyPos(b, time);
      const d = Math.hypot(rocket.x - p.x, rocket.y - p.y) - bodyR(b);
      if (d < nearestD) { nearestD = d; nearest = { b, p }; }
      if (d < 6) beginLanding(b);
    }

    /* tip + telemetry */
    if (nearest && nearestD < 70 && !rocket.landing) {
      tip.hidden = false;
      tip.textContent = '◈ ' + nearest.b.name;
      tip.style.left = nearest.p.x + 'px';
      tip.style.top = (nearest.p.y - bodyR(nearest.b)) + 'px';
    } else {
      tip.hidden = true;
    }

    const vel = Math.hypot(rocket.vx, rocket.vy);
    telAlt.textContent = 'ALT +' + (nearestD / 10).toFixed(1).padStart(5, '0') + ' KM';
    telVel.textContent = 'VEL ' + String(Math.round(vel)).padStart(3, '0') + ' M/S';
    telSec.textContent = 'SEC // ' + (nearestD < 70 ? nearest.b.id.toUpperCase() : vel > 40 ? 'BURN' : 'DRIFT');
  };

  const render = () => {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, W, H);

    // nebula tint
    const neb = ctx.createRadialGradient(W * 0.7, H * 0.25, 40, W * 0.7, H * 0.25, S * 0.8);
    neb.addColorStop(0, 'rgba(50,40,90,0.35)');
    neb.addColorStop(1, 'rgba(5,7,15,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    // stars
    for (const st of stars) {
      const a = 0.25 + Math.abs(Math.sin(time * st.z + st.tw)) * 0.75;
      ctx.globalAlpha = a * st.z;
      ctx.fillStyle = '#cfe0ee';
      ctx.fillRect(st.x * W, st.y * H, st.z * 1.7, st.z * 1.7);
    }
    ctx.globalAlpha = 1;

    // orbit guides
    const c = center();
    ctx.strokeStyle = 'rgba(125,138,160,0.14)';
    ctx.lineWidth = 1;
    for (const b of BODIES) {
      if (!b.orbit) continue;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, b.orbit * S * 1.05, b.orbit * S * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // bodies + labels
    ctx.textAlign = 'center';
    for (const b of BODIES) {
      const p = bodyPos(b, time);
      const r = bodyR(b);
      paintBody(b, p, r, time);
      ctx.font = '10px "IBM Plex Mono", monospace';
      const d = Math.hypot(rocket.x - p.x, rocket.y - p.y) - r;
      ctx.fillStyle = d < 90 ? '#66d9e8' : 'rgba(125,138,160,0.75)';
      ctx.fillText(b.id.toUpperCase(), p.x, p.y + r + 16);
    }

    paintRocket();

    // landing zoom flash
    if (rocket.landing && rocket.landing.t >= 0) {
      const k = Math.min(1, rocket.landing.t / 0.85);
      ctx.fillStyle = `rgba(232,240,248,${k * k})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#05070f';
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      ctx.fillText('DOCKING — ' + rocket.landing.body.name, W / 2, H / 2);
    }
  };

  /* ---------- loop (paused when deck offscreen or tab hidden) ---------- */

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (isDeckVisible() && !document.hidden) {
      update(reduceMotion ? dt * 0.6 : dt);
      render();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return { keys, rocket, BODIES, bodyPos: (b) => bodyPos(b, time), reset: resetRocket };
})();
