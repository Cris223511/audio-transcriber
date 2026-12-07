"""Dispositivo y carga del modelo Whisper (una sola instancia compartida)."""

import threading

import torch
import whisper

from ..config import WHISPER_MODEL

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


def default_model_name():
    """'turbo' con una GPU de 6 GB o más; si no, 'small'."""
    if DEVICE == "cuda":
        try:
            if torch.cuda.get_device_properties(0).total_memory >= 6 * 1024**3:
                return "turbo"
        except Exception:
            pass
    return "small"


MODEL_NAME = WHISPER_MODEL or default_model_name()

gpu_lock = threading.Lock()  # serializa todas las llamadas a model.transcribe (una a la vez entre clientes)

_model = None
_model_lock = threading.Lock()


def get_model(notify=None):
    """Carga el modelo la primera vez (se descarga si no está en caché) y lo reutiliza después."""
    global _model
    with _model_lock:
        if _model is None:
            msg = f"Cargando modelo Whisper '{MODEL_NAME}' (la primera vez se descarga y puede tardar)..."
            print(msg)
            if notify:
                notify(msg)
            _model = whisper.load_model(MODEL_NAME, device=DEVICE)
    return _model


def gpu_name():
    return torch.cuda.get_device_name(0) if DEVICE == "cuda" else None
