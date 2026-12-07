"""Eventos de Socket.IO: el navegador pide transcribir y recibe avisos, avance y segmentos."""

from flask import request
from flask_socketio import emit
from werkzeug.utils import secure_filename

from ..asr.engine import WhisperEngine
from ..asr.prompt import clean_vocabulary
from ..config import MAX_SPEAKERS
from ..diarization import SpeakerService
from ..pipeline import JobRequest, TranscriptionJob
from .extensions import socketio


def parse_num_speakers(value):
    """Entero 1..10 = número fijo de hablantes; cualquier otra cosa = automático (None)."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if 1 <= value <= MAX_SPEAKERS else None


class SocketReporter:
    """Envía los avisos del trabajo solo al cliente que lo pidió (emit dentro del evento)."""

    def __init__(self, file_id, sid, namespace):
        self.file_id = file_id
        self.sid = sid
        self.namespace = namespace

    def log(self, tipo, mensaje):
        emit("log", {"tipo": tipo, "mensaje": mensaje})

    def progress(self, porcentaje):
        emit("archivo_progreso", {"fileId": self.file_id, "porcentaje": porcentaje})

    def segments(self, segmentos, hablantes):
        emit("transcripcion_segmentos", {"fileId": self.file_id, "segmentos": segmentos, "hablantes": hablantes})

    def completed(self):
        emit("archivo_completado", {"fileId": self.file_id})

    def failed(self):
        emit("archivo_error", {"fileId": self.file_id})

    def client_gone(self):
        # El cliente marca el trabajo como error al desconectarse: seguir solo gastaría GPU
        return self.sid is not None and not socketio.server.manager.is_connected(self.sid, self.namespace)


@socketio.on("transcribir")
def handle_transcripcion(data):
    """data: {filename, fileId, numSpeakers (null = auto), vocabulario (opcional)}."""
    data = data if isinstance(data, dict) else {}
    filename = secure_filename(str(data.get("filename") or ""))
    file_id = data.get("fileId") or filename
    try:
        sid, namespace = request.sid, request.namespace or "/"
    except RuntimeError:  # llamada fuera de un evento de Socket.IO (pruebas)
        sid, namespace = None, "/"

    job = TranscriptionJob(
        JobRequest(filename=filename, num_speakers=parse_num_speakers(data.get("numSpeakers"))),
        reporter=SocketReporter(file_id, sid, namespace),
        engine=WhisperEngine(vocabulary=clean_vocabulary(data.get("vocabulario"))),
        speakers=SpeakerService(),
    )
    job.run()
