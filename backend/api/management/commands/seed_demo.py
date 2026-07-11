"""Populate the database with the portfolio content the static site ships."""
from django.core.management.base import BaseCommand
from django.db import transaction

from api.models import Mission, MissionHighlight, Profile, Project, SkillModule

MISSIONS = [
    {
        "slug": "opsdesk",
        "tab": "OPSDESK",
        "title": "Creator & Lead Engineer @",
        "org": "OpsDesk",
        "url": "https://github.com/971jawad/opsdesk",
        "period": "2026 — DJANGO · DRF · CELERY · DOCKER",
        "summary": (
            "An AI back-office copilot that drafts replies, reconciles invoices, "
            "and files tickets — with every AI action typed, logged, and human-approved."
        ),
        "highlights": [
            "Designed a typed tool-call layer: the model can only invoke audited, "
            "permission-scoped actions — no free-form side effects",
            "MockAIClient offline mode — the full demo runs with zero API keys, "
            "and CI exercises it on every push",
            "43 tests across services, serializers, and Celery tasks; "
            "Dockerized with a one-command bootstrap",
            "seed_demo command builds a realistic org: tickets, invoices, "
            "and a human approval queue",
        ],
    },
    {
        "slug": "ledgerlens",
        "tab": "LEDGERLENS",
        "title": "Creator @",
        "org": "LedgerLens",
        "url": "https://github.com/971jawad/ledgerlens",
        "period": "2026 — DJANGO · CELERY · POSTGRES",
        "summary": (
            "Invoice & contract intelligence: hardened uploads, field extraction "
            "with confidence scores, validation flags, and a guarded approval workflow."
        ),
        "highlights": [
            "Hardened upload pipeline — content-type sniffing, size caps, and "
            "quarantine before anything touches the extractor",
            "Per-field confidence scores route low-certainty extractions to a "
            "human review queue instead of silently passing",
            "Validation flags catch total mismatches, duplicate invoices, and "
            "date anomalies before approval",
            "48 tests over the extraction, validation, and approval state machine",
        ],
    },
    {
        "slug": "tidebound",
        "tab": "TIDEBOUND",
        "title": "Designer & Engineer @",
        "org": "Tidebound",
        "url": "https://971jawad.github.io/tidebound/",
        "period": "2026 — CANVAS · WEBAUDIO · ZERO ASSETS",
        "summary": (
            "TIDEBOUND: The Drowned Sun — a cinematic story game where the sea "
            "remembers your choices for generations."
        ),
        "highlights": [
            "Consequence engine: every choice leaves an \"echo\" that resurfaces "
            "chapters — and generations — later",
            "Everything is procedural: art, UI, and score are code — the repo "
            "ships zero binary assets",
            "Generative WebAudio soundtrack that shifts with the tide and the "
            "weight of your decisions",
            "Save system with chapter chains and permadeath-safe wipes, built "
            "after hunting a nasty save-corruption bug",
        ],
    },
]

SKILLS = [
    ("01", "Backend", "DJANGO · DRF · CELERY", 92),
    ("02", "Frontend", "JS · CSS · CANVAS", 88),
    ("03", "3D & Graphics", "THREE.JS · WEBGL · SHADERS", 80),
    ("04", "Data", "POSTGRES · SQLITE · REDIS", 84),
    ("05", "Tools & Infra", "DOCKER · GIT · CI/CD", 86),
    ("06", "Languages", "PYTHON · JS · SQL · C++", 90),
]

PROJECTS = [
    ("opsdesk", "OpsDesk",
     "AI back-office copilot — typed, audited AI tools with an offline mock mode. 43 tests, Docker, CI.",
     "DJANGO · DRF · CELERY",
     "https://github.com/971jawad/opsdesk", "https://github.com/971jawad/opsdesk", "#62d9f7"),
    ("ledgerlens", "LedgerLens",
     "Invoice & contract intelligence: confidence-scored extraction and a guarded approval workflow. 48 tests.",
     "DJANGO · CELERY · OCR",
     "https://github.com/971jawad/ledgerlens", "https://github.com/971jawad/ledgerlens", "#ffb35c"),
    ("tidebound", "Tidebound",
     "A story game where the sea remembers your choices for generations. Canvas + WebAudio, zero assets.",
     "CANVAS · WEBAUDIO · GAME",
     "https://github.com/971jawad/tidebound", "https://971jawad.github.io/tidebound/", "#7b5cff"),
    ("spectra", "Spectra",
     "A portrait made of ~20,000 particles — procedural depth map, software 3D, audio-reactive.",
     "CANVAS · PARTICLES · AUDIO",
     "https://github.com/971jawad/spectra", "https://971jawad.github.io/spectra/", "#f75c8d"),
    ("nocturne-studio", "Nocturne Studio",
     "A creative-studio homepage where the logo is 15,000 particles. Vanilla canvas, no WebGL.",
     "CANVAS · MOTION · DESIGN",
     "https://github.com/971jawad/nocturne-studio", "https://971jawad.github.io/nocturne-studio/", "#8de06a"),
    ("sakura-atelier", "Sakura Atelier",
     "An ink & bloom atelier — hand-coded SVG sumi-e scrollytelling with a canvas petal engine.",
     "SVG · SCROLLYTELLING",
     "https://github.com/971jawad/sakura-atelier", "https://971jawad.github.io/sakura-atelier/", "#ff9ec2"),
    ("freshify", "Freshify",
     "A smoothie brand site where the whole page changes flavor. Vanilla JS + hand-drawn SVG.",
     "JS · SVG · BRAND",
     "https://github.com/971jawad/freshify", "https://971jawad.github.io/freshify/", "#ffd75c"),
]


class Command(BaseCommand):
    help = "Seed the portfolio content (idempotent — wipes and reloads content tables)."

    @transaction.atomic
    def handle(self, *args, **options):
        Profile.objects.all().delete()
        Mission.objects.all().delete()
        SkillModule.objects.all().delete()
        Project.objects.all().delete()

        Profile.objects.create(
            name="Jawad Ahmed",
            role="SOFTWARE ENGINEER — DJANGO · THREE.JS · FULL-STACK",
            email="971jawadahmed@gmail.com",
            github="https://github.com/971jawad",
            headline="Whole products, zero handoffs.",
            about=(
                "I build across the entire stack — Django APIs and data models on "
                "the back, hand-tuned canvas and WebGL experiences on the front — "
                "so an idea can go from schema to shipped without waiting on anyone."
            ),
        )

        for order, mission_data in enumerate(MISSIONS):
            m = dict(mission_data)
            highlights = m.pop("highlights")
            mission = Mission.objects.create(order=order, **m)
            MissionHighlight.objects.bulk_create(
                MissionHighlight(mission=mission, text=text, order=i)
                for i, text in enumerate(highlights)
            )

        SkillModule.objects.bulk_create(
            SkillModule(code=c, name=n, items=i, level=l, order=idx)
            for idx, (c, n, i, l) in enumerate(SKILLS)
        )

        Project.objects.bulk_create(
            Project(slug=s, name=n, blurb=b, tags=t, repo=r, live=lv, accent=a, order=idx)
            for idx, (s, n, b, t, r, lv, a) in enumerate(PROJECTS)
        )

        self.stdout.write(self.style.SUCCESS(
            f"Seeded 1 profile, {Mission.objects.count()} missions, "
            f"{SkillModule.objects.count()} skill modules, {Project.objects.count()} projects."
        ))
