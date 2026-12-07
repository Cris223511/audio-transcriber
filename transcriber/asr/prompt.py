"""Prompt de Whisper: estilo fijo más las palabras clave opcionales del usuario."""

from ..config import INITIAL_PROMPT, MAX_VOCABULARY_CHARS
from ..text import clean_chars


def clean_vocabulary(value):
    """Palabras clave escritas por el usuario: separadas por comas, sin caracteres raros y con tope."""
    if not isinstance(value, str):
        return ""
    terms = [" ".join(clean_chars(t).split()) for t in value.replace("\n", ",").split(",")]
    text = ", ".join(t for t in terms if t)
    return text[:MAX_VOCABULARY_CHARS].rstrip(", ")


def build_prompt(vocabulary=""):
    """Prompt de estilo, más las palabras clave si el usuario las indicó (nombres, siglas, términos).

    Whisper usa el prompt como contexto previo: ver los nombres escritos le ayuda a deletrearlos bien.
    """
    if not vocabulary:
        return INITIAL_PROMPT
    return f"{INITIAL_PROMPT} Términos que pueden aparecer: {vocabulary}."
