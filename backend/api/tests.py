from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import ContactMessage, Mission, Profile, Project, SkillModule


class SeedCommandTests(TestCase):
    def test_seed_populates_all_content(self):
        call_command("seed_demo")
        self.assertEqual(Profile.objects.count(), 1)
        self.assertEqual(Mission.objects.count(), 3)
        self.assertEqual(SkillModule.objects.count(), 6)
        self.assertEqual(Project.objects.count(), 7)

    def test_seed_is_idempotent(self):
        call_command("seed_demo")
        call_command("seed_demo")
        self.assertEqual(Profile.objects.count(), 1)
        self.assertEqual(Project.objects.count(), 7)

    def test_seeded_profile_has_owner_details(self):
        call_command("seed_demo")
        p = Profile.objects.get()
        self.assertEqual(p.name, "Jawad Ahmed")
        self.assertEqual(p.email, "971jawadahmed@gmail.com")


class ContentApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo")

    def setUp(self):
        self.client = APIClient()

    def test_profile_endpoint(self):
        r = self.client.get("/api/profile/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["name"], "Jawad Ahmed")

    def test_missions_include_ordered_highlights(self):
        r = self.client.get("/api/missions/")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(len(data), 3)
        self.assertEqual(data[0]["tab"], "OPSDESK")
        self.assertGreaterEqual(len(data[0]["highlights"]), 3)

    def test_skills_have_valid_levels(self):
        r = self.client.get("/api/skills/")
        self.assertEqual(r.status_code, 200)
        for s in r.json():
            self.assertTrue(0 <= s["level"] <= 100)

    def test_projects_endpoint_lists_featured(self):
        r = self.client.get("/api/projects/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()), 7)

    def test_unfeatured_projects_are_hidden(self):
        Project.objects.filter(slug="freshify").update(featured=False)
        r = self.client.get("/api/projects/")
        self.assertEqual(len(r.json()), 6)

    def test_content_aggregate_endpoint(self):
        r = self.client.get("/api/content/")
        self.assertEqual(r.status_code, 200)
        j = r.json()
        self.assertIn("profile", j)
        self.assertEqual(len(j["missions"]), 3)
        self.assertEqual(len(j["skills"]), 6)
        self.assertEqual(len(j["projects"]), 7)


class ContactApiTests(TestCase):
    def setUp(self):
        cache.clear()  # throttle counters persist across tests otherwise
        self.client = APIClient()
        self.valid = {
            "name": "Recruiter",
            "email": "hire@example.com",
            "body": "We would like to interview you next week.",
        }

    def test_valid_message_is_stored(self):
        r = self.client.post("/api/contact/", self.valid, format="json")
        self.assertEqual(r.status_code, 201)
        msg = ContactMessage.objects.get()
        self.assertEqual(msg.email, "hire@example.com")
        self.assertFalse(msg.handled)

    def test_short_body_rejected(self):
        r = self.client.post(
            "/api/contact/", {**self.valid, "body": "hi"}, format="json"
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_invalid_email_rejected(self):
        r = self.client.post(
            "/api/contact/", {**self.valid, "email": "not-an-email"}, format="json"
        )
        self.assertEqual(r.status_code, 400)

    def test_contact_endpoint_is_throttled(self):
        for _ in range(5):
            self.client.post("/api/contact/", self.valid, format="json")
        r = self.client.post("/api/contact/", self.valid, format="json")
        self.assertEqual(r.status_code, 429)
