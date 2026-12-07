"""Carpeta de trabajo temporal: archivos subidos y su WAV preparado, que se borran al terminar."""

import os
import re
import shutil
import time
from uuid import uuid4

from werkzeug.utils import secure_filename

from .config import STALE_UPLOAD_HOURS, UPLOAD_DIR

_PREFIX_RE = re.compile(r"^[0-9a-f]{8}_")


def save_upload(file_storage):
    """Guarda el archivo subido como '<8 hex>_<nombre seguro>'; devuelve (nombre, tamaño en bytes)."""
    filename = f"{uuid4().hex[:8]}_{secure_filename(file_storage.filename) or 'audio'}"
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    filepath = os.path.join(UPLOAD_DIR, filename)
    file_storage.save(filepath)
    return filename, os.path.getsize(filepath)


def job_paths(filename):
    """(archivo subido, carpeta de trabajo) de un nombre ya validado con secure_filename."""
    return os.path.join(UPLOAD_DIR, filename), os.path.join(UPLOAD_DIR, f"chunks_{filename}")


def display_name(filename):
    """Nombre sin el prefijo aleatorio, para mostrar en el registro."""
    return _PREFIX_RE.sub("", filename)


def remove_file(filepath):
    try:
        os.remove(filepath)
    except OSError:
        pass


def cleanup(filepath, chunks_dir):
    """Borra el archivo subido y la carpeta de trabajo (sin fallar si ya no existen)."""
    remove_file(filepath)
    try:
        for f in os.listdir(chunks_dir):
            os.remove(os.path.join(chunks_dir, f))
        os.rmdir(chunks_dir)
    except OSError:
        pass


def _newest_mtime(path):
    if not os.path.isdir(path):
        return os.path.getmtime(path)
    times = [os.path.getmtime(path)]
    times += [os.path.getmtime(os.path.join(path, f)) for f in os.listdir(path)]
    return max(times)


def purge_stale(max_age_hours=STALE_UPLOAD_HOURS):
    """Borra restos de trabajos que se cortaron (reinicio o cierre del servidor a mitad de una transcripción).

    Solo toca lo que lleva más de max_age_hours sin cambios, para no tocar un trabajo en curso de
    otra instancia. Devuelve cuántos elementos borró.
    """
    if not os.path.isdir(UPLOAD_DIR):
        return 0
    limit = time.time() - max_age_hours * 3600
    removed = 0
    for name in os.listdir(UPLOAD_DIR):
        path = os.path.join(UPLOAD_DIR, name)
        try:
            if _newest_mtime(path) >= limit:
                continue
            if os.path.isdir(path):
                shutil.rmtree(path)
            else:
                os.remove(path)
            removed += 1
        except OSError:
            pass
    return removed
