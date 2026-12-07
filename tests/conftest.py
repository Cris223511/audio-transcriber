import os
import sys
import wave
from pathlib import Path

import numpy as np
import pytest

os.environ.setdefault("CUDA_VISIBLE_DEVICES", "")  # las pruebas nunca usan la GPU
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

SR = 16000


def write_wav(path, seconds, freq=220.0, amp=0.3):
    t = np.arange(int(seconds * SR)) / SR
    pcm = (amp * np.sin(2 * np.pi * freq * t) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    return path


@pytest.fixture
def wav_file(tmp_path):
    return lambda seconds, name="audio.wav": write_wav(tmp_path / name, seconds)
