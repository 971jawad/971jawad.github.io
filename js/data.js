/* Content for the flight portfolio.
   Mirrors backend/api seed data — if API_BASE is set and reachable,
   main.js swaps this static copy for the live API payload. */

/* Watchdog: if the ES-module flight engine never boots (ancient browser,
   no import-map support, CDN blocked), fall back to the stacked layout
   instead of hanging on the loader. */
setTimeout(function () {
  if (!window.__flightBooted) {
    document.body.classList.add('no3d');
    var l = document.getElementById('loader');
    if (l) l.classList.add('done');
  }
}, 7000);

window.PORTFOLIO = {

  // Optional Django API origin, e.g. "http://127.0.0.1:8000".
  // Leave null on GitHub Pages — the site runs fully static.
  API_BASE: null,

  profile: {
    name: 'Jawad Ahmed',
    email: '971jawadahmed@gmail.com',
    github: 'https://github.com/971jawad',
    role: 'SOFTWARE ENGINEER — DJANGO · THREE.JS · FULL-STACK',
  },

  missions: [
    {
      slug: 'opsdesk',
      tab: 'OPSDESK',
      title: 'Creator & Lead Engineer @',
      org: 'OpsDesk',
      url: 'https://github.com/971jawad/opsdesk',
      period: '2026 — DJANGO · DRF · CELERY · DOCKER',
      summary: 'An AI back-office copilot that drafts replies, reconciles invoices, and files tickets — with every AI action typed, logged, and human-approved.',
      highlights: [
        'Designed a typed tool-call layer: the model can only invoke audited, permission-scoped actions — no free-form side effects',
        'MockAIClient offline mode — the full demo runs with zero API keys, and CI exercises it on every push',
        '43 tests across services, serializers, and Celery tasks; Dockerized with a one-command bootstrap',
        'seed_demo command builds a realistic org: tickets, invoices, and a human approval queue',
      ],
    },
    {
      slug: 'ledgerlens',
      tab: 'LEDGERLENS',
      title: 'Creator @',
      org: 'LedgerLens',
      url: 'https://github.com/971jawad/ledgerlens',
      period: '2026 — DJANGO · CELERY · POSTGRES',
      summary: 'Invoice & contract intelligence: hardened uploads, field extraction with confidence scores, validation flags, and a guarded approval workflow.',
      highlights: [
        'Hardened upload pipeline — content-type sniffing, size caps, and quarantine before anything touches the extractor',
        'Per-field confidence scores route low-certainty extractions to a human review queue instead of silently passing',
        'Validation flags catch total mismatches, duplicate invoices, and date anomalies before approval',
        '48 tests over the extraction, validation, and approval state machine',
      ],
    },
    {
      slug: 'tidebound',
      tab: 'TIDEBOUND',
      title: 'Designer & Engineer @',
      org: 'Tidebound',
      url: 'https://971jawad.github.io/tidebound/',
      period: '2026 — CANVAS · WEBAUDIO · ZERO ASSETS',
      summary: 'TIDEBOUND: The Drowned Sun — a cinematic story game where the sea remembers your choices for generations.',
      highlights: [
        'Consequence engine: every choice leaves an "echo" that resurfaces chapters — and generations — later',
        'Everything is procedural: art, UI, and score are code — the repo ships zero binary assets',
        'Generative WebAudio soundtrack that shifts with the tide and the weight of your decisions',
        'Save system with chapter chains and permadeath-safe wipes, built after hunting a nasty save-corruption bug',
      ],
    },
  ],

  skills: [
    { code: '01', name: 'Backend',       items: 'DJANGO · DRF · CELERY',        level: 92 },
    { code: '02', name: 'Frontend',      items: 'JS · CSS · CANVAS',            level: 88 },
    { code: '03', name: '3D & Graphics', items: 'THREE.JS · WEBGL · SHADERS',   level: 80 },
    { code: '04', name: 'Data',          items: 'POSTGRES · SQLITE · REDIS',    level: 84 },
    { code: '05', name: 'Tools & Infra', items: 'DOCKER · GIT · CI/CD',         level: 86 },
    { code: '06', name: 'Languages',     items: 'PYTHON · JS · SQL · C++',      level: 90 },
  ],

  projects: [
    {
      slug: 'opsdesk',
      name: 'OpsDesk',
      blurb: 'AI back-office copilot — typed, audited AI tools with an offline mock mode. 43 tests, Docker, CI.',
      tags: 'DJANGO · DRF · CELERY',
      repo: 'https://github.com/971jawad/opsdesk',
      live: 'https://github.com/971jawad/opsdesk',
      accent: '#62d9f7',
    },
    {
      slug: 'ledgerlens',
      name: 'LedgerLens',
      blurb: 'Invoice & contract intelligence: confidence-scored extraction and a guarded approval workflow. 48 tests.',
      tags: 'DJANGO · CELERY · OCR',
      repo: 'https://github.com/971jawad/ledgerlens',
      live: 'https://github.com/971jawad/ledgerlens',
      accent: '#ffb35c',
    },
    {
      slug: 'tidebound',
      name: 'Tidebound',
      blurb: 'A story game where the sea remembers your choices for generations. Canvas + WebAudio, zero assets.',
      tags: 'CANVAS · WEBAUDIO · GAME',
      repo: 'https://github.com/971jawad/tidebound',
      live: 'https://971jawad.github.io/tidebound/',
      accent: '#7b5cff',
    },
    {
      slug: 'spectra',
      name: 'Spectra',
      blurb: 'A portrait made of ~20,000 particles — procedural depth map, software 3D, audio-reactive.',
      tags: 'CANVAS · PARTICLES · AUDIO',
      repo: 'https://github.com/971jawad/spectra',
      live: 'https://971jawad.github.io/spectra/',
      accent: '#f75c8d',
    },
    {
      slug: 'nocturne-studio',
      name: 'Nocturne Studio',
      blurb: 'A creative-studio homepage where the logo is 15,000 particles. Vanilla canvas, no WebGL.',
      tags: 'CANVAS · MOTION · DESIGN',
      repo: 'https://github.com/971jawad/nocturne-studio',
      live: 'https://971jawad.github.io/nocturne-studio/',
      accent: '#8de06a',
    },
    {
      slug: 'sakura-atelier',
      name: 'Sakura Atelier',
      blurb: 'An ink & bloom atelier — hand-coded SVG sumi-e scrollytelling with a canvas petal engine.',
      tags: 'SVG · SCROLLYTELLING',
      repo: 'https://github.com/971jawad/sakura-atelier',
      live: 'https://971jawad.github.io/sakura-atelier/',
      accent: '#ff9ec2',
    },
    {
      slug: 'freshify',
      name: 'Freshify',
      blurb: 'A smoothie brand site where the whole page changes flavor. Vanilla JS + hand-drawn SVG.',
      tags: 'JS · SVG · BRAND',
      repo: 'https://github.com/971jawad/freshify',
      live: 'https://971jawad.github.io/freshify/',
      accent: '#ffd75c',
    },
  ],
};
