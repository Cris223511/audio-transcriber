"""Filtros sobre los segmentos de Whisper: basura, alucinaciones y palabras fuera de la ventana."""

import difflib

from ..config import INITIAL_PROMPT, PROMPT_ECHO_MIN
from ..text import clean_chars, normalize_text

# Frases típicas de alucinación de Whisper (texto normalizado: minúsculas y sin tildes)
HALLUCINATION_PHRASES = (
    "amara.org",
    "subtitulos realizados por",
    "subtitulado por",
    "subtitulos por la comunidad",
    "suscribete",
    "gracias por ver el video",
    "www.",
)

DEFAULT_PROMPT_NORM = normalize_text(INITIAL_PROMPT)


def is_junk_segment(seg, prompt_norm=DEFAULT_PROMPT_NORM):
    """True si el segmento es silencio, una alucinación conocida o una copia del prompt."""
    if seg.get("no_speech_prob", 0.0) > 0.6 and seg.get("avg_logprob", 0.0) < -0.75:
        return True
    text = normalize_text(seg.get("text", ""))
    if any(p in text for p in HALLUCINATION_PHRASES):
        return True
    match = difflib.SequenceMatcher(None, text, prompt_norm, autojunk=False).find_longest_match(
        0, len(text), 0, len(prompt_norm)
    )
    return match.size >= PROMPT_ECHO_MIN


def keep_words(seg, offset, keep_from, keep_until):
    """Palabras del segmento en tiempo absoluto, dentro de la ventana de la parte y saneadas."""
    words = seg.get("words") or [{"word": seg.get("text", ""), "start": seg["start"], "end": seg["end"]}]
    kept = []
    for w in words:
        start = w["start"] + offset
        if not keep_from <= start < keep_until:
            continue
        text = clean_chars(w["word"])  # conserva el espacio inicial para unir palabras
        if text.strip():
            kept.append({"word": text, "start": start, "end": w["end"] + offset})
    return kept
