"""Lectura de archivos de audio y video con ffprobe y ffmpeg."""

import json
import subprocess
import wave

from ..config import SAMPLE_RATE


def get_duration(filepath):
    """Duración en segundos según ffprobe (falla si el archivo no es audio ni video)."""
    result = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", filepath],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(json.loads(result.stdout)["format"]["duration"])


def prepare_audio(filepath, wav_path):
    """Decodifica todo el archivo una sola vez a WAV 16 kHz mono; devuelve la duración en segundos.

    El filtro de 80 Hz quita zumbidos y golpes graves que confunden a Whisper y al VAD.
    """
    result = subprocess.run(
        [
            "ffmpeg", "-nostdin", "-y", "-i", filepath, "-vn",
            "-af", "highpass=f=80", "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le",
            wav_path,
        ],
        capture_output=True,
    )
    if result.returncode != 0:
        lines = result.stderr.decode("utf-8", "replace").strip().splitlines()
        raise RuntimeError(f"ffmpeg no pudo preparar el audio: {lines[-1] if lines else result.returncode}")
    with wave.open(wav_path, "rb") as wf:
        return wf.getnframes() / SAMPLE_RATE
