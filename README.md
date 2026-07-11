# Jawad Ahmed — Orbital Portfolio

A portfolio you fly through. Scroll and a rocket flies a single continuous camera path across a
miniature solar system — Earth, a Mars flyby, a working space station, a ringed gas giant whose
orbit holds the project cards, and finally the Sun, which erupts in a supernova as you arrive at
the contact panel. Built with **Three.js** and a small **Django REST** backend that serves the
same content the static site ships.

**Live:** https://971jawad.github.io/

## The flight

| Stop | Section | Scene |
| --- | --- | --- |
| 00 | Hero | Rocket hovers over a rotating Earth |
| 01 | About | Fly past Earth's terminator, Mars flyby with its two moons |
| 02 | Work / Mission Log | Dock alongside a solar-panelled space station |
| 03 | Skills | Corridor of skill modules on approach to the gas giant |
| 04 | Projects | Eight project cards orbiting the planet's rings |
| 05 | Contact | The Sun goes supernova — shockwave, confetti debris, solar flares |

Screens too small for the projected-card flight (phones, small tablets, reduced-motion, or no
WebGL) automatically get a polished stacked layout with a CSS starfield — same content, no jank.

## Front end

Three.js with a bloom/output post pipeline. Everything is hand-built: procedural canvas textures
for the gas bands, sun surface, corona, nebulae and ring particles; a Catmull-Rom camera + look
path scrubbed by scroll; DOM cards projected from live 3D positions; a real-time supernova system
(expanding shockwave ring, colored debris, streaming solar flares); telemetry HUD; and a lite-mode
fallback. Earth and Moon textures are from the three.js examples set. No build step — ES modules
from a CDN import map.

## Back end (`/backend`)

Django 5 + Django REST Framework. Models for `Profile`, `Mission` (+ ordered highlights),
`SkillModule`, `Project`, and `ContactMessage`, all editable in the Django admin and exposed via a
read API plus a throttled contact endpoint:

```
GET  /api/content/     # profile + missions + skills + projects in one call
GET  /api/profile/     GET /api/missions/   GET /api/skills/   GET /api/projects/
POST /api/contact/     # validated + rate-limited inbound messages
```

The static front end runs fully standalone from a JSON snapshot; set `API_BASE` in
`js/data.js` to hydrate it live from a running backend instead.

```bash
cd backend
python -m venv .venv && .venv/Scripts/activate   # (source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py test      # 13 tests
python manage.py runserver
```

## Contact

**971jawadahmed@gmail.com** · [github.com/971jawad](https://github.com/971jawad)

Built by **Jawad Ahmed**.
