"""Separación por hablante: huella de voz por pieza + agrupación."""

from . import embedder
from .clustering import SpeakerDiarizer


class SpeakerService:
    """Punto de entrada que usa el pipeline: crea el agrupador y calcula huellas."""

    def start(self, num_speakers=None):
        """Carga el modelo de huellas (lanza excepción si no se puede) y devuelve un agrupador vacío."""
        embedder.get_embedder()
        return SpeakerDiarizer(num_speakers)

    def embed(self, audio, start, end):
        return embedder.embed_piece(audio, start, end)


__all__ = ["SpeakerDiarizer", "SpeakerService"]
