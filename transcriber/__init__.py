"""Transcriptor: transcripción de audio y video en español, con separación por hablante."""

from flask import Flask

from . import config

__version__ = "2.0.0"


def create_app():
    """Crea la app Flask con sus rutas y eventos de Socket.IO."""
    from .web import events  # noqa: F401  registra los eventos de Socket.IO
    from .web.extensions import socketio
    from .web.routes import bp

    app = Flask(__name__)
    app.config["SECRET_KEY"] = config.SECRET_KEY
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_UPLOAD_BYTES
    app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0  # el navegador revalida CSS/JS: siempre la última versión
    app.register_blueprint(bp)

    @app.context_processor
    def _inject_version():
        return {"app_version": __version__}

    socketio.init_app(app)
    return app
