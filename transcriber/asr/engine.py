"""Motor de transcripción: una parte de audio -> piezas de texto limpias con tiempos absolutos."""

from ..audio.vad import speech_clips
from ..config import MAX_RECOVERIES, RECOVER_PAD, SAMPLE_RATE
from ..text import collapse_repeats, normalize_text
from .decoding import get_suppress_tokens, whisper_params
from .filters import is_junk_segment, keep_words
from .model import DEVICE, MODEL_NAME, get_model, gpu_lock
from .pieces import build_pieces
from .prompt import build_prompt


class WhisperEngine:
    """Envuelve el modelo Whisper compartido. Una instancia por trabajo; el modelo se carga una sola vez."""

    device = DEVICE
    model_name = MODEL_NAME

    def __init__(self, vocabulary=""):
        self.prompt = build_prompt(vocabulary)
        self._prompt_norm = normalize_text(self.prompt)
        self._model = None
        self._suppress_ids = None

    def load(self, notify=None):
        """Carga el modelo (si hace falta) y la lista de tokens bloqueados."""
        self._model = get_model(notify=notify)
        self._suppress_ids = get_suppress_tokens(self._model)

    def transcribe_chunk(self, audio, chunk):
        """Transcribe una parte (array float32 a 16 kHz) y devuelve sus piezas."""
        clips = speech_clips(audio)
        if clips is not None and not clips:
            return []  # sin voz: no se usa Whisper
        params = whisper_params(self._suppress_ids, initial_prompt=self.prompt)
        if clips:
            # Whisper solo tiene len(audio)//160 frames de mel:
            # un fin de clip más allá hace que transcribe() no termine nunca
            limit = (len(audio) // 160) / 100.0
            params["clip_timestamps"] = [round(min(t, limit), 3) for clip in clips for t in clip]
        with gpu_lock:
            result = self._model.transcribe(audio, **params)
        return self._postprocess(audio, chunk, result.get("segments", []))

    def _postprocess(self, audio, chunk, segments):
        """Filtra segmentos, recorta a la ventana de la parte, colapsa bucles y arma las piezas."""
        groups = []
        recoveries = 0
        for seg in segments:
            if is_junk_segment(seg, self._prompt_norm):
                continue
            words = keep_words(seg, chunk["start"], chunk["keep_from"], chunk["keep_until"])
            if not words:
                continue
            collapsed, removed = collapse_repeats(words)
            # Más de la mitad repetida: Whisper se atascó; se re-transcribe solo ese tramo
            if len(words) >= 6 and removed > 0.5 * len(words) and recoveries < MAX_RECOVERIES:
                recoveries += 1
                recovered = self._recover(audio, seg, chunk)
                if recovered is not None:
                    groups.extend(recovered)
                    continue
            groups.append(collapsed)
        return build_pieces(groups)

    def _recover(self, audio, seg, chunk):
        """Re-transcribe un segmento atascado en bucle, sin prompt; devuelve grupos de palabras o None."""
        s = max(0.0, seg["start"] - RECOVER_PAD)
        e = min(len(audio) / SAMPLE_RATE, seg["end"] + RECOVER_PAD)
        piece = audio[int(s * SAMPLE_RATE) : int(e * SAMPLE_RATE)]
        if len(piece) == 0:
            return None
        params = whisper_params(
            self._suppress_ids,
            initial_prompt=None,
            carry_initial_prompt=False,
            temperature=(0.0, 0.2, 0.4),
            compression_ratio_threshold=2.0,
        )
        try:
            with gpu_lock:
                result = self._model.transcribe(piece, **params)
        except Exception:
            return None
        groups, total, removed = [], 0, 0
        for rseg in result.get("segments", []):
            if is_junk_segment(rseg, self._prompt_norm):
                continue
            words = keep_words(rseg, chunk["start"] + s, chunk["keep_from"], chunk["keep_until"])
            words, rem = collapse_repeats(words)
            total += len(words) + rem
            removed += rem
            if words:
                groups.append(words)
        # Si la re-transcripción también se repite (> 20 %), se queda la versión colapsada original
        if total == 0 or removed > 0.2 * total:
            return None
        return groups
