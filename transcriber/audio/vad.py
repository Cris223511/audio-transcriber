"""Detección de voz (Silero VAD de faster-whisper, opcional) para saltar silencios largos."""

import threading

from ..config import SAMPLE_RATE, VAD_MERGE_GAP

_vad = None
_vad_lock = threading.Lock()


def _get_vad():
    """(VadOptions, get_speech_timestamps) o None si faster-whisper no está instalado."""
    # Import diferido: faster_whisper arrastra ctranslate2/transformers (~5 s)
    global _vad
    with _vad_lock:
        if _vad is None:
            try:
                from faster_whisper.vad import VadOptions, get_speech_timestamps

                _vad = (VadOptions, get_speech_timestamps)
            except Exception:
                _vad = False
    return _vad or None


def merge_speech_regions(regions, sr=SAMPLE_RATE, max_gap=VAD_MERGE_GAP):
    """Une regiones de voz (en muestras) separadas por < max_gap s; devuelve [(inicio, fin)] en segundos."""
    clips = []
    for r in regions:
        s, e = r["start"] / sr, r["end"] / sr
        if clips and s - clips[-1][1] < max_gap:
            clips[-1][1] = max(clips[-1][1], e)
        else:
            clips.append([s, e])
    return [(s, e) for s, e in clips]


def speech_clips(audio):
    """Clips con voz de la parte; [] = sin voz; None = VAD no disponible (procesar toda la parte)."""
    vad = _get_vad()
    if vad is None:
        return None
    VadOptions, get_speech_timestamps = vad
    try:
        regions = get_speech_timestamps(
            audio,
            vad_options=VadOptions(onset=0.4, offset=0.3, min_silence_duration_ms=1000, speech_pad_ms=400),
            sampling_rate=SAMPLE_RATE,
        )
    except Exception:
        return None
    return merge_speech_regions(regions)
