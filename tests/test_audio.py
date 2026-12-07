import math

import numpy as np

from transcriber.audio.chunks import plan_chunks, read_wav_slice
from transcriber.audio.vad import merge_speech_regions


def test_plan_chunks_reparte_el_solape_por_su_punto_medio():
    chunks = plan_chunks(800)
    assert [c["index"] for c in chunks] == [1, 2, 3]
    assert chunks[0]["start"] == 0.0 and chunks[0]["keep_until"] == 355
    assert chunks[1]["start"] == 350 and chunks[1]["keep_from"] == 355 and chunks[1]["keep_until"] == 715
    assert chunks[2]["end"] == 800 and chunks[2]["keep_until"] == math.inf


def test_plan_chunks_vacio():
    assert plan_chunks(0) == []


def test_read_wav_slice(wav_file):
    path = wav_file(3)
    audio = read_wav_slice(str(path), 1.0, 2.5)
    assert audio.dtype == np.float32
    assert len(audio) == 24000
    assert np.abs(audio).max() <= 1.0


def test_merge_speech_regions_une_pausas_cortas():
    sr = 16000
    regions = [{"start": 0, "end": 2 * sr}, {"start": 3 * sr, "end": 5 * sr}, {"start": 12 * sr, "end": 13 * sr}]
    assert merge_speech_regions(regions) == [(0.0, 5.0), (12.0, 13.0)]
