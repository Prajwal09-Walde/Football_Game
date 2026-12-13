"""
URL configuration for football_backend project.
"""

import mimetypes
from pathlib import Path

from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse, JsonResponse
from django.urls import path, include, re_path


def serve_spa(request):
    """Serve built Vite assets/SPA when Django handles root traffic, or API summary."""
    dist_dir = Path(settings.FRONTEND_DIST_DIR).resolve()
    if dist_dir.exists():
        rel_path = request.path.lstrip('/')
        if rel_path:
            candidate = (dist_dir / rel_path).resolve()
            if dist_dir in candidate.parents and candidate.is_file():
                ctype, _ = mimetypes.guess_type(str(candidate))
                return HttpResponse(candidate.read_bytes(), content_type=ctype or 'application/octet-stream')
        index_file = dist_dir / 'index.html'
        if index_file.exists():
            return HttpResponse(index_file.read_text(encoding='utf-8'), content_type='text/html')

    return JsonResponse({
        'service': 'FC Ultimate 27 API',
        'api': '/api/',
        'admin': '/admin/',
    })


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('game.urls')),
    re_path(r'^(?!api/|admin/|static/).*$', serve_spa),
]
