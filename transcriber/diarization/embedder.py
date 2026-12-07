"""Huella de voz por pieza: WeSpeaker ResNet34-LM en ONNX (vector de 256 valores, normalizado)."""

import os
import threading

import numpy as np

from ..config import SAMPLE_RATE

EMBED_REPO = "Wespeaker/wespeaker-voxceleb-resnet34-LM"
EMBED_FILE = "voxceleb_resnet34_LM.onnx"

MIN_EMBED_SEC = 0.4  # piezas más cortas no reciben huella
TARGET_EMBED_SEC = 1.0  # piezas cortas se amplían a este mínimo, centradas

_embedder = None
_embedder_lock = threading.Lock()


class SpeakerEmbedder:
    def __init__(self, model_path):
        import onnxruntime as ort
        import torchaudio.compliance.kaldi as kaldi

        self._kaldi = kaldi
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = min(4, os.cpu_count() or 1)
        providers = ["CPUExecutionProvider"]
        if "CUDAExecutionProvider" in ort.get_available_providers():
            providers.insert(0, "CUDAExecutionProvider")
        self.session = ort.InferenceSession(model_path, sess_options=opts, providers=providers)
        self.input_name = self.session.get_inputs()[0].name  # "feats" [B, T, 80]

    def embed(self, audio):
        """Huella L2-normalizada (256,) de un array float32 mono a 16 kHz, o None si sale inválida."""
        import torch

        wav = torch.from_numpy(np.ascontiguousarray(audio, dtype=np.float32)).unsqueeze(0)
        feats = self._kaldi.fbank(
            wav * 32768,
            num_mel_bins=80,
            frame_length=25,
            frame_shift=10,
            dither=0.0,
            sample_frequency=SAMPLE_RATE,
            window_type="hamming",
            use_energy=False,
        )
        feats = feats - feats.mean(dim=0, keepdim=True)  # CMN por enunciado
        feats = feats.unsqueeze(0).numpy().astype(np.float32)
        emb = self.session.run(None, {self.input_name: feats})[0][0]
        norm = float(np.linalg.norm(emb))
        if not np.isfinite(norm) or norm == 0.0:
            return None
        return (emb / norm).astype(np.float32)


def get_embedder():
    """Carga el modelo la primera vez (~26 MB, caché de Hugging Face) y lo reutiliza."""
    global _embedder
    with _embedder_lock:
        if _embedder is None:
            os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
            from huggingface_hub import hf_hub_download

            path = hf_hub_download(EMBED_REPO, EMBED_FILE)
            _embedder = SpeakerEmbedder(path)
    return _embedder


def embed_piece(audio, start, end, sr=SAMPLE_RATE):
    """Huella de la pieza [start, end] (segundos relativos al array) o None si es muy corta."""
    if end - start < MIN_EMBED_SEC:
        return None
    if end - start < TARGET_EMBED_SEC:
        mid = (start + end) / 2
        start, end = mid - TARGET_EMBED_SEC / 2, mid + TARGET_EMBED_SEC / 2
    a = max(0, int(start * sr))
    b = min(len(audio), int(end * sr))
    if b - a < int(MIN_EMBED_SEC * sr):
        return None
    return get_embedder().embed(audio[a:b])
