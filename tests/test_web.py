"""Rutas HTTP y contrato de Socket.IO. Necesita torch y whisper instalados (no carga ningún modelo)."""

import io

import pytest

pytest.importorskip("torch")
pytest.importorskip("whisper")

from transcriber import create_app, storage
from transcriber.web.events import parse_num_speakers


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "UPLOAD_DIR", tmp_path)
    return create_app().test_client()


def test_pagina_principal(client):
    res = client.get("/")
    assert res.status_code == 200
    html = res.get_data(as_text=True)
    assert "Transcriptor" in html
    assert "\u2014" not in html  # sin guiones largos en la interfaz


def test_subida(client, tmp_path):
    res = client.post("/upload", data={"archivo": (io.BytesIO(b"datos"), "mi audio.mp3")})
    body = res.get_json()
    assert res.status_code == 200
    assert body["filename"].endswith("_mi_audio.mp3") and len(body["filename"]) == len("12345678_mi_audio.mp3")
    assert body["size"] == 5
    assert (tmp_path / body["filename"]).exists()


def test_subida_sin_archivo(client):
    assert client.post("/upload").status_code == 400


def test_parse_num_speakers():
    assert parse_num_speakers(3) == 3
    assert parse_num_speakers(None) is None
    assert parse_num_speakers(True) is None
    assert parse_num_speakers(11) is None
    assert parse_num_speakers("2") is None


def test_evento_transcribir_pasa_hablantes_y_vocabulario(monkeypatch):
    from transcriber.config import INITIAL_PROMPT
    from transcriber.web import events
    from transcriber.web.extensions import socketio

    jobs = []

    class FakeJob:
        def __init__(self, request, reporter, engine, speakers):
            jobs.append((request, engine))

        def run(self):
            pass

    monkeypatch.setattr(events, "TranscriptionJob", FakeJob)
    app = create_app()
    client = socketio.test_client(app)
    data = {"filename": "../a b.mp3", "fileId": "f1", "numSpeakers": 3, "vocabulario": " SUNAT ,Kubernetes "}
    client.emit("transcribir", data)
    request, engine = jobs[0]
    assert request.filename == "a_b.mp3" and request.num_speakers == 3
    assert engine.prompt == INITIAL_PROMPT + " Términos que pueden aparecer: SUNAT, Kubernetes."
    client.emit("transcribir", {"filename": "a.mp3", "fileId": "f2"})  # cliente antiguo, sin vocabulario
    assert jobs[1][1].prompt == INITIAL_PROMPT


def test_tokens_bloqueados_respetan_el_espanol():
    from whisper.tokenizer import get_tokenizer

    from transcriber.asr.decoding import SPANISH_SAMPLE, build_suppress_tokens

    tok = get_tokenizer(True, num_languages=100, language="es", task="transcribe")
    ids = set(build_suppress_tokens(tok))
    assert not ids & set(tok.encoding.encode(SPANISH_SAMPLE))
    assert set(tok.encoding.encode("中文")) & ids  # el chino sí se bloquea
