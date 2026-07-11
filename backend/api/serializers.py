from rest_framework import serializers

from .models import ContactMessage, Mission, Profile, Project, SkillModule


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["name", "role", "email", "github", "headline", "about"]


class MissionSerializer(serializers.ModelSerializer):
    highlights = serializers.SlugRelatedField(slug_field="text", many=True, read_only=True)

    class Meta:
        model = Mission
        fields = ["slug", "tab", "title", "org", "url", "period", "summary", "highlights"]


class SkillModuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = SkillModule
        fields = ["code", "name", "items", "level"]


class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["slug", "name", "blurb", "tags", "repo", "live", "accent"]


class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ["name", "email", "body"]

    def validate_body(self, value: str) -> str:
        if len(value.strip()) < 10:
            raise serializers.ValidationError("Message is too short — say a little more.")
        return value
