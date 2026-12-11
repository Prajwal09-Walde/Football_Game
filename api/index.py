import os
import sys
import threading
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR / 'backend'
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'football_backend.settings')

import django
from django.core.management import call_command
from django.core.wsgi import get_wsgi_application

django.setup()

_init_lock = threading.Lock()
_initialized = False


def ensure_db_ready():
    """Ensure migrations and seed teams exist on serverless cold starts."""
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        from django.conf import settings
        from game.models import Team

        engine = settings.DATABASES['default']['ENGINE']
        using_ephemeral_sqlite = 'sqlite3' in engine and bool(
            os.environ.get('VERCEL') or os.environ.get('FC_SQLITE_TMP')
        )
        try:
            if using_ephemeral_sqlite:
                call_command('migrate', interactive=False, verbosity=0)
            if Team.objects.count() == 0:
                call_command('seed_data', verbosity=0)
        except Exception:
            call_command('migrate', interactive=False, verbosity=0)
            if Team.objects.count() == 0:
                call_command('seed_data', verbosity=0)
        _initialized = True


_wsgi_app = get_wsgi_application()


def app(environ, start_response):
    ensure_db_ready()
    return _wsgi_app(environ, start_response)


application = app
