import math

from transcriber.asr.filters import is_junk_segment, keep_words
from transcriber.asr.pieces import build_pieces
from transcriber.config import INITIAL_PROMPT


def seg(text, **kw):
    return {"text": text, "start": 0.0, "end": 2.0, "no_speech_prob": 0.1, "avg_logprob": -0.2} | kw


def test_is_junk_segment():
    assert is_junk_segment(seg(" Subtítulos realizados por la comunidad de Amara.org"))
    assert is_junk_segment(seg(" " + INITIAL_PROMPT))
    assert is_junk_segment(seg(" algo", no_speech_prob=0.9, avg_logprob=-1.0))
    assert not is_junk_segment(seg(" Hola, ¿cómo están todos?"))


def test_keep_words_ventana_y_tiempo_absoluto():
    s = seg(" a b c", words=[
        {"word": " a", "start": 0.0, "end": 0.4},
        {"word": " b", "start": 1.0, "end": 1.4},
        {"word": " 中", "start": 1.5, "end": 1.6},
        {"word": " c", "start": 2.0, "end": 2.4},
    ])
    kept = keep_words(s, offset=100.0, keep_from=100.5, keep_until=math.inf)
    assert [w["word"] for w in kept] == [" b", " c"]
    assert kept[0]["start"] == 101.0


def test_build_pieces_corta_por_pausa_y_duracion():
    words = [
        {"word": " hola", "start": 0.0, "end": 0.4},
        {"word": " qué", "start": 0.5, "end": 0.8},
        {"word": " tal", "start": 2.0, "end": 2.3},  # pausa > 0,5 s
    ]
    long = [{"word": f" w{i}", "start": 10 + i * 0.5, "end": 10 + i * 0.5 + 0.4} for i in range(10)]
    pieces = build_pieces([words, long])
    assert pieces[0] == {"start": 0.0, "end": 0.8, "text": "hola qué"}
    assert pieces[1]["text"] == "tal"
    assert all(p["end"] - p["start"] <= 3.0 for p in pieces)
