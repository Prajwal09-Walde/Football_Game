import random
import string

from rest_framework import viewsets, status
from rest_framework.decorators import api_view, action
from rest_framework.response import Response
from rest_framework.reverse import reverse

from .models import Team, Player, MatchResult, Tournament, TournamentMatch, MatchRoom
from .serializers import (
    TeamSerializer,
    PlayerSerializer,
    MatchResultSerializer,
    TournamentSerializer,
    MatchRoomSerializer,
)


@api_view(['GET'])
def api_root(request, format=None):
    """API root endpoint listing all available endpoints."""
    return Response({
        'teams': reverse('team-list', request=request, format=format),
        'players': reverse('player-list', request=request, format=format),
        'matches': reverse('matchresult-list', request=request, format=format),
        'tournaments': reverse('tournament-list', request=request, format=format),
        'rooms': reverse('matchroom-list', request=request, format=format),
    })


class TeamViewSet(viewsets.ModelViewSet):
    """ViewSet for teams with nested players."""

    queryset = Team.objects.prefetch_related('players').all()
    serializer_class = TeamSerializer


class PlayerViewSet(viewsets.ModelViewSet):
    """ViewSet for managing players. Supports filtering by team via ?team=<team_id>."""

    queryset = Player.objects.select_related('team').all()
    serializer_class = PlayerSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        team_id = self.request.query_params.get('team')
        if team_id is not None:
            queryset = queryset.filter(team_id=team_id)
        return queryset


class MatchResultViewSet(viewsets.ModelViewSet):
    """ViewSet for match results, ordered by most recent first."""

    queryset = MatchResult.objects.select_related('home_team', 'away_team').all()
    serializer_class = MatchResultSerializer


def _sim_score(home_team, away_team, allow_draw=False):
    """Simulate an AI match weighted by team ratings."""
    diff = (home_team.rating - away_team.rating) / 10.0
    h = max(0, int(random.gauss(1.4 + diff * 0.4, 1.1)))
    a = max(0, int(random.gauss(1.3 - diff * 0.4, 1.1)))
    if not allow_draw and h == a:
        if home_team.rating + random.randint(0, 6) >= away_team.rating + random.randint(0, 6):
            h += 1
        else:
            a += 1
    return h, a


class TournamentViewSet(viewsets.ModelViewSet):
    """ViewSet for Cup and Mini-League tournaments."""

    queryset = Tournament.objects.prefetch_related(
        'fixtures', 'fixtures__home_team', 'fixtures__away_team', 'fixtures__winner'
    ).all()
    serializer_class = TournamentSerializer

    @action(detail=False, methods=['post'])
    def start(self, request):
        mode = request.data.get('mode', 'cup')
        user_team_id = request.data.get('user_team')
        name = request.data.get('name') or ('FC Ultimate Champions Cup' if mode == 'cup' else 'FC Premier Mini-League')

        user_team = Team.objects.filter(id=user_team_id).first() or Team.objects.first()
        if not user_team:
            return Response({'detail': 'No teams available.'}, status=status.HTTP_400_BAD_REQUEST)

        others = list(Team.objects.exclude(id=user_team.id))
        random.shuffle(others)

        tourney = Tournament.objects.create(name=name, mode=mode, user_team=user_team, current_round=1)

        if mode == 'cup':
            participants = [user_team] + others[:7]
            random.shuffle(participants)
            # Round 1: 4 Quarter-finals; Round 2: 2 Semi-finals; Round 3: Final
            for slot in range(4):
                TournamentMatch.objects.create(
                    tournament=tourney,
                    round_number=1,
                    slot_index=slot,
                    home_team=participants[slot * 2],
                    away_team=participants[slot * 2 + 1],
                )
            for slot in range(2):
                TournamentMatch.objects.create(tournament=tourney, round_number=2, slot_index=slot)
            TournamentMatch.objects.create(tournament=tourney, round_number=3, slot_index=0)
        else:
            # 6-team single round-robin (5 rounds, 3 matches per round)
            participants = [user_team] + others[:5]
            n = len(participants)
            rot = participants[:]
            for rnd in range(1, n):
                for slot in range(n // 2):
                    t1 = rot[slot]
                    t2 = rot[n - 1 - slot]
                    TournamentMatch.objects.create(
                        tournament=tourney,
                        round_number=rnd,
                        slot_index=slot,
                        home_team=t1,
                        away_team=t2,
                    )
                rot = [rot[0]] + [rot[-1]] + rot[1:-1]

        serializer = self.get_serializer(tourney)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def record_match(self, request, pk=None):
        tourney = self.get_object()
        fixture_id = request.data.get('fixture_id')
        home_score = int(request.data.get('home_score', 0))
        away_score = int(request.data.get('away_score', 0))

        fixture = tourney.fixtures.filter(id=fixture_id).first()
        if not fixture or not fixture.home_team or not fixture.away_team:
            return Response({'detail': 'Fixture not found.'}, status=status.HTTP_404_NOT_FOUND)

        if tourney.mode == 'cup' and home_score == away_score:
            home_score += 1  # cup tiebreak

        fixture.home_score = home_score
        fixture.away_score = away_score
        fixture.winner = fixture.home_team if home_score > away_score else (
            fixture.away_team if away_score > home_score else None
        )
        fixture.is_played = True
        fixture.save()

        # Auto-simulate other unplayed fixtures in the same round
        same_round = tourney.fixtures.filter(round_number=fixture.round_number, is_played=False)
        for other in same_round:
            if other.home_team and other.away_team:
                hs, aws = _sim_score(other.home_team, other.away_team, allow_draw=(tourney.mode == 'league'))
                other.home_score = hs
                other.away_score = aws
                other.winner = other.home_team if hs > aws else (other.away_team if aws > hs else None)
                other.is_played = True
                other.save()

        # Advance winners in Cup or advance round
        if tourney.mode == 'cup':
            cur_rnd = fixture.round_number
            rnd_fixtures = list(tourney.fixtures.filter(round_number=cur_rnd).order_by('slot_index'))
            if all(f.is_played for f in rnd_fixtures):
                if cur_rnd < 3:
                    next_rnd = tourney.fixtures.filter(round_number=cur_rnd + 1).order_by('slot_index')
                    for idx, nf in enumerate(next_rnd):
                        f1 = rnd_fixtures[idx * 2]
                        f2 = rnd_fixtures[idx * 2 + 1]
                        nf.home_team = f1.winner
                        nf.away_team = f2.winner
                        nf.save()
                    tourney.current_round = cur_rnd + 1
                else:
                    tourney.champion = rnd_fixtures[0].winner
                    tourney.is_finished = True
                tourney.save()
        else:
            all_fixtures = list(tourney.fixtures.all())
            unplayed_rounds = sorted(set(f.round_number for f in all_fixtures if not f.is_played))
            if not unplayed_rounds:
                tourney.is_finished = True
            else:
                tourney.current_round = unplayed_rounds[0]
            tourney.save()

        return Response(self.get_serializer(tourney).data)


class MatchRoomViewSet(viewsets.ModelViewSet):
    """ViewSet for Online 1v1 Multiplayer Rooms."""

    queryset = MatchRoom.objects.all()
    serializer_class = MatchRoomSerializer
    lookup_field = 'code'

    @action(detail=False, methods=['post'])
    def create_room(self, request):
        host_team_id = request.data.get('host_team')
        away_team_id = request.data.get('away_team')
        code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        while MatchRoom.objects.filter(code=code).exists():
            code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))

        room = MatchRoom.objects.create(
            code=code,
            host_team_id=host_team_id,
            away_team_id=away_team_id,
            status='waiting',
        )
        return Response(self.get_serializer(room).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def join(self, request, code=None):
        room = self.get_object()
        away_team_id = request.data.get('away_team')
        if away_team_id:
            room.away_team_id = away_team_id
        room.guest_joined = True
        room.status = 'playing'
        room.save()
        return Response(self.get_serializer(room).data)

    @action(detail=True, methods=['post'])
    def sync(self, request, code=None):
        room = self.get_object()
        role = request.data.get('role', 'host')
        if role == 'host':
            state_json = request.data.get('state_json')
            if state_json is not None:
                room.state_json = state_json
            if request.data.get('status'):
                room.status = request.data['status']
            room.save(update_fields=['state_json', 'status', 'updated_at'])
        else:
            guest_input = request.data.get('guest_input')
            if guest_input is not None:
                room.guest_input = guest_input
            room.save(update_fields=['guest_input', 'updated_at'])
        return Response({
            'status': room.status,
            'guest_joined': room.guest_joined,
            'state_json': room.state_json,
            'guest_input': room.guest_input,
        })
