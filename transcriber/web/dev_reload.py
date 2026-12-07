"""Modo desarrollo: avisa al navegador para que recargue cuando cambian la plantilla o los estáticos."""

import os
import threading
import time

WATCHED_EXTENSIONS = (".html", ".css", ".js", ".svg")


def start_watcher(socketio, folders, interval=0.5):
    """Revisa las carpetas cada `interval` s y emite 'dev_reload' a todos los clientes si algo cambió."""
    watched: dict[str, float] = {}

    def _watch():
        while True:
            for folder in folders:
                for root, _, files in os.walk(folder):
                    for fname in files:
                        if not fname.endswith(WATCHED_EXTENSIONS):
                            continue
                        path = os.path.join(root, fname)
                        try:
                            mtime = os.path.getmtime(path)
                            if path in watched and watched[path] != mtime:
                                socketio.emit("dev_reload")  # sin `to` llega a todos los clientes
                            watched[path] = mtime
                        except OSError:
                            pass
            time.sleep(interval)

    threading.Thread(target=_watch, daemon=True).start()
