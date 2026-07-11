from django.contrib import admin

from .models import ContactMessage, Mission, MissionHighlight, Profile, Project, SkillModule


class MissionHighlightInline(admin.TabularInline):
    model = MissionHighlight
    extra = 1


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "role")


@admin.register(Mission)
class MissionAdmin(admin.ModelAdmin):
    list_display = ("org", "tab", "period", "order")
    list_editable = ("order",)
    inlines = [MissionHighlightInline]
    prepopulated_fields = {"slug": ("org",)}


@admin.register(SkillModule)
class SkillModuleAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "items", "level", "order")
    list_editable = ("level", "order")


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("name", "tags", "featured", "order")
    list_editable = ("featured", "order")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "created_at", "handled")
    list_filter = ("handled",)
    readonly_fields = ("name", "email", "body", "created_at")
