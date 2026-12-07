"""Configuración central: rutas, límites del pipeline y variables de entorno."""

import os
import secrets
from pathlib import Path

# Rutas

PROJECT_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = PROJECT_DIR / "uploads"  # carpeta de trabajo temporal (subidas y WAV preparados)

# Servidor

HOST = os.environ.get("TRANSCRIPTOR_HOST", "0.0.0.0")
PORT = int(os.environ.get("TRANSCRIPTOR_PORT", "5000"))
DEBUG = os.environ.get("TRANSCRIPTOR_DEBUG", "1") != "0"  # recarga automática al editar código
SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024  # 2 GB
STALE_UPLOAD_HOURS = 12  # restos de trabajos cortados más viejos que esto se borran al arrancar

# Audio

SAMPLE_RATE = 16000
MAX_DURATION = 10800  # 3 h
CHUNK_DURATION = 360  # segundos por parte
OVERLAP_SEC = 10  # solape entre partes; se reparte por su punto medio
VAD_MERGE_GAP = 4.0  # silencios menores a esto no cortan una región de voz

# Transcripción

LANGUAGE = "es"
PIECE_MAX_GAP = 0.5  # una pausa mayor corta la pieza
PIECE_MAX_SEC = 3.0  # duración máxima de una pieza
MAX_RECOVERIES = 5  # re-transcripciones de segmentos en bucle por parte
RECOVER_PAD = 0.3  # margen alrededor del segmento que se re-transcribe
PROMPT_ECHO_MIN = 30  # caracteres seguidos copiados del prompt para considerar que Whisper lo repitió
MAX_VOCABULARY_CHARS = 200  # tope de las palabras clave que el usuario agrega al prompt

# Prompt neutro: solo marca el estilo (español con puntuación y mayúsculas). No aparece en el texto.
INITIAL_PROMPT = "Esta es una transcripción en español, con puntuación y mayúsculas correctas."

# Modelo de Whisper; si no se indica, se elige según la GPU (ver asr.model.default_model_name)
WHISPER_MODEL = os.environ.get("WHISPER_MODEL") or None

# Hablantes

MAX_SPEAKERS = 10
# Calibrado con voces reales (piezas de 1-3 s): 0.6 separa de más a un mismo hablante; 0.75 mezcla voces
SPEAKER_THRESHOLD = float(os.environ.get("SPEAKER_THRESHOLD", "0.7"))
