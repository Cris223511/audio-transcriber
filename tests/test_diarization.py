import numpy as np

from transcriber.diarization.clustering import SpeakerDiarizer


def unit(v):
    return (v / np.linalg.norm(v)).astype(np.float32)


def build(num_speakers=None, seed=0):
    rng = np.random.default_rng(seed)
    voices = [rng.normal(size=256), rng.normal(size=256)]
    d = SpeakerDiarizer(num_speakers)
    t = 0.0
    truth = []
    for turn in [0, 1, 0, 1, 1, 0]:
        for _ in range(4):
            d.add(t, t + 2.0, unit(voices[turn] + rng.normal(0, 0.3, 256)))
            truth.append(turn)
            t += 2.2
    return d, truth


def test_dos_voces_separadas_automatico():
    d, truth = build()
    assert d.labels() == truth


def test_numero_fijo_de_hablantes():
    d, truth = build(num_speakers=2)
    assert d.labels() == truth


def test_piezas_sin_huella_toman_la_etiqueta_mas_cercana():
    d, _ = build()
    d.add(100.0, 100.3, None)
    labels = d.labels()
    assert labels[-1] == labels[-2]


def test_casos_vacios():
    assert SpeakerDiarizer().labels() == []
    d = SpeakerDiarizer()
    d.add(0, 1, None)
    d.add(1, 2, None)
    assert d.labels() == [0, 0]
