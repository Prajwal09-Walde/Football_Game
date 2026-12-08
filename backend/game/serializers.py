from rest_framework import serializers
from .models import Team, Player, MatchResult, Tournament, TournamentMatch, MatchRoom


class PlayerSerializer(serializers.ModelSerializer):
    """Serializer for Player model - all fields."""

    class Meta:
        model = Player
        fields = [
            'id', 'team', 'name', 'number', 'position',
            'pace', 'shooting', 'passing', 'defending', 'physical',
            'overall', 'is_captain',
        ]


class TeamSerializer(serializers.ModelSerializer):
    """Full Team serializer with nested players."""

    players = PlayerSerializer(many=True, read_only=True)

    class Meta:
        model = Team
        fields = [
            'id', 'name', 'short_name', 'color', 'secondary_color',
            'formation', 'logo_url', 'rating', 'created_at', 'players',
        ]


class TeamListSerializer(serializers.ModelSerializer):
    """Lightweight Team serializer for list views (no nested players)."""

    class Meta:
        model = Team
        fields = [
            'id', 'name', 'short_name', 'color', 'secondary_color',
            'formation', 'rating',
        ]


class MatchResultSerializer(serializers.ModelSerializer):
    """Serializer for MatchResult with team name annotations."""

    home_team_name = serializers.SerializerMethodField()
    away_team_name = serializers.SerializerMethodField()

    class Meta:
        model = MatchResult
        fields = [
            'id', 'home_team', 'away_team',
            'home_team_name', 'away_team_name',
            'home_score', 'away_score',
            'played_at', 'duration_seconds',
        ]

    def get_home_team_name(self, obj):
        return obj.home_team.name

    def get_away_team_name(self, obj):
        return obj.away_team.name


class TournamentMatchSerializer(serializers.ModelSerializer):
    home_team_detail = TeamListSerializer(source='home_team', read_only=True)
    away_team_detail = TeamListSerializer(source='away_team', read_only=True)
    winner_name = serializers.SerializerMethodField()

    class Meta:
        model = TournamentMatch
        fields = [
            'id', 'tournament', 'round_number', 'slot_index',
            'home_team', 'away_team', 'home_team_detail', 'away_team_detail',
            'home_score', 'away_score', 'winner', 'winner_name', 'is_played',
        ]

    def get_winner_name(self, obj):
        return obj.winner.name if obj.winner else None


class TournamentSerializer(serializers.ModelSerializer):
    fixtures = TournamentMatchSerializer(many=True, read_only=True)
    user_team_detail = TeamListSerializer(source='user_team', read_only=True)
    champion_detail = TeamListSerializer(source='champion', read_only=True)

    class Meta:
        model = Tournament
        fields = [
            'id', 'name', 'mode', 'user_team', 'user_team_detail',
            'champion', 'champion_detail', 'current_round', 'is_finished',
            'created_at', 'fixtures',
        ]


class MatchRoomSerializer(serializers.ModelSerializer):
    host_team_detail = TeamSerializer(source='host_team', read_only=True)
    away_team_detail = TeamSerializer(source='away_team', read_only=True)

    class Meta:
        model = MatchRoom
        fields = [
            'id', 'code', 'host_team', 'away_team',
            'host_team_detail', 'away_team_detail',
            'guest_joined', 'status', 'state_json', 'guest_input', 'updated_at',
        ]
