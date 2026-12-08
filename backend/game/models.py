from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator


class Team(models.Model):
    """Represents a football team in FC Ultimate."""

    FORMATION_CHOICES = [
        ('4-4-2', '4-4-2'),
        ('4-3-3', '4-3-3'),
        ('3-5-2', '3-5-2'),
    ]

    name = models.CharField(max_length=100, unique=True)
    short_name = models.CharField(max_length=10)
    color = models.CharField(max_length=7, help_text='Primary hex color (e.g., #FFFFFF)')
    secondary_color = models.CharField(max_length=7, help_text='Secondary hex color (e.g., #000000)')
    formation = models.CharField(max_length=5, choices=FORMATION_CHOICES, default='4-3-3')
    logo_url = models.URLField(blank=True, null=True)
    rating = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(99)],
        default=50,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-rating', 'name']

    def __str__(self):
        return f"{self.name} ({self.short_name})"


class Player(models.Model):
    """Represents a football player belonging to a team."""

    POSITION_CHOICES = [
        ('GK', 'Goalkeeper'),
        ('CB', 'Centre-Back'),
        ('LB', 'Left-Back'),
        ('RB', 'Right-Back'),
        ('LWB', 'Left Wing-Back'),
        ('RWB', 'Right Wing-Back'),
        ('CDM', 'Central Defensive Midfielder'),
        ('CM', 'Central Midfielder'),
        ('LM', 'Left Midfielder'),
        ('RM', 'Right Midfielder'),
        ('CAM', 'Central Attacking Midfielder'),
        ('LW', 'Left Winger'),
        ('RW', 'Right Winger'),
        ('ST', 'Striker'),
        ('CF', 'Centre-Forward'),
    ]

    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='players')
    name = models.CharField(max_length=100)
    number = models.PositiveIntegerField(help_text='Jersey number')
    position = models.CharField(max_length=3, choices=POSITION_CHOICES)
    pace = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    shooting = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    passing = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    defending = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    physical = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    overall = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(99)])
    is_captain = models.BooleanField(default=False)

    class Meta:
        ordering = ['team', 'position', '-overall']
        unique_together = ['team', 'number']

    def __str__(self):
        return f"{self.name} #{self.number} ({self.position}) - {self.team.short_name}"


class MatchResult(models.Model):
    """Represents the result of a played match."""

    home_team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='home_matches')
    away_team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='away_matches')
    home_score = models.PositiveIntegerField(default=0)
    away_score = models.PositiveIntegerField(default=0)
    played_at = models.DateTimeField(auto_now_add=True)
    duration_seconds = models.PositiveIntegerField(default=5400, help_text='Match duration in seconds')

    class Meta:
        ordering = ['-played_at']

    def __str__(self):
        return f"{self.home_team.short_name} {self.home_score} - {self.away_score} {self.away_team.short_name}"


class Tournament(models.Model):
    """Represents a Cup (knockout) or League tournament."""

    MODE_CHOICES = [
        ('cup', 'Champions Cup (8-Team Knockout)'),
        ('league', 'Premier Mini-League (6 Teams)'),
    ]

    name = models.CharField(max_length=120)
    mode = models.CharField(max_length=10, choices=MODE_CHOICES, default='cup')
    user_team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='user_tournaments')
    champion = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='won_tournaments')
    current_round = models.PositiveIntegerField(default=1)
    is_finished = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.get_mode_display()})"


class TournamentMatch(models.Model):
    """Individual fixture inside a Tournament."""

    tournament = models.ForeignKey(Tournament, on_delete=models.CASCADE, related_name='fixtures')
    round_number = models.PositiveIntegerField(default=1)
    slot_index = models.PositiveIntegerField(default=0)
    home_team = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='tourney_home')
    away_team = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='tourney_away')
    home_score = models.PositiveIntegerField(null=True, blank=True)
    away_score = models.PositiveIntegerField(null=True, blank=True)
    winner = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='tourney_wins')
    is_played = models.BooleanField(default=False)

    class Meta:
        ordering = ['round_number', 'slot_index']

    def __str__(self):
        h = self.home_team.short_name if self.home_team else 'TBD'
        a = self.away_team.short_name if self.away_team else 'TBD'
        return f"R{self.round_number}: {h} vs {a}"


class MatchRoom(models.Model):
    """Online 1v1 Multiplayer Room for Host/Guest state & input sync."""

    code = models.CharField(max_length=8, unique=True)
    host_team = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='hosted_rooms')
    away_team = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name='joined_rooms')
    guest_joined = models.BooleanField(default=False)
    status = models.CharField(max_length=20, default='waiting')  # waiting | playing | finished
    state_json = models.JSONField(default=dict, blank=True)
    guest_input = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Room {self.code} ({self.status})"
