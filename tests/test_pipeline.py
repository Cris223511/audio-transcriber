"""Trabajo completo con dobles: ffmpeg real, sin Whisper ni GPU."""

import os
import shutil
import time

import numpy as np
import pytest

from transcriber import pipeline, storage
from transcriber.asr.prompt import build_prompt, clean_vocabulary
from transcriber.config import INITIAL_PROMPT
from transcriber.pipeline import JobRequest, TranscriptionJob

needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg") or not shutil.which("ffprobe"), reason="sin ffmpeg")


class Reporter:
    def __init__(self, gone_after=None):
        self.events = []
        self.gone_after = gone_after

    def log(self, tipo, mensaje):
        self.events.append(("log", tipo, mensaje))

    def progress(self, pct):
        self.events.append(("progress", pct))

    def segments(self, segmentos, hablantes):
        self.events.append(("segments", segmentos, hablantes))

    def completed(self):
        self.events.append(("completed",))

    def failed(self):
        self.events.append(("failed",))

    def client_gone(self):
        if self.gone_after is None:
            return False
        self.gone_after -= 1
        return self.gone_after < 0

    def kinds(self):
        return [e[0] for e in self.events]


class Engine:
    device = "cpu"
    model_name = "falso"

    def load(self, notify=None):
        pass

    def transcribe_chunk(self, audio, chunk):
        start = chunk["start"] if chunk["index"] == 1 else chunk["keep_from"]
        return [
            {"start": start + 1.0, "end": start + 3.0, "text": "hola a todos."},
            {"start": start + 4.0, "end": start + 6.0, "text": "vamos a empezar"},
        ]


class Speakers:
    def start(self, num_speakers=None):
        from transcriber.diarization import SpeakerDiarizer

        return SpeakerDiarizer(num_speakers)

    def embed(self, audio, start, end):
        v = np.zeros(256, dtype=np.float32)
        v[int(start) % 2] = 1.0
        return v


class BrokenSpeakers(Speakers):
    def start(self, num_speakers=None):
        raise RuntimeError("sin modelo")


@pytest.fixture
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "UPLOAD_DIR", tmp_path)
    return tmp_path


def run(filename, reporter, speakers=None):
    TranscriptionJob(JobRequest(filename=filename), reporter, Engine(), speakers or Speakers()).run()
    return reporter


@needs_ffmpeg
def test_trabajo_completo(upload_dir, wav_file):
    wav_file(400, "abcd1234_reunion.wav")
    r = run("abcd1234_reunion.wav", Reporter())
    segs = [e for e in r.events if e[0] == "segments"]
    assert len(segs) == 2  # 400 s = 2 partes
    first = segs[0][1]
    assert first[0] == {"id": 0, "start": 1.0, "end": 3.0, "text": "Hola a todos."}
    assert first[1]["text"] == "Vamos a empezar"  # la anterior cerró oración
    assert segs[1][1][0]["id"] == 2  # ids seguidos entre partes
    assert segs[1][1][0]["text"] == "hola a todos."  # la anterior no cerró oración
    assert len(segs[1][2]) == 4  # etiquetas de todos los segmentos
    assert r.events[-1] == ("completed",)
    assert ("progress", 100) in r.events
    assert ("log", "info", "[reunion.wav] Validando...") in r.events
    assert os.listdir(upload_dir) == []  # limpia al terminar


@needs_ffmpeg
def test_sin_diarizacion_sigue_transcribiendo(upload_dir, wav_file):
    wav_file(30, "abcd1234_a.wav")
    r = run("abcd1234_a.wav", Reporter(), BrokenSpeakers())
    assert ("log", "warning", "[a.wav] Diarización no disponible: sin modelo") in r.events
    seg = next(e for e in r.events if e[0] == "segments")
    assert seg[2] is None
    assert r.events[-1] == ("completed",)


@needs_ffmpeg
def test_cliente_desconectado_cancela(upload_dir, wav_file):
    wav_file(800, "abcd1234_b.wav")
    r = run("abcd1234_b.wav", Reporter(gone_after=2))
    assert "completed" not in r.kinds() and "failed" not in r.kinds()
    assert os.listdir(upload_dir) == []


def test_archivo_inexistente_falla(upload_dir):
    r = run("abcd1234_no_existe.wav", Reporter())
    assert r.events[-1] == ("failed",)


def test_nombre_invalido(upload_dir):
    r = run("", Reporter())
    assert r.events == [("log", "error", "Nombre de archivo inválido"), ("failed",)]


@needs_ffmpeg
def test_mas_de_tres_horas(upload_dir, wav_file, monkeypatch):
    wav_file(2, "abcd1234_largo.wav")
    monkeypatch.setattr(pipeline, "get_duration", lambda p: 10801.0)
    r = run("abcd1234_largo.wav", Reporter())
    assert ("log", "error", "[largo.wav] Excede 3 horas") in r.events
    assert r.events[-1] == ("failed",)
    assert os.listdir(upload_dir) == []


def test_purge_stale_solo_borra_lo_viejo(upload_dir):
    old = upload_dir / "abcd1234_viejo.mp3"
    old.write_bytes(b"x")
    old_dir = upload_dir / "chunks_abcd1234_viejo.mp3"
    old_dir.mkdir()
    (old_dir / "prepared.wav").write_bytes(b"x")
    fresh = upload_dir / "abcd1234_nuevo.mp3"
    fresh.write_bytes(b"x")
    past = time.time() - 13 * 3600
    for p in (old, old_dir / "prepared.wav", old_dir):
        os.utime(p, (past, past))
    assert storage.purge_stale(12) == 2
    assert os.listdir(upload_dir) == ["abcd1234_nuevo.mp3"]


def test_vocabulario_y_prompt():
    assert clean_vocabulary(None) == ""
    assert clean_vocabulary("  Kubernetes ,, SUNAT\n María  José 中 ") == "Kubernetes, SUNAT, María José"
    assert len(clean_vocabulary("palabra, " * 100)) <= 200
    assert build_prompt("") == INITIAL_PROMPT
    assert build_prompt("SUNAT") == INITIAL_PROMPT + " Términos que pueden aparecer: SUNAT."
