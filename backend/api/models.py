"""
Portfolio content schema.

Everything the flight frontend renders — missions, skill modules,
projects — lives here, editable through the Django admin. The static
site ships a JSON snapshot of the same data so GitHub Pages works with
no server; when API_BASE is configured the frontend swaps in this
live copy.
"""
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Profile(models.Model):
    """Site owner. A single row — the frontend uses the first one."""

    name = models.CharField(max_length=120)
    role = models.CharField(max_length=200, help_text="Hero chip line")
    email = models.EmailField()
    github = models.URLField()
    headline = models.CharField(max_length=200, blank=True)
    about = models.TextField(blank=True)

    class Meta:
        verbose_name = "profile"

    def __str__(self) -> str:
        return self.name


class Mission(models.Model):
    """A flagship build shown in the WORK / MISSION LOG tabs."""

    slug = models.SlugField(unique=True)
    tab = models.CharField(max_length=40, help_text="Tab label, e.g. OPSDESK")
    title = models.CharField(max_length=120, help_text='Role line, e.g. "Creator & Lead Engineer @"')
    org = models.CharField(max_length=80, help_text="Highlighted name after the title")
    url = models.URLField()
    period = models.CharField(max_length=120, help_text="Mono meta line under the title")
    summary = models.TextField()
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self) -> str:
        return self.org


class MissionHighlight(models.Model):
    """One bullet under a mission."""

    mission = models.ForeignKey(Mission, related_name="highlights", on_delete=models.CASCADE)
    text = models.TextField()
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self) -> str:
        return self.text[:60]


class SkillModule(models.Model):
    """One card in the SYSTEMS CHECK corridor."""

    code = models.CharField(max_length=4, help_text="Two-digit badge, e.g. 01")
    name = models.CharField(max_length=60)
    items = models.CharField(max_length=200, help_text="Mono line, e.g. DJANGO · DRF · CELERY")
    level = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Progress-ring fill, 0–100",
    )
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class Project(models.Model):
    """One card orbiting the planet in PROJECTS."""

    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    blurb = models.TextField()
    tags = models.CharField(max_length=200, help_text="Mono tag line, e.g. DJANGO · DRF · CELERY")
    repo = models.URLField()
    live = models.URLField()
    accent = models.CharField(max_length=9, default="#62d9f7", help_text="Card accent color (hex)")
    order = models.PositiveSmallIntegerField(default=0)
    featured = models.BooleanField(default=True)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self) -> str:
        return self.name


class ContactMessage(models.Model):
    """Inbound message from the contact endpoint."""

    name = models.CharField(max_length=120)
    email = models.EmailField()
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    handled = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} <{self.email}>"
