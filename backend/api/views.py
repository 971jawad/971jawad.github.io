from rest_framework import generics, status, throttling
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Mission, Profile, Project, SkillModule
from .serializers import (
    ContactMessageSerializer,
    MissionSerializer,
    ProfileSerializer,
    ProjectSerializer,
    SkillModuleSerializer,
)


class ProfileView(APIView):
    """GET /api/profile/ — the site owner (first row)."""

    def get(self, request):
        profile = Profile.objects.first()
        if profile is None:
            return Response({}, status=status.HTTP_404_NOT_FOUND)
        return Response(ProfileSerializer(profile).data)


class MissionList(generics.ListAPIView):
    queryset = Mission.objects.prefetch_related("highlights")
    serializer_class = MissionSerializer


class SkillModuleList(generics.ListAPIView):
    queryset = SkillModule.objects.all()
    serializer_class = SkillModuleSerializer


class ProjectList(generics.ListAPIView):
    queryset = Project.objects.filter(featured=True)
    serializer_class = ProjectSerializer


class ContentView(APIView):
    """GET /api/content/ — everything the frontend needs in one call."""

    def get(self, request):
        profile = Profile.objects.first()
        return Response(
            {
                "profile": ProfileSerializer(profile).data if profile else None,
                "missions": MissionSerializer(
                    Mission.objects.prefetch_related("highlights"), many=True
                ).data,
                "skills": SkillModuleSerializer(SkillModule.objects.all(), many=True).data,
                "projects": ProjectSerializer(
                    Project.objects.filter(featured=True), many=True
                ).data,
            }
        )


class ContactThrottle(throttling.AnonRateThrottle):
    scope = "contact"


class ContactCreate(generics.CreateAPIView):
    """POST /api/contact/ — store an inbound message. Throttled."""

    serializer_class = ContactMessageSerializer
    throttle_classes = [ContactThrottle]
