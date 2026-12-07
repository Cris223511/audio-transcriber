"""División del audio en partes con solape y lectura de cada parte."""

import math
import wave

import numpy as np

from ..config import CHUNK_DURATION, OVERLAP_SEC, SAMPLE_RATE


def plan_chunks(total, chunk_sec=CHUNK_DURATION, overlap=OVERLAP_SEC):
    """Partes con solape; la ventana keep_from/keep_until reparte el solape por su punto medio.

    Cada palabra se conserva solo en la parte cuya ventana contiene su inicio, así el solape
    no duplica texto.
    """
    n = math.ceil(total / chunk_sec) if total > 0 else 0
    chunks = []
    for i in range(n):
        chunks.append(
            {
                "index": i + 1,
                "total": n,
                "start": 0.0 if i == 0 else i * chunk_sec - overlap,
                "end": min(total, (i + 1) * chunk_sec),
                "keep_from": 0.0 if i == 0 else i * chunk_sec - overlap / 2,
                "keep_until": (i + 1) * chunk_sec - overlap / 2 if i < n - 1 else math.inf,
            }
        )
    return chunks


def read_wav_slice(wav_path, start, end):
    """Muestras float32 en [-1, 1] del tramo [start, end) del WAV preparado."""
    with wave.open(wav_path, "rb") as wf:
        a = int(round(start * SAMPLE_RATE))
        b = min(wf.getnframes(), int(round(end * SAMPLE_RATE)))
        wf.setpos(a)
        data = wf.readframes(max(0, b - a))
    return np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0
