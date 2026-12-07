"""Instancia única de Socket.IO, compartida por la app y los eventos."""

from flask_socketio import SocketIO

socketio = SocketIO(cors_allowed_origins="*", async_mode="threading")
