/* ============================================================
   JAWAD AHMED — orbital portfolio flight engine
   One continuous camera flight: Earth → Station → Neptune →
   project orbit → the Sun. Scroll scrubs the mission.
   ============================================================ */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const D = window.PORTFOLIO;

/* ------------------------------------------------------------
   DOM content (rendered in both 3D and fallback modes)
   ------------------------------------------------------------ */
function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

function renderWork() {
  const tabs = document.getElementById('workTabs');
  const body = document.getElementById('workBody');
  tabs.innerHTML = '';
  const show = (i) => {
    [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j));
    const m = D.missions[i];
    body.innerHTML = `
      <div class="work-title">${m.title} <a href="${m.url}" target="_blank" rel="noopener">${m.org}</a></div>
      <div class="work-period">${m.period}</div>
      <div class="work-summary">${m.summary}</div>
      <ul class="work-points">${m.highlights.map(h => `<li>${h}</li>`).join('')}</ul>`;
  };
  D.missions.forEach((m, i) => {
    const b = el('button', '', m.tab);
    b.addEventListener('click', () => show(i));
    tabs.appendChild(b);
  });
  show(0);
}

function renderSkills() {
  const wrap = document.getElementById('skillCards');
  wrap.innerHTML = '';
  const C = 2 * Math.PI * 18;
  D.skills.forEach(s => {
    const card = el('div', 'skill-card');
    card.innerHTML = `
      <div class="top">
        <h3>${s.name}</h3>
        <div class="skill-ring">
          <svg width="44" height="44" viewBox="0 0 44 44">
            <circle class="bg" cx="22" cy="22" r="18" fill="none" stroke-width="3"/>
            <circle class="fg" cx="22" cy="22" r="18" fill="none" stroke-width="3"
              stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - s.level / 100)).toFixed(1)}"/>
          </svg>
          <b>${s.code}</b>
        </div>
      </div>
      <div class="items">${s.items}</div>`;
    wrap.appendChild(card);
  });
}

function renderProjects() {
  const wrap = document.getElementById('projectCards');
  wrap.innerHTML = '';
  D.projects.forEach(p => {
    const card = el('div', 'proj-card');
    card.style.setProperty('--accent', p.accent);
    card.innerHTML = `
      <div class="links">
        <a href="${p.live}" target="_blank" rel="noopener">LIVE ↗</a>
        <a href="${p.repo}" target="_blank" rel="noopener">SOURCE</a>
      </div>
      <h3>${p.name}</h3>
      <p>${p.blurb}</p>
      <div class="tags">${p.tags}</div>`;
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      window.open(p.live, '_blank', 'noopener');
    });
    wrap.appendChild(card);
  });
}

/* Optional live content from the Django backend. */
async function hydrateFromAPI() {
  if (!D.API_BASE) return;
  try {
    const r = await fetch(`${D.API_BASE}/api/content/`, { mode: 'cors' });
    if (!r.ok) return;
    const j = await r.json();
    if (j.missions?.length) D.missions = j.missions;
    if (j.skills?.length) D.skills = j.skills;
    if (j.projects?.length) D.projects = j.projects;
    renderWork(); renderSkills(); renderProjects();
  } catch { /* static copy stays */ }
}

renderWork();
renderSkills();
renderProjects();
hydrateFromAPI();

/* ------------------------------------------------------------
   3D capability gate — every screen gets the flight (touch scroll
   drives it on phones). Lite mode only for reduced-motion or
   missing WebGL.
   ------------------------------------------------------------ */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer = null;
if (!reduced) {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById('scene'),
      antialias: true, powerPreference: 'high-performance',
    });
  } catch { renderer = null; }
}
window.__flightBooted = true;   // module executed; watchdog stands down
if (!renderer) {
  document.body.classList.add('no3d');
  document.getElementById('loader').classList.add('done');
} else {
  boot(renderer);
}

/* ============================================================
   FLIGHT
   ============================================================ */
function boot(renderer) {

  /* ---------- loader ---------- */
  const loaderEl = document.getElementById('loader');
  const loaderFill = document.getElementById('loaderFill');
  const loaderStatus = document.getElementById('loaderStatus');
  const bootT = performance.now();
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, done, total) => {
    loaderFill.style.width = `${Math.round(done / total * 100)}%`;
    loaderStatus.textContent = ['IGNITION SYSTEMS…', 'FUEL LINES…', 'STAR CHARTS…', 'GUIDANCE…', 'TELEMETRY…', 'GO FOR LAUNCH'][Math.min(done, 5)];
  };
  manager.onLoad = () => {
    const wait = Math.max(0, 900 - (performance.now() - bootT));
    setTimeout(() => loaderEl.classList.add('done'), wait);
  };
  manager.onError = () => loaderEl.classList.add('done');
  const texLoader = new THREE.TextureLoader(manager);
  const tex = (f, srgb = true) => {
    const t = texLoader.load(`assets/textures/${f}`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  /* ---------- renderer / scene / camera ---------- */
  const phone = matchMedia('(max-width: 820px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.35 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030308);
  scene.fog = new THREE.FogExp2(0x05050c, 0.0016);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1500);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.55, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* short vector helper, used throughout the scene build and flight */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---------- lights ---------- */
  scene.add(new THREE.AmbientLight(0x28324c, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(40, 22, 30);
  scene.add(key);
  const sunLight = new THREE.PointLight(0xffd9a0, 3.2, 320, 1.6);
  sunLight.position.set(0, 0, -235);
  scene.add(sunLight);

  /* ------------------------------------------------------------
     procedural canvas textures
     ------------------------------------------------------------ */
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const rand = (a, b) => a + Math.random() * (b - a);

  const dotTex = canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });

  function bandsTex(palette, blobs) {
    return canvasTex(64, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      palette.forEach(([stop, col]) => grad.addColorStop(stop, col));
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.filter = 'blur(3px)';
      for (let i = 0; i < 46; i++) {
        const y = Math.random() * h, bh = rand(3, 16);
        g.fillStyle = `rgba(${blobs}, ${rand(0.04, 0.16).toFixed(2)})`;
        g.fillRect(-4, y, w + 8, bh);
      }
      g.filter = 'none';
    });
  }

  const neptuneTex = bandsTex(
    [[0, '#122a68'], [0.25, '#1e4499'], [0.45, '#2c60c2'], [0.62, '#1d3d8c'], [0.8, '#142a63'], [1, '#0d1c45']],
    '160, 205, 255');
  const jupiterTex = bandsTex(
    [[0, '#c8a476'], [0.2, '#a97b4e'], [0.38, '#e2c9a2'], [0.52, '#8d5f3a'], [0.68, '#d9b988'], [0.85, '#a4744a'], [1, '#7c5433']],
    '60, 35, 18');
  const saturnTex = bandsTex(
    [[0, '#d9c193'], [0.3, '#c9ab77'], [0.5, '#e6d3ab'], [0.7, '#bfa068'], [1, '#a5854f']],
    '80, 62, 30');
  const uranusTex = bandsTex(
    [[0, '#9fd8e0'], [0.5, '#7cc4d4'], [1, '#5ba8bf']],
    '220, 245, 250');

  const marsTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#b0522c'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(2px)';
    for (let i = 0; i < 340; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(2, 22);
      g.fillStyle = Math.random() > 0.5
        ? `rgba(122,47,22,${rand(0.08, 0.3).toFixed(2)})`
        : `rgba(217,123,74,${rand(0.06, 0.22).toFixed(2)})`;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(240,235,225,0.85)';
    g.beginPath(); g.ellipse(w / 2, 6, w / 3, 10, 0, 0, 7); g.fill();
    g.filter = 'none';
  });

  const sunTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#ffce54'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(1.5px)';
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = rand(2, 14);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const hot = Math.random() > 0.45;
      grad.addColorStop(0, hot ? 'rgba(255,244,200,0.9)' : 'rgba(255,120,20,0.75)');
      grad.addColorStop(1, 'rgba(255,150,40,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.filter = 'none';
  });

  const coronaTex = canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,225,160,0.9)');
    r.addColorStop(0.4, 'rgba(255,170,60,0.35)');
    r.addColorStop(1, 'rgba(255,140,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  });

  const nebulaTex = (c1, c2) => canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    r.addColorStop(0, c1); r.addColorStop(0.55, c2);
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  });

  const ringStripTex = canvasTex(256, 4, (g, w) => {
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const a = (Math.sin(t * 40) * 0.5 + 0.5) * 0.5 + (Math.sin(t * 9) * 0.5 + 0.5) * 0.5;
      const fade = Math.sin(t * Math.PI);
      g.fillStyle = `rgba(216,195,148,${(a * fade * 0.8).toFixed(2)})`;
      g.fillRect(x, 0, 1, 4);
    }
  });

  const glowStripTex = canvasTex(256, 4, (g, w) => {
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const fade = Math.pow(Math.sin(t * Math.PI), 1.6);
      g.fillStyle = `rgba(150,235,255,${(fade).toFixed(2)})`;
      g.fillRect(x, 0, 1, 4);
    }
  });

  const panelTex = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#8a6a1d'; g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,220,120,0.35)');
    grad.addColorStop(0.5, 'rgba(120,80,10,0.2)');
    grad.addColorStop(1, 'rgba(255,200,90,0.3)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,28,4,0.9)'; g.lineWidth = 1;
    for (let x = 0; x <= w; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });

  /* radial-UV ring so a 1D strip texture maps ring-outward */
  function radialRing(inner, outer, map, opts = {}) {
    const geo = new THREE.RingGeometry(inner, outer, 160, 1);
    const pos = geo.attributes.position, uv = geo.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
    }
    const mat = new THREE.MeshBasicMaterial({
      map, side: THREE.DoubleSide, transparent: true,
      depthWrite: false, ...opts,
    });
    return new THREE.Mesh(geo, mat);
  }

  /* big glowing text floating in space */
  function textSprite(text, { size = 150, color = '#eef4ff', glow = 'rgba(130,220,255,0.8)', chroma = false, track = 26 } = {}) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const font = `${size}px "Audiowide", sans-serif`;
    g.font = font;
    let w = 0;
    for (const ch of text) w += g.measureText(ch).width + track;
    c.width = Math.ceil(w + 160); c.height = size * 2;
    const draw = (fill, dx, dy, blur) => {
      g.font = font; g.textBaseline = 'middle';
      g.shadowColor = glow; g.shadowBlur = blur;
      g.fillStyle = fill;
      let x = 80 + dx;
      for (const ch of text) { g.fillText(ch, x, c.height / 2 + dy); x += g.measureText(ch).width + track; }
    };
    if (chroma) {
      g.globalCompositeOperation = 'lighter';
      draw('rgba(255,60,60,0.85)', -7, 2, 0);
      draw('rgba(60,220,255,0.85)', 7, -2, 0);
    }
    draw(color, 0, 0, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    const aspect = c.width / c.height;
    sp.scale.set(aspect, 1, 1);
    return sp;
  }

  /* ------------------------------------------------------------
     starfield & atmosphere
     ------------------------------------------------------------ */
  function starCloud(count, sizeMin, sizeMax, color, radMin, radMax) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = rand(radMin, radMax);
      const th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1));
      p[i * 3] = r * Math.sin(ph) * Math.cos(th);
      p[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
      p[i * 3 + 2] = r * Math.cos(ph) - 110;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({
      map: dotTex, color, transparent: true, depthWrite: false,
      size: rand(sizeMin, sizeMax), sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.material.opacity = 0.9;
    return pts;
  }
  scene.add(starCloud(2600, 1.0, 1.4, 0xffffff, 260, 900));
  scene.add(starCloud(1800, 0.7, 1.0, 0xbfd9ff, 260, 900));
  scene.add(starCloud(1200, 0.5, 0.8, 0x8fb8ff, 200, 700));

  const nebulas = [
    { t: nebulaTex('rgba(120,80,255,0.30)', 'rgba(60,30,140,0.12)'), p: [-120, 40, -180], s: 220 },
    { t: nebulaTex('rgba(70,190,255,0.22)', 'rgba(20,80,140,0.10)'), p: [150, -50, -240], s: 260 },
    { t: nebulaTex('rgba(255,110,180,0.14)', 'rgba(120,40,90,0.07)'), p: [60, 70, -300], s: 240 },
    { t: nebulaTex('rgba(90,120,255,0.16)', 'rgba(30,40,120,0.08)'), p: [-160, -60, -320], s: 300 },
  ];
  nebulas.forEach(n => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: n.t, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    }));
    sp.position.set(...n.p); sp.scale.setScalar(n.s);
    scene.add(sp);
  });

  /* interplanetary dust */
  {
    const N = 700, geo = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = rand(-40, 40); p[i * 3 + 1] = rand(-24, 24); p[i * 3 + 2] = rand(20, -250);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      map: dotTex, color: 0x9fb4d8, size: 0.16, transparent: true,
      opacity: 0.55, depthWrite: false, sizeAttenuation: true,
    })));
  }

  /* cyan calibration-corridor stream (skills flythrough) */
  {
    const N = 520, geo = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = rand(-16, 18); p[i * 3 + 1] = rand(-10, 10); p[i * 3 + 2] = rand(-96, -168);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      map: dotTex, color: 0x7fe9ff, size: 0.3, transparent: true,
      opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  /* meteors */
  const meteors = [];
  {
    const mTex = canvasTex(128, 8, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.75, 'rgba(190,235,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0.95)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 0.07),
        new THREE.MeshBasicMaterial({
          map: mTex, transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        }));
      m.userData.v = new THREE.Vector3(-rand(26, 44), -rand(6, 14), -rand(2, 8));
      m.userData.reset = () => {
        m.position.set(rand(30, 90), rand(10, 45), rand(-240, 10));
        m.material.opacity = 0;
      };
      m.userData.reset();
      m.lookAt(m.position.clone().add(m.userData.v));
      scene.add(m); meteors.push(m);
    }
  }

  /* ------------------------------------------------------------
     worlds
     ------------------------------------------------------------ */
  const EC = new THREE.Vector3(-14, 2, -30);      // Earth
  const ST = new THREE.Vector3(11, -1, -86);      // Station
  const NP = new THREE.Vector3(-6, -2, -152);     // Neptune
  const SU = new THREE.Vector3(0, 0, -235);       // Sun

  /* Earth */
  const earth = new THREE.Group();
  earth.position.copy(EC);
  const earthBall = new THREE.Mesh(
    new THREE.SphereGeometry(9, 72, 72),
    new THREE.MeshPhongMaterial({
      map: tex('earth_day.jpg'),
      normalMap: tex('earth_normal.jpg', false),
      normalScale: new THREE.Vector2(0.85, 0.85),
      specularMap: tex('earth_specular.jpg', false),
      specular: new THREE.Color(0x2f4a66), shininess: 16,
    }));
  earth.add(earthBall);
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(9.13, 64, 64),
    new THREE.MeshLambertMaterial({
      map: tex('earth_clouds.png'), transparent: true,
      opacity: 0.5, depthWrite: false,
    }));
  earth.add(clouds);
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(10.1, 48, 48),
    new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: new THREE.Color(0x4fa8e8) } },
      vertexShader: `
        varying float vI;
        void main() {
          vec3 n = normalize(normalMatrix * normal);
          vI = pow(0.62 - dot(n, vec3(0.0, 0.0, 1.0)), 3.2);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 glowColor; varying float vI;
        void main() { gl_FragColor = vec4(glowColor, 1.0) * vI; }`,
      side: THREE.BackSide, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false,
    }));
  earth.add(atmo);
  scene.add(earth);

  /* Moon */
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 40, 40),
    new THREE.MeshStandardMaterial({ map: tex('moon.jpg'), roughness: 1 }));
  moon.position.set(EC.x + 13, EC.y + 6, EC.z - 8);
  scene.add(moon);

  /* Mars — a deliberate flyby on the way to the station */
  const MARS = new THREE.Vector3(12, 5, -66);
  const mars = new THREE.Group();
  mars.position.copy(MARS);
  const marsBall = new THREE.Mesh(
    new THREE.SphereGeometry(4, 56, 56),
    new THREE.MeshStandardMaterial({ map: marsTex, roughness: 0.95 }));
  mars.add(marsBall);
  const marsAtmo = atmo.clone();
  marsAtmo.material = atmo.material.clone();
  marsAtmo.material.uniforms = { glowColor: { value: new THREE.Color(0xd8794a) } };
  marsAtmo.scale.setScalar(4 * 1.12 / 10.1);
  mars.add(marsAtmo);
  /* Phobos & Deimos */
  const marsMoons = [];
  [[0, 6.2, 0.34], [Math.PI, 8.4, 0.24]].forEach(([a0, r, s]) => {
    const mm = new THREE.Mesh(
      new THREE.IcosahedronGeometry(s, 1),
      new THREE.MeshStandardMaterial({ color: 0x7a6a5c, roughness: 1, flatShading: true }));
    mars.add(mm);
    marsMoons.push({ mesh: mm, a: a0, r, sp: 0.4 / s });
  });
  scene.add(mars);

  /* Jupiter */
  const jupiter = new THREE.Mesh(
    new THREE.SphereGeometry(6, 56, 56),
    new THREE.MeshStandardMaterial({ map: jupiterTex, roughness: 0.9 }));
  jupiter.position.set(36, -7, -128);
  scene.add(jupiter);

  /* Saturn */
  const saturn = new THREE.Group();
  saturn.position.set(-32, -13, -92);
  saturn.add(new THREE.Mesh(
    new THREE.SphereGeometry(5, 56, 56),
    new THREE.MeshStandardMaterial({ map: saturnTex, roughness: 0.9 })));
  const satRing = radialRing(6.4, 10.2, ringStripTex, { opacity: 0.9 });
  satRing.rotation.x = -Math.PI / 2 + 0.42;
  satRing.rotation.z = 0.15;
  saturn.add(satRing);
  saturn.rotation.z = 0.12;
  scene.add(saturn);

  /* Uranus (background flavor) */
  const uranus = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 40, 40),
    new THREE.MeshStandardMaterial({ map: uranusTex, roughness: 0.9 }));
  uranus.position.set(-42, 12, -196);
  scene.add(uranus);

  /* Neptune — the skills/projects world */
  const neptune = new THREE.Group();
  neptune.position.copy(NP);
  neptune.add(new THREE.Mesh(
    new THREE.SphereGeometry(11, 72, 72),
    new THREE.MeshStandardMaterial({ map: neptuneTex, roughness: 0.85 })));
  const nepAtmo = atmo.clone();
  nepAtmo.material = atmo.material.clone();
  nepAtmo.material.uniforms = { glowColor: { value: new THREE.Color(0x59d8ff) } };
  nepAtmo.scale.setScalar(11 * 1.11 / 10.1);
  neptune.add(nepAtmo);

  const ringGroup = new THREE.Group();
  ringGroup.rotation.set(-Math.PI / 2 + 0.38, 0, 0.14);
  const glowRingCore = radialRing(13.8, 15.4, glowStripTex, {
    blending: THREE.AdditiveBlending, opacity: 0.95, color: 0x8feaff,
  });
  const glowRingWide = radialRing(12.8, 21.5, glowStripTex, {
    blending: THREE.AdditiveBlending, opacity: 0.22, color: 0x59c8ff,
  });
  ringGroup.add(glowRingCore, glowRingWide);
  {
    const N = 1700, geo = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(13, 21.5);
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = Math.sin(a) * r;
      p[i * 3 + 2] = rand(-0.5, 0.5);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    ringGroup.add(new THREE.Points(geo, new THREE.PointsMaterial({
      map: dotTex, color: 0x9feaff, size: 0.22, transparent: true,
      opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }
  neptune.add(ringGroup);
  scene.add(neptune);

  /* Sun */
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(15, 64, 64),
    new THREE.MeshBasicMaterial({ map: sunTex, fog: false }));
  sun.position.copy(SU);
  scene.add(sun);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coronaTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, opacity: 0.9,
  }));
  corona.position.copy(SU);
  corona.scale.setScalar(48);
  scene.add(corona);

  /* asteroids */
  const asteroids = (() => {
    const N = 230;
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x57534d, roughness: 1, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, mat, N);
    const dummy = new THREE.Object3D();
    const spins = [];
    for (let i = 0; i < N; i++) {
      let x, y, z;
      const zone = Math.random();
      if (zone < 0.4) {           // work corridor belt
        x = rand(-26, 28); y = rand(-13, 13); z = rand(-58, -112);
        if (Math.abs(x) < 6 && Math.abs(y) < 5) x += Math.sign(x || 1) * 9;
      } else if (zone < 0.75) {   // Neptune ring debris
        const a = Math.random() * Math.PI * 2, r = rand(24, 40);
        x = NP.x + Math.cos(a) * r; z = NP.z + Math.sin(a) * r * 0.6; y = NP.y + rand(-7, 7);
      } else {                    // scattered
        x = rand(-60, 60); y = rand(-30, 30); z = rand(10, -230);
        if (Math.abs(x) < 8 && Math.abs(y) < 6) y += 12;
      }
      dummy.position.set(x, y, z);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      dummy.scale.setScalar(rand(0.18, 1.1));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      spins.push({ i, rx: rand(-0.3, 0.3), ry: rand(-0.3, 0.3), m: dummy.matrix.clone() });
    }
    scene.add(inst);
    return { inst, spins, dummy };
  })();

  /* ------------------------------------------------------------
     space station (work section)
     ------------------------------------------------------------ */
  const station = new THREE.Group();
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9c2cf, metalness: 0.75, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x39404e, metalness: 0.6, roughness: 0.5 });
    const truss = new THREE.Mesh(new THREE.BoxGeometry(16, 0.42, 0.42), metal);
    station.add(truss);
    for (let i = -1; i <= 1; i++) {
      const mod = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 3.4, 20), metal);
      mod.rotation.x = Math.PI / 2;
      mod.position.set(i * 2.3, 0, 0.6);
      station.add(mod);
    }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 20), dark);
    station.add(hub);
    const panelMat = new THREE.MeshStandardMaterial({
      map: panelTex, side: THREE.DoubleSide,
      metalness: 0.55, roughness: 0.42,
      emissive: 0x553a08, emissiveIntensity: 0.35,
    });
    [-6.4, -4.1, 4.1, 6.4].forEach(x => {
      [1, -1].forEach(s => {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 5.6), panelMat);
        panel.position.set(x, s * 3.25, 0);
        station.add(panel);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), dark);
        arm.position.set(x, s * 0.5, 0);
        station.add(arm);
      });
    });
    [1.2, -1.2].forEach(x => {
      const rad = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6),
        new THREE.MeshStandardMaterial({ color: 0xe8ecf2, side: THREE.DoubleSide, roughness: 0.7 }));
      rad.position.set(x, 0, -1.4);
      rad.rotation.y = 0.5;
      station.add(rad);
    });
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, 1.2), metal);
    dish.position.set(0, 1.2, 0.4);
    dish.rotation.x = -0.8;
    station.add(dish);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff4455 }));
    beacon.position.set(8, 0.35, 0);
    station.add(beacon);
    station.userData.beacon = beacon;
    station.position.copy(ST);
    station.rotation.set(0.12, -0.5, -0.07);
    scene.add(station);
  }

  /* ------------------------------------------------------------
     the rocket
     ------------------------------------------------------------ */
  const rocket = new THREE.Group();
  {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe8ecf1, metalness: 0.25, roughness: 0.38 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2230, metalness: 0.55, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.63, 3.1, 28), bodyMat);
    rocket.add(body);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.55, 1.15, 28), darkMat);
    nose.position.y = 2.12;
    rocket.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.565, 0.565, 0.16, 28), darkMat);
    band.position.y = 1.1;
    rocket.add(band);
    const decal = canvasTex(128, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#10141f';
      g.font = '600 44px "IBM Plex Mono", monospace';
      g.textAlign = 'center';
      g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2);
      g.fillText('JA-01', 0, 14);
      g.restore();
      g.fillStyle = '#62d9f7'; g.fillRect(20, h - 30, w - 40, 7);
    });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 1.5),
      new THREE.MeshBasicMaterial({ map: decal, transparent: true }));
    label.position.set(0, 0.15, 0.581);
    rocket.add(label);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.62), darkMat);
      fin.position.set(Math.cos(a) * 0.72, -1.25, Math.sin(a) * 0.72);
      fin.rotation.y = -a;
      fin.rotation.x = 0.16;
      rocket.add(fin);
    }
    [1, -1].forEach(s => {
      const boost = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.7, 18), bodyMat);
      boost.position.set(s * 0.78, -0.85, 0);
      rocket.add(boost);
      const bTip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.2, 0.45, 18), darkMat);
      bTip.position.set(s * 0.78, 0.22, 0);
      rocket.add(bTip);
    });
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.47, 0.55, 24, 1, true), darkMat);
    bell.position.y = -1.8;
    rocket.add(bell);

    /* exhaust */
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.4, 2.6, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x9fe8ff, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      }));
    flameOuter.rotation.x = Math.PI;
    flameOuter.position.y = -3.2;
    rocket.add(flameOuter);
    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.7, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
    flameInner.rotation.x = Math.PI;
    flameInner.position.y = -2.85;
    rocket.add(flameInner);
    const exhaustLight = new THREE.PointLight(0x7fdcff, 2.2, 14, 1.8);
    exhaustLight.position.y = -2.6;
    rocket.add(exhaustLight);
    rocket.userData = { flameOuter, flameInner, exhaustLight };
    rocket.scale.setScalar(0.62);
    scene.add(rocket);
  }

  /* exhaust particle puffs */
  const puffs = (() => {
    const N = 42;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      map: dotTex, color: 0x8fe4ff, size: 0.5, transparent: true,
      opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    scene.add(pts);
    const items = Array.from({ length: N }, () => ({
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: Math.random(),
    }));
    return { pts, items };
  })();

  /* ------------------------------------------------------------
     SUPERNOVA — the sun erupts when you arrive at the contact zone.
     Shockwave ring + colored confetti debris + sustained solar flares.
     ------------------------------------------------------------ */
  const fx = { shake: 0 };
  const burst = (() => {
    const group = new THREE.Group();

    /* colored confetti debris */
    const N = 64;
    const colors = [0xff5c5c, 0xffd75c, 0x8de06a, 0x62d9f7, 0xf75c8d, 0xffffff, 0xffa53c];
    const debris = [];
    for (let i = 0; i < N; i++) {
      const s = rand(0.14, 0.34);
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 0, fog: false }));
      group.add(m);
      debris.push({ m, vel: new THREE.Vector3(), spin: V3(rand(-4, 4), rand(-4, 4), rand(-4, 4)), life: 0 });
    }

    /* expanding shockwave ring */
    const shock = radialRing(0.6, 1.0, glowStripTex, { blending: THREE.AdditiveBlending, opacity: 0, color: 0xfff0c8 });
    shock.position.copy(SU);
    group.add(shock);
    let shockLife = 0;

    /* sustained solar-flare sparks streaming off the surface */
    const F = 260, fgeo = new THREE.BufferGeometry();
    const fpos = new Float32Array(F * 3);
    const flares = [];
    for (let i = 0; i < F; i++) {
      flares.push({ dir: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), r: 15, sp: rand(6, 16), life: rand(0, 1) });
    }
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    const flareField = new THREE.Points(fgeo, new THREE.PointsMaterial({
      map: dotTex, color: 0xffd27a, size: 0.7, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    scene.add(flareField);

    scene.add(group);
    let armed = true;

    function fireConfetti() {
      debris.forEach(it => {
        it.life = rand(3.2, 5.4);
        it.m.position.copy(SU).add(V3(rand(-5, 5), rand(-5, 5), rand(10, 18)));
        it.vel.set(rand(-9, 9), rand(-7, 9), rand(5, 16));
        it.m.material.opacity = 1;
      });
    }
    function fireShock() { shockLife = 1.4; }

    let flareTimer = 0;

    function update(dt, p, t) {
      /* trigger on arrival, re-arm after leaving */
      if (p > 0.865 && armed) { armed = false; fireConfetti(); fireShock(); fx.shake = 1.3; }
      if (p < 0.7) armed = true;

      const inZone = THREE.MathUtils.smoothstep(p, 0.83, 0.9);

      /* re-pulse the shockwave while lingering at the sun */
      if (p > 0.86) { flareTimer -= dt; if (flareTimer <= 0) { fireShock(); flareTimer = 1.9; } }

      /* shockwave ring */
      if (shockLife > 0) {
        shockLife -= dt;
        const age = 1 - shockLife / 1.4;
        const r = 15 + age * 62;
        shock.scale.setScalar(r);
        shock.material.opacity = (1 - age) * 0.8 * Math.max(inZone, 0.25);
        shock.lookAt(camera.position);
      } else {
        shock.material.opacity = 0;
      }

      /* confetti */
      debris.forEach(it => {
        if (it.life <= 0) { it.m.material.opacity = 0; return; }
        it.life -= dt;
        it.vel.multiplyScalar(1 - dt * 0.5);
        it.vel.y -= dt * 0.5;
        it.m.position.addScaledVector(it.vel, dt);
        it.m.rotation.x += it.spin.x * dt;
        it.m.rotation.y += it.spin.y * dt;
        it.m.material.opacity = Math.min(1, it.life);
      });

      /* solar flares erupting from the surface */
      flareField.material.opacity = inZone * 0.9;
      if (inZone > 0.05) {
        for (let i = 0; i < F; i++) {
          const fl = flares[i];
          fl.life -= dt * 0.7;
          if (fl.life <= 0) { fl.life = 1; fl.r = 15; fl.dir.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); }
          fl.r += fl.sp * dt;
          fpos[i * 3] = SU.x + fl.dir.x * fl.r;
          fpos[i * 3 + 1] = SU.y + fl.dir.y * fl.r;
          fpos[i * 3 + 2] = SU.z + fl.dir.z * fl.r;
        }
        fgeo.attributes.position.needsUpdate = true;
      }
    }
    return { update };
  })();

  /* ------------------------------------------------------------
     COMBUSTION — after the supernova the star burns out: the surface
     cracks with lava, chars to ember, breaks into molten chunks that
     drift out and cool, and the core collapses. Driven by scroll
     (combust = 0→1 over p 0.9→1.0) so it's deterministic and reverses.
     ------------------------------------------------------------ */
  const combustion = (() => {
    const smooth = THREE.MathUtils.smoothstep;
    const lerp = THREE.MathUtils.lerp;

    /* glowing lava-crack shell that fractures the surface */
    const crackTex = canvasTex(512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        let x = rand(0, w), y = rand(0, h);
        const branches = 4 + (Math.random() * 5 | 0);
        g.strokeStyle = Math.random() > 0.5 ? 'rgba(255,180,40,0.9)' : 'rgba(255,90,20,0.85)';
        g.lineWidth = rand(1, 3.5);
        g.beginPath(); g.moveTo(x, y);
        for (let b = 0; b < branches; b++) {
          x += rand(-34, 34); y += rand(-22, 22);
          g.lineTo(x, y);
        }
        g.stroke();
      }
    });
    const cracks = new THREE.Mesh(
      new THREE.SphereGeometry(15.25, 64, 64),
      new THREE.MeshBasicMaterial({
        map: crackTex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
    cracks.position.copy(SU);
    scene.add(cracks);

    /* molten chunks that break off and cool */
    const N = 34;
    const cgeo = new THREE.IcosahedronGeometry(1, 0);
    const chunks = [];
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(cgeo, new THREE.MeshBasicMaterial({
        color: 0xffcf66, transparent: true, opacity: 0, fog: false, flatShading: true,
      }));
      m.scale.setScalar(rand(0.7, 2.6));
      const dir = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      chunks.push({ m, dir, spread: rand(10, 30), rot: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)) });
      scene.add(m);
    }

    const white = new THREE.Color(0xfff2c4);
    const orange = new THREE.Color(0xff6a1e);
    const char = new THREE.Color(0x1a0a06);
    const tmp = new THREE.Color();

    let scaleMul = 1;
    function update(dt, p, t, flashBase) {
      const c = smooth(p, 0.9, 1.0);   // combustion amount

      /* surface tint: full sun → ember → charred */
      if (c < 0.5) tmp.copy(white).lerp(orange, c / 0.5);
      else tmp.copy(orange).lerp(char, (c - 0.5) / 0.5);
      sun.material.color.copy(c > 0 ? tmp : white);

      /* lava cracks flare up, then settle to a faint smoldering ember glow */
      cracks.material.opacity = Math.max(
        Math.sin(THREE.MathUtils.clamp(c * 1.25, 0, 1) * Math.PI) * 0.95,
        c * 0.16 * (0.7 + Math.sin(t * 3) * 0.3),   // dying-ember flicker
      );
      cracks.material.color.copy(orange).lerp(char, c * 0.5);
      cracks.rotation.y = t * 0.02;

      /* molten chunks: drift out along fixed dirs (reversible), cool + fade */
      const appear = smooth(c, 0.04, 0.16);
      const die = smooth(c, 0.8, 1.0);
      chunks.forEach(ck => {
        const d = 15 + c * ck.spread;
        ck.m.position.set(SU.x + ck.dir.x * d, SU.y + ck.dir.y * d, SU.z + ck.dir.z * d);
        ck.m.rotation.x = t * ck.rot.x; ck.m.rotation.y = t * ck.rot.y;
        if (c < 0.5) tmp.copy(white).lerp(orange, c / 0.5);
        else tmp.copy(orange).lerp(char, (c - 0.5) / 0.5);
        ck.m.material.color.copy(tmp);
        ck.m.material.opacity = appear * (1 - die * 0.85);
      });

      /* core: brief expansion then collapse inward */
      const puff = Math.sin(THREE.MathUtils.clamp(c * 1.7, 0, 1) * Math.PI) * 0.3;
      scaleMul = Math.max(0.4, 1 + flashBase * 0.16 + puff - c * 0.55);
      return c;
    }
    return { update, get scale() { return scaleMul; } };
  })();

  /* ------------------------------------------------------------
     floating section titles
     ------------------------------------------------------------ */
  const titles = [];
  document.fonts.ready.then(() => {
    const mk = (txt, pos, h, from, to, opts) => {
      const sp = textSprite(txt, opts);
      sp.position.copy(pos);
      sp.scale.multiplyScalar(h);
      sp.userData.win = [from, to];
      scene.add(sp);
      titles.push(sp);
    };
    mk('ABOUT ME', new THREE.Vector3(-9, 15, -36), 4.2, 0.08, 0.33);
    mk('WORK LOG', new THREE.Vector3(5, 7.5, -79), 3.2, 0.27, 0.56);
    mk('PROJECTS', new THREE.Vector3(-4, 5, -164), 5.2, 0.60, 0.88);
    mk('CONTACT', new THREE.Vector3(0, 19, -233), 4.6, 0.80, 1.1, { chroma: true, glow: 'rgba(255,190,120,0.8)' });
  });

  /* ------------------------------------------------------------
     camera flight path
     ------------------------------------------------------------ */
  const KEYS = [
    { p: 0.00, pos: V3(0, 1.5, 8),      look: V3(0, 2, -40) },
    { p: 0.10, pos: V3(-0.5, 2, 1),     look: V3(-10, 2, -34) },
    { p: 0.21, pos: V3(-3.2, 2.6, -13), look: V3(-21, 2.5, -31) },
    { p: 0.31, pos: V3(-7, 1, -37),     look: V3(3, -0.5, -68) },
    { p: 0.42, pos: V3(2.6, 0.4, -73),  look: V3(15.5, -1.2, -88) },
    { p: 0.52, pos: V3(-1, -0.5, -96),  look: V3(-4, 0, -152) },
    { p: 0.62, pos: V3(3.5, 0.5, -114), look: V3(-8, -1, -150) },
    { p: 0.70, pos: V3(14, 3, -134),    look: NP.clone() },
    { p: 0.77, pos: V3(26, 3.5, -160),  look: NP.clone() },
    { p: 0.84, pos: V3(12, 2, -180),    look: V3(0, 1, -235) },
    { p: 0.90, pos: V3(2, 0.6, -196),   look: V3(0, 0.5, -235) },
    { p: 1.00, pos: V3(4.4, 0.2, -209), look: V3(-7, 0, -236) },
  ];

  /* portrait phones: keep more distance so planets and the sun frame
     inside the narrow horizontal field of view */
  const portrait = innerHeight > innerWidth * 1.15;
  if (portrait) {
    KEYS[8].pos.set(30, 4, -170);       // projects orbit viewed from farther out
    KEYS[9].pos.set(10, 2, -184);
    KEYS[10].pos.set(1, 0.5, -191);     // final approach stops short of the sun
    KEYS[11].pos.set(2.5, 0.3, -196);
    KEYS[11].look.set(-3, 0, -236);
  }

  const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.pos), false, 'centripetal', 0.4);
  const lookCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.look), false, 'centripetal', 0.4);

  function curveT(p) {
    p = THREE.MathUtils.clamp(p, 0, 1);
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    const t = (p - KEYS[i].p) / (KEYS[i + 1].p - KEYS[i].p);
    return (i + THREE.MathUtils.clamp(t, 0, 1)) / (KEYS.length - 1);
  }
  const camPos = (p, out) => posCurve.getPoint(curveT(p), out);
  const camLook = (p, out) => lookCurve.getPoint(curveT(p), out);

  /* ------------------------------------------------------------
     sections & HUD
     ------------------------------------------------------------ */
  const SECTIONS = [
    { id: 'hero',     name: 'HOME',     from: -1,    to: 0.055 },
    { id: 'about',    name: 'ABOUT',    from: 0.145, to: 0.295 },
    { id: 'work',     name: 'WORK',     from: 0.355, to: 0.505 },
    { id: 'skills',   name: 'SKILLS',   from: 0.545, to: 0.685 },
    { id: 'projects', name: 'PROJECTS', from: 0.705, to: 0.845 },
    { id: 'contact',  name: 'CONTACT',  from: 0.875, to: 2 },
  ];
  const stageEls = SECTIONS.map(s => document.getElementById(s.id));
  const navLinks = [...document.querySelectorAll('.site-nav a')];
  const nodes = [...document.querySelectorAll('.node')];
  const tAlt = document.getElementById('tAlt');
  const tVel = document.getElementById('tVel');
  const tSec = document.getElementById('tSec');
  const flashEl = document.getElementById('flash');

  /* skill card 3D anchors — a corridor of checkpoints on approach to Neptune */
  const skillAnchors = [
    V3(-6, 4, -121),    V3(6.5, -3, -125),  V3(-9, -4.5, -130),
    V3(7.5, 4.5, -134), V3(-4.5, 6, -138),  V3(5, -5.5, -142),
  ];
  if (portrait) skillAnchors.forEach(a => { a.x *= 0.55; });

  /* project cards orbit Neptune's ring plane */
  const projOrbit = D.projects.map((p, i) => ({
    angle: (i / D.projects.length) * Math.PI * 2,
    r: portrait ? 11.5 : 17.2,
    y: (i % 2 ? -1 : 1) * (1.1 + (i % 3) * 0.8),
  }));

  /* ------------------------------------------------------------
     scroll state
     ------------------------------------------------------------ */
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  let targetP = 0, smoothP = 0, velP = 0;
  const readScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    targetP = max > 0 ? scrollY / max : 0;
  };
  addEventListener('scroll', readScroll, { passive: true });
  readScroll();

  /* eased programmatic scroll for nav */
  let navAnim = null;
  function goTo(p) {
    const max = document.documentElement.scrollHeight - innerHeight;
    const from = scrollY, to = p * max, t0 = performance.now();
    const dur = Math.min(2400, 500 + Math.abs(to - from) * 0.35);
    cancelAnimationFrame(navAnim);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      scrollTo(0, from + (to - from) * e);
      if (t < 1) navAnim = requestAnimationFrame(step);
    };
    navAnim = requestAnimationFrame(step);
  }
  document.querySelectorAll('[data-goto]').forEach(a => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      goTo(parseFloat(a.dataset.goto));
    });
  });

  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth - 0.5) * 2;
    mouse.y = (e.clientY / innerHeight - 0.5) * 2;
  });

  /* ------------------------------------------------------------
     per-frame card projection
     ------------------------------------------------------------ */
  const skillEls = [...document.querySelectorAll('.skill-card')];
  const projEls = [...document.querySelectorAll('.proj-card')];
  const pv = new THREE.Vector3();

  function projectCard(elm, world, fadeNear = 5, fadeFar = 46) {
    pv.copy(world).project(camera);
    const behind = pv.z > 1;
    const dist = camera.position.distanceTo(world);
    if (behind || dist > fadeFar + 14) { elm.style.opacity = 0; elm.style.visibility = 'hidden'; return 0; }
    let x = (pv.x * 0.5 + 0.5) * innerWidth;
    let y = (-pv.y * 0.5 + 0.5) * innerHeight;
    const scale = THREE.MathUtils.clamp(19 / dist, 0.42, 1.25);
    let op = 1;
    if (dist < fadeNear) op = Math.max(0, (dist - 2) / (fadeNear - 2));
    if (dist > fadeFar) op = Math.max(0, 1 - (dist - fadeFar) / 14);
    /* keep the whole card on-screen — critical on narrow portrait phones
       where the horizontal FOV is tight and cards otherwise clip off-edge */
    const halfW = (elm.offsetWidth * scale) / 2 + 8;
    const halfH = (elm.offsetHeight * scale) / 2 + 8;
    x = THREE.MathUtils.clamp(x, halfW, innerWidth - halfW);
    y = THREE.MathUtils.clamp(y, halfH + 56, innerHeight - halfH);
    const tilt = THREE.MathUtils.clamp((pv.x) * -9, -14, 14);
    elm.style.visibility = 'visible';
    elm.style.opacity = op.toFixed(2);
    elm.style.zIndex = Math.round(1000 - dist * 4);
    elm.style.transform =
      `translate(${(x - elm.offsetWidth / 2).toFixed(1)}px, ${(y - elm.offsetHeight / 2).toFixed(1)}px) ` +
      `scale(${scale.toFixed(3)}) perspective(700px) rotateY(${tilt.toFixed(1)}deg)`;
    return op;
  }

  /* ------------------------------------------------------------
     main loop
     ------------------------------------------------------------ */
  const clock = new THREE.Clock();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
  const qFlight = new THREE.Quaternion(), qUp = new THREE.Quaternion();
  const yAxis = V3(0, 1, 0);
  let lastSec = -1;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    /* smooth progress */
    const prev = smoothP;
    smoothP += (targetP - smoothP) * Math.min(1, dt * 4.5);
    velP = (smoothP - prev) / Math.max(dt, 0.001);

    /* camera */
    camPos(smoothP, tmpA);
    camLook(smoothP, tmpB);
    camera.position.copy(tmpA);
    camera.position.x += mouse.x * 0.7;
    camera.position.y += -mouse.y * 0.45 + Math.sin(t * 0.5) * 0.12;
    camera.lookAt(tmpB);

    /* supernova camera shake */
    if (fx.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * fx.shake * 0.55;
      camera.position.y += (Math.random() - 0.5) * fx.shake * 0.55;
      camera.rotation.z += (Math.random() - 0.5) * fx.shake * 0.012;
      fx.shake = Math.max(0, fx.shake - dt * 0.9);
    }

    /* rocket: hero hover → flight along path ahead of camera */
    const w = THREE.MathUtils.smoothstep(smoothP, 0.012, 0.07);
    camPos(Math.min(smoothP + 0.045, 1.02), tmpC);
    const flightPos = tmpC.clone().lerp(tmpB, 0.22);
    flightPos.y -= 0.9 + (smoothP > 0.7 && smoothP < 0.86 ? 1.4 : 0);
    flightPos.x += Math.sin(t * 0.7) * 0.25;
    // hero pose: fixed in front of the start of the path
    camPos(0, tmpA);
    const heroPos = V3(tmpA.x + 0.1, tmpA.y - 2.0, tmpA.z - 10.5);
    heroPos.y += Math.sin(t * 1.1) * 0.14;
    rocket.position.lerpVectors(heroPos, flightPos, w);

    /* orientation: vertical at hero, tangent in flight */
    camPos(Math.min(smoothP + 0.052, 1.03), tmpA);
    const dir = tmpA.sub(rocket.position);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    qFlight.setFromUnitVectors(yAxis, dir);
    qUp.identity();
    rocket.quaternion.slerpQuaternions(qUp, qFlight, w);
    rocket.rotateY(Math.sin(t * 0.4) * 0.35);

    /* exhaust intensity — capped so a fast scroll flick can't bloom-wash the screen */
    const thrust = THREE.MathUtils.clamp(Math.abs(velP) * 7, 0, 0.85);
    const flick = 1 + Math.sin(t * 42) * 0.16 + Math.sin(t * 17.3) * 0.1;
    const fl = rocket.userData;
    const base = 0.42 + thrust * 0.7;
    fl.flameOuter.scale.set(1, base * flick, 1);
    fl.flameInner.scale.set(1, (0.5 + thrust * 0.8) * flick, 1);
    fl.flameOuter.material.opacity = 0.3 + thrust * 0.28;
    fl.flameInner.material.opacity = 0.5 + thrust * 0.22;
    fl.exhaustLight.intensity = 1.0 + thrust * 1.4;

    /* exhaust puffs */
    {
      const nozzle = rocket.localToWorld(V3(0, -2.1, 0));
      const down = V3(0, -1, 0).applyQuaternion(rocket.quaternion);
      const posAttr = puffs.pts.geometry.attributes.position;
      puffs.items.forEach((it, i) => {
        it.life -= dt * (1.4 + thrust);
        if (it.life <= 0) {
          it.life = rand(0.5, 1);
          it.pos.copy(nozzle).addScaledVector(down, rand(0, 0.5));
          it.vel.copy(down).multiplyScalar(rand(3, 6 + thrust * 8))
            .add(V3(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8)));
        }
        it.pos.addScaledVector(it.vel, dt);
        posAttr.setXYZ(i, it.pos.x, it.pos.y, it.pos.z);
      });
      posAttr.needsUpdate = true;
      puffs.pts.material.opacity = 0.25 + thrust * 0.55;
    }

    /* worlds */
    earthBall.rotation.y = t * 0.05;
    clouds.rotation.y = t * 0.068;
    moon.rotation.y = t * 0.02;
    marsBall.rotation.y = t * 0.05;
    marsMoons.forEach(mm => {
      mm.a += dt * mm.sp;
      mm.mesh.position.set(Math.cos(mm.a) * mm.r, Math.sin(mm.a) * 1.5, Math.sin(mm.a) * mm.r);
    });
    jupiter.rotation.y = t * 0.07;
    saturn.children[0].rotation.y = t * 0.06;
    neptune.children[0].rotation.y = t * 0.05;
    ringGroup.rotation.z += dt * 0.02;
    sun.rotation.y = t * 0.014;
    const sunNear = THREE.MathUtils.smoothstep(smoothP, 0.72, 0.88);
    /* corona swells on approach, then dies as the core collapses */
    const cbFade = THREE.MathUtils.smoothstep(smoothP, 0.9, 1.0);
    corona.material.opacity = ((0.28 + sunNear * 0.55) + Math.sin(t * 2.2) * 0.08) * (1 - cbFade * 0.92);
    corona.scale.setScalar((48 + sunNear * 26) * (1 - cbFade * 0.55));

    /* floating titles fade in near their section */
    for (const sp of titles) {
      const [a, b] = sp.userData.win;
      const mid = (a + b) / 2, half = (b - a) / 2;
      const d = Math.abs(smoothP - mid) / half;
      sp.material.opacity = THREE.MathUtils.clamp(1.15 - d * 1.15, 0, 1);
    }
    station.rotation.y += dt * 0.03;
    station.userData.beacon.material.color.setHex(
      Math.sin(t * 4) > 0.4 ? 0xff5566 : 0x551118);

    /* asteroid tumble (subset per frame) */
    {
      const { inst, spins, dummy } = asteroids;
      const start = (Math.floor(t * 60) * 8) % spins.length;
      for (let k = 0; k < 8; k++) {
        const s = spins[(start + k) % spins.length];
        dummy.matrix.copy(s.m);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        dummy.rotation.x += s.rx * t; dummy.rotation.y += s.ry * t;
        dummy.updateMatrix();
        inst.setMatrixAt(s.i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }

    /* meteors */
    meteors.forEach(m => {
      m.position.addScaledVector(m.userData.v, dt);
      m.material.opacity = Math.min(0.8, m.material.opacity + dt * 0.5);
      if (m.position.x < -120 || m.position.y < -70) m.userData.reset();
    });

    /* sections */
    let sec = 0;
    SECTIONS.forEach((s, i) => {
      const live = smoothP >= s.from && smoothP <= s.to;
      stageEls[i].classList.toggle('live', live);
      if (live) sec = i;
    });
    if (sec !== lastSec) {
      lastSec = sec;
      navLinks.forEach(a => a.classList.toggle('active', +a.dataset.sec === sec));
      nodes.forEach((n, i) => n.classList.toggle('on', i <= sec));
      tSec.textContent = `SEC // ${SECTIONS[sec].name}`;
    }

    /* telemetry */
    tAlt.textContent = `ALT +${(102 + smoothP * 342).toFixed(1)} KM`;
    tVel.textContent = `VEL ${Math.round(Math.abs(velP) * 620)} M/S`;

    /* sun flash + supernova burst + burn-out on final approach */
    const f = Math.exp(-Math.pow((smoothP - 0.862) / 0.014, 2));
    burst.update(dt, smoothP, t);
    const combust = combustion.update(dt, smoothP, t, f);
    sun.scale.setScalar(combustion.scale);
    /* second flash as the star ignites its collapse */
    const ignite = Math.sin(THREE.MathUtils.clamp(combust * 3, 0, 1) * Math.PI) * 0.5;
    flashEl.style.opacity = Math.max(f * 0.92, ignite).toFixed(2);

    /* floating cards */
    if (stageEls[3].classList.contains('live')) {
      skillEls.forEach((elm, i) => projectCard(elm, skillAnchors[i], 5, 40));
    }
    if (stageEls[4].classList.contains('live')) {
      projEls.forEach((elm, i) => {
        const o = projOrbit[i];
        o.angle += dt * 0.04;
        tmpA.set(Math.cos(o.angle) * o.r, Math.sin(o.angle) * o.r, o.y);
        neptune.updateMatrixWorld();
        ringGroup.localToWorld(tmpA);
        projectCard(elm, tmpA, 6, 60);
      });
    }

    composer.render();
  }
  animate();

  /* resize */
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    readScroll();
  });
}
