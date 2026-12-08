"""
Management command to seed the database with 8 football teams and their players.
Idempotent — safe to run multiple times.
"""

from django.core.management.base import BaseCommand
from game.models import Team, Player


# ---------------------------------------------------------------------------
# Helper: generate positional stats from an overall rating
# ---------------------------------------------------------------------------

def _stats(position, overall):
    """Return (pace, shooting, passing, defending, physical) tuned for position."""
    o = overall
    if position == 'GK':
        return (o - 15, o - 30, o - 10, o - 5, o - 3)
    elif position in ('CB',):
        return (o - 8, o - 15, o - 5, o + 2, o + 1)
    elif position in ('LB', 'RB'):
        return (o + 3, o - 12, o - 2, o, o - 2)
    elif position in ('LWB', 'RWB'):
        return (o + 4, o - 10, o - 1, o - 3, o - 1)
    elif position == 'CDM':
        return (o - 4, o - 10, o + 1, o + 3, o + 2)
    elif position == 'CM':
        return (o - 2, o - 3, o + 3, o - 4, o - 1)
    elif position in ('LM', 'RM'):
        return (o + 3, o - 3, o + 1, o - 8, o - 2)
    elif position == 'CAM':
        return (o - 1, o + 2, o + 4, o - 12, o - 3)
    elif position in ('LW', 'RW'):
        return (o + 5, o + 1, o, o - 15, o - 4)
    elif position == 'ST':
        return (o + 2, o + 4, o - 3, o - 15, o + 1)
    elif position == 'CF':
        return (o + 1, o + 3, o + 1, o - 12, o)
    return (o, o, o, o, o)


def _clamp(val):
    """Clamp a stat value between 1 and 99."""
    return max(1, min(99, val))


def _make_stats(position, overall):
    pace, shooting, passing, defending, physical = _stats(position, overall)
    return {
        'pace': _clamp(pace),
        'shooting': _clamp(shooting),
        'passing': _clamp(passing),
        'defending': _clamp(defending),
        'physical': _clamp(physical),
    }


# ---------------------------------------------------------------------------
# Team & player data
# ---------------------------------------------------------------------------

TEAMS_DATA = [
    {
        'name': 'Real Madrid',
        'short_name': 'RMA',
        'color': '#FFFFFF',
        'secondary_color': '#FFD700',
        'formation': '4-3-3',
        'rating': 92,
        'players': [
            ('Courtois', 1, 'GK', 89),
            ('Carvajal', 2, 'RB', 85),
            ('Militão', 3, 'CB', 86),
            ('Alaba', 4, 'CB', 84),
            ('Mendy', 23, 'LB', 83),
            ('Valverde', 8, 'CM', 87),
            ('Modrić', 10, 'CM', 87),
            ('Kroos', 5, 'CDM', 88),
            ('Vinícius Jr.', 7, 'LW', 90),
            ('Bellingham', 15, 'ST', 89),
            ('Rodrygo', 11, 'RW', 84),
        ],
    },
    {
        'name': 'FC Barcelona',
        'short_name': 'BAR',
        'color': '#A50044',
        'secondary_color': '#004D98',
        'formation': '4-3-3',
        'rating': 90,
        'players': [
            ('ter Stegen', 1, 'GK', 88),
            ('Koundé', 23, 'RB', 85),
            ('Araújo', 4, 'CB', 86),
            ('Christensen', 15, 'CB', 82),
            ('Balde', 28, 'LB', 80),
            ('Pedri', 8, 'CM', 87),
            ('De Jong', 21, 'CDM', 85),
            ('Gavi', 6, 'CM', 83),
            ('Raphinha', 11, 'RW', 84),
            ('Lewandowski', 9, 'ST', 90),
            ('Yamal', 19, 'LW', 82),
        ],
    },
    {
        'name': 'Manchester City',
        'short_name': 'MCI',
        'color': '#6CABDD',
        'secondary_color': '#1C2C5B',
        'formation': '4-3-3',
        'rating': 93,
        'players': [
            ('Ederson', 31, 'GK', 89),
            ('Walker', 2, 'RB', 84),
            ('Dias', 3, 'CB', 88),
            ('Stones', 5, 'CB', 85),
            ('Gvardiol', 24, 'LB', 84),
            ('Rodri', 16, 'CDM', 90),
            ('De Bruyne', 17, 'CM', 91),
            ('Silva', 20, 'CM', 86),
            ('Foden', 47, 'LW', 88),
            ('Haaland', 9, 'ST', 93),
            ('Grealish', 10, 'RW', 83),
        ],
    },
    {
        'name': 'Liverpool',
        'short_name': 'LIV',
        'color': '#C8102E',
        'secondary_color': '#00B2A9',
        'formation': '4-3-3',
        'rating': 89,
        'players': [
            ('Alisson', 1, 'GK', 89),
            ('Alexander-Arnold', 66, 'RB', 84),
            ('Van Dijk', 4, 'CB', 89),
            ('Konaté', 5, 'CB', 84),
            ('Robertson', 26, 'LB', 84),
            ('Mac Allister', 10, 'CM', 84),
            ('Szoboszlai', 8, 'CM', 82),
            ('Gravenberch', 38, 'CDM', 80),
            ('Salah', 11, 'RW', 89),
            ('Núñez', 9, 'ST', 84),
            ('Díaz', 7, 'LW', 83),
        ],
    },
    {
        'name': 'PSG',
        'short_name': 'PSG',
        'color': '#004170',
        'secondary_color': '#DA291C',
        'formation': '4-3-3',
        'rating': 89,
        'players': [
            ('Donnarumma', 99, 'GK', 87),
            ('Hakimi', 2, 'RB', 84),
            ('Marquinhos', 5, 'CB', 87),
            ('Škriniar', 37, 'CB', 84),
            ('Nuno Mendes', 25, 'LB', 82),
            ('Vitinha', 17, 'CM', 83),
            ('Verratti', 6, 'CM', 86),
            ('Zaïre-Emery', 33, 'CDM', 79),
            ('Dembélé', 10, 'RW', 85),
            ('Mbappé', 7, 'ST', 92),
            ('Barcola', 29, 'LW', 78),
        ],
    },
    {
        'name': 'Bayern Munich',
        'short_name': 'BAY',
        'color': '#DC052D',
        'secondary_color': '#0066B2',
        'formation': '4-4-2',
        'rating': 90,
        'players': [
            ('Neuer', 1, 'GK', 88),
            ('Kimmich', 6, 'RB', 87),
            ('Upamecano', 2, 'CB', 83),
            ('Kim', 3, 'CB', 84),
            ('Davies', 19, 'LB', 82),
            ('Goretzka', 8, 'LM', 84),
            ('Müller', 25, 'CM', 85),
            ('Musiala', 42, 'CM', 84),
            ('Sané', 10, 'RM', 84),
            ('Kane', 9, 'ST', 91),
            ('Gnabry', 7, 'ST', 82),
        ],
    },
    {
        'name': 'Juventus',
        'short_name': 'JUV',
        'color': '#000000',
        'secondary_color': '#FFFFFF',
        'formation': '3-5-2',
        'rating': 84,
        'players': [
            ('Szczęsny', 1, 'GK', 84),
            ('Bremer', 3, 'CB', 84),
            ('Gatti', 4, 'CB', 79),
            ('Danilo', 6, 'CB', 79),
            ('Kostić', 17, 'LWB', 79),
            ('Cuadrado', 11, 'RWB', 78),
            ('Locatelli', 5, 'CM', 80),
            ('Rabiot', 25, 'CDM', 82),
            ('Pogba', 10, 'CM', 83),
            ('Vlahović', 9, 'ST', 84),
            ('Chiesa', 7, 'ST', 83),
        ],
    },
    {
        'name': 'Arsenal',
        'short_name': 'ARS',
        'color': '#EF0107',
        'secondary_color': '#FFFFFF',
        'formation': '4-3-3',
        'rating': 88,
        'players': [
            ('Raya', 22, 'GK', 84),
            ('White', 4, 'RB', 83),
            ('Saliba', 2, 'CB', 86),
            ('Gabriel', 6, 'CB', 84),
            ('Zinchenko', 35, 'LB', 80),
            ('Rice', 41, 'CDM', 86),
            ('Ødegaard', 8, 'CM', 87),
            ('Havertz', 29, 'CM', 82),
            ('Saka', 7, 'RW', 87),
            ('Jesus', 9, 'ST', 83),
            ('Martinelli', 11, 'LW', 82),
        ],
    },
    {
        'name': 'Inter Milan',
        'short_name': 'INT',
        'color': '#0068A8',
        'secondary_color': '#0B0B0F',
        'formation': '3-5-2',
        'rating': 88,
        'players': [
            ('Sommer', 1, 'GK', 86),
            ('Pavard', 28, 'CB', 84),
            ('Acerbi', 15, 'CB', 84),
            ('Bastoni', 95, 'CB', 87),
            ('Dimarco', 32, 'LWB', 85),
            ('Dumfries', 2, 'RWB', 83),
            ('Barella', 23, 'CM', 88),
            ('Çalhanoğlu', 20, 'CDM', 87),
            ('Mkhitaryan', 22, 'CM', 83),
            ('Martínez', 10, 'ST', 90),
            ('Thuram', 9, 'ST', 85),
        ],
    },
    {
        'name': 'AC Milan',
        'short_name': 'ACM',
        'color': '#FB090B',
        'secondary_color': '#111111',
        'formation': '4-3-3',
        'rating': 85,
        'players': [
            ('Maignan', 16, 'GK', 87),
            ('Calabria', 2, 'RB', 80),
            ('Tomori', 23, 'CB', 84),
            ('Thiaw', 28, 'CB', 81),
            ('Hernández', 19, 'LB', 87),
            ('Reijnders', 14, 'CM', 83),
            ('Bennacer', 4, 'CDM', 83),
            ('Loftus-Cheek', 8, 'CM', 81),
            ('Pulisic', 11, 'RW', 85),
            ('Morata', 7, 'ST', 83),
            ('Leão', 10, 'LW', 87),
        ],
    },
    {
        'name': 'Atlético Madrid',
        'short_name': 'ATM',
        'color': '#CB3524',
        'secondary_color': '#FFFFFF',
        'formation': '3-5-2',
        'rating': 86,
        'players': [
            ('Oblak', 13, 'GK', 88),
            ('Giménez', 2, 'CB', 84),
            ('Witsel', 20, 'CB', 81),
            ('Le Normand', 24, 'CB', 83),
            ('Lino', 12, 'LWB', 82),
            ('Llorente', 14, 'RWB', 84),
            ('De Paul', 5, 'CM', 85),
            ('Koke', 6, 'CDM', 83),
            ('Gallagher', 4, 'CM', 82),
            ('Griezmann', 7, 'ST', 89),
            ('Álvarez', 19, 'ST', 86),
        ],
    },
    {
        'name': 'Borussia Dortmund',
        'short_name': 'BVB',
        'color': '#FDE100',
        'secondary_color': '#111111',
        'formation': '4-3-3',
        'rating': 85,
        'players': [
            ('Kobel', 1, 'GK', 88),
            ('Ryerson', 26, 'RB', 81),
            ('Schlotterbeck', 4, 'CB', 85),
            ('Anton', 3, 'CB', 82),
            ('Bensebaini', 5, 'LB', 79),
            ('Sabitzer', 20, 'CM', 84),
            ('Can', 23, 'CDM', 82),
            ('Brandt', 10, 'CM', 85),
            ('Adeyemi', 27, 'RW', 82),
            ('Guirassy', 9, 'ST', 86),
            ('Gittens', 43, 'LW', 81),
        ],
    },
    {
        'name': 'Chelsea',
        'short_name': 'CHE',
        'color': '#034694',
        'secondary_color': '#FFFFFF',
        'formation': '4-3-3',
        'rating': 85,
        'players': [
            ('Sánchez', 1, 'GK', 81),
            ('James', 24, 'RB', 85),
            ('Fofana', 29, 'CB', 82),
            ('Colwill', 6, 'CB', 82),
            ('Cucurella', 3, 'LB', 82),
            ('Caicedo', 25, 'CDM', 84),
            ('Enzo', 8, 'CM', 84),
            ('Palmer', 20, 'CM', 88),
            ('Madueke', 11, 'RW', 81),
            ('Jackson', 15, 'ST', 82),
            ('Neto', 7, 'LW', 83),
        ],
    },
    {
        'name': 'Manchester United',
        'short_name': 'MUN',
        'color': '#DA291C',
        'secondary_color': '#FBE122',
        'formation': '4-3-3',
        'rating': 84,
        'players': [
            ('Onana', 24, 'GK', 84),
            ('Dalot', 20, 'RB', 82),
            ('De Ligt', 4, 'CB', 84),
            ('Martínez', 6, 'CB', 85),
            ('Shaw', 23, 'LB', 82),
            ('Mainoo', 37, 'CDM', 81),
            ('Fernandes', 8, 'CM', 88),
            ('Ugarte', 25, 'CM', 82),
            ('Diallo', 16, 'RW', 81),
            ('Højlund', 9, 'ST', 82),
            ('Rashford', 10, 'LW', 83),
        ],
    },
    {
        'name': 'Napoli',
        'short_name': 'NAP',
        'color': '#12A0D7',
        'secondary_color': '#FFFFFF',
        'formation': '4-3-3',
        'rating': 85,
        'players': [
            ('Meret', 1, 'GK', 82),
            ('Di Lorenzo', 22, 'RB', 84),
            ('Rrahmani', 13, 'CB', 82),
            ('Buongiorno', 4, 'CB', 84),
            ('Olivera', 17, 'LB', 80),
            ('Anguissa', 99, 'CM', 83),
            ('Lobotka', 68, 'CDM', 85),
            ('McTominay', 8, 'CM', 83),
            ('Politano', 21, 'RW', 82),
            ('Lukaku', 11, 'ST', 85),
            ('Kvaratskhelia', 77, 'LW', 88),
        ],
    },
    {
        'name': 'Bayer Leverkusen',
        'short_name': 'LEV',
        'color': '#E32221',
        'secondary_color': '#111111',
        'formation': '3-5-2',
        'rating': 87,
        'players': [
            ('Hradecky', 1, 'GK', 84),
            ('Tapsoba', 12, 'CB', 85),
            ('Tah', 4, 'CB', 86),
            ('Hincapié', 3, 'CB', 83),
            ('Grimaldo', 20, 'LWB', 87),
            ('Frimpong', 30, 'RWB', 86),
            ('Xhaka', 34, 'CDM', 87),
            ('Palacios', 25, 'CM', 84),
            ('Wirtz', 10, 'CM', 89),
            ('Boniface', 22, 'ST', 85),
            ('Schick', 14, 'ST', 83),
        ],
    },
]


class Command(BaseCommand):
    help = 'Seed the database with 8 football teams and 11 players each for FC Ultimate.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.MIGRATE_HEADING('🏟️  Seeding FC Ultimate database...'))

        teams_created = 0
        players_created = 0

        for team_data in TEAMS_DATA:
            team, created = Team.objects.get_or_create(
                name=team_data['name'],
                defaults={
                    'short_name': team_data['short_name'],
                    'color': team_data['color'],
                    'secondary_color': team_data['secondary_color'],
                    'formation': team_data['formation'],
                    'rating': team_data['rating'],
                },
            )

            status = 'CREATED' if created else 'EXISTS'
            teams_created += int(created)
            self.stdout.write(f"  {'✅' if created else '⏩'} Team: {team.name} [{status}]")

            # Mark first player as captain
            is_first = True
            for player_name, number, position, overall in team_data['players']:
                stats = _make_stats(position, overall)
                player, p_created = Player.objects.get_or_create(
                    team=team,
                    number=number,
                    defaults={
                        'name': player_name,
                        'position': position,
                        'overall': overall,
                        'is_captain': is_first,
                        **stats,
                    },
                )
                if p_created:
                    players_created += 1
                    self.stdout.write(f"      ➕ {player_name} #{number} ({position}, OVR {overall})")
                else:
                    self.stdout.write(f"      ⏩ {player_name} #{number} already exists")
                is_first = False

        self.stdout.write('')
        self.stdout.write(self.style.SUCCESS(
            f'✅ Seeding complete! '
            f'Teams: {teams_created} created, {len(TEAMS_DATA) - teams_created} already existed. '
            f'Players: {players_created} created.'
        ))
