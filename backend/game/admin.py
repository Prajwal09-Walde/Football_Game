from django.contrib import admin
from .models import Team, Player, MatchResult, Tournament, TournamentMatch, MatchRoom


@admin.register(Team)
class TeamAdmin(admin.ModelAdmin):
    list_display = ('name', 'short_name', 'formation', 'rating', 'color', 'secondary_color', 'created_at')
    list_filter = ('formation', 'rating')
    search_fields = ('name', 'short_name')
    ordering = ('-rating', 'name')


@admin.register(Player)
class PlayerAdmin(admin.ModelAdmin):
    list_display = ('name', 'team', 'number', 'position', 'overall', 'pace', 'shooting', 'passing', 'defending', 'physical', 'is_captain')
    list_filter = ('position', 'team', 'is_captain')
    search_fields = ('name', 'team__name')
    ordering = ('team', '-overall')


@admin.register(MatchResult)
class MatchResultAdmin(admin.ModelAdmin):
    list_display = ('__str__', 'home_team', 'away_team', 'home_score', 'away_score', 'played_at', 'duration_seconds')
    list_filter = ('home_team', 'away_team', 'played_at')
    search_fields = ('home_team__name', 'away_team__name')
    ordering = ('-played_at',)


@admin.register(Tournament)
class TournamentAdmin(admin.ModelAdmin):
    list_display = ('name', 'mode', 'user_team', 'current_round', 'is_finished', 'champion')


@admin.register(TournamentMatch)
class TournamentMatchAdmin(admin.ModelAdmin):
    list_display = ('tournament', 'round_number', 'home_team', 'away_team', 'home_score', 'away_score', 'is_played')


@admin.register(MatchRoom)
class MatchRoomAdmin(admin.ModelAdmin):
    list_display = ('code', 'host_team', 'away_team', 'guest_joined', 'status', 'updated_at')
