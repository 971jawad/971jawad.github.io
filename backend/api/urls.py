from django.urls import path

from . import views

urlpatterns = [
    path("profile/", views.ProfileView.as_view(), name="profile"),
    path("missions/", views.MissionList.as_view(), name="missions"),
    path("skills/", views.SkillModuleList.as_view(), name="skills"),
    path("projects/", views.ProjectList.as_view(), name="projects"),
    path("content/", views.ContentView.as_view(), name="content"),
    path("contact/", views.ContactCreate.as_view(), name="contact"),
]
