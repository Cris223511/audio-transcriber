"""Limpieza y normalización del texto que devuelve Whisper."""

import re
import unicodedata

# Caracteres permitidos: tab, salto de línea, ASCII imprimible, Latin-1 y los signos tipográficos
# \u2013 \u2014 ‘ ’ “ ” … € (escritos como escapes). Todo lo demás (CJK, cirílico, �, ...) se descarta.
DISALLOWED_RE = re.compile(r"[^\t\n\x20-\x7e\xa0-\xff\u2013\u2014‘’“”…€]")

_DASH_BETWEEN_DIGITS_RE = re.compile(r"(\d)\s*[\u2013\u2014]\s*(\d)")
_DASH_AT_EDGE_RE = re.compile(r"^\s*[\u2013\u2014]+|[\u2013\u2014]+\s*$")
_DASH_NEXT_TO_PUNCT_RE = re.compile(r"\s*[\u2013\u2014]+\s*(?=[,.;:?!…])|(?<=[,.;:?!…])\s*[\u2013\u2014]+")
_DASH_RE = re.compile(r"\s*[\u2013\u2014]+\s*")

_SENTENCE_END = (".", "?", "!", "…")
_CAPITALIZE_SKIP = "¿¡\"«("


def clean_chars(s):
    """Quita los caracteres fuera de la lista permitida."""
    return DISALLOWED_RE.sub("", s)


def replace_dashes(s):
    """Cambia los guiones largos (\u2013 \u2014) por puntuación simple.

    '10\u201312' -> '10-12' · 'creo \u2014 bueno \u2014 que' -> 'creo, bueno, que' · al inicio, al final o junto a
    otro signo se quitan. Un texto sin guiones largos queda igual.
    """
    s = _DASH_BETWEEN_DIGITS_RE.sub(r"\1-\2", s)
    s = _DASH_AT_EDGE_RE.sub(" ", s)
    s = _DASH_NEXT_TO_PUNCT_RE.sub("", s)
    return _DASH_RE.sub(", ", s)


def sanitize_text(s):
    """Texto final de una pieza: caracteres permitidos, sin guiones largos y con espacios correctos."""
    s = replace_dashes(clean_chars(s))
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r" +([,.;:?!…])", r"\1", s)
    s = re.sub(r"([¿¡]) +", r"\1", s)
    return s.strip()


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def normalize_text(s):
    """Minúsculas, sin tildes y con espacios simples (para comparar frases)."""
    return re.sub(r"\s+", " ", strip_accents(s.lower())).strip()


def normalize_word(w):
    """Palabra en minúsculas, sin tildes ni signos (para detectar repeticiones)."""
    return re.sub(r"[\W_]+", "", strip_accents(w.lower()))


def collapse_repeats(words):
    """Colapsa n-gramas (n=1..8) repetidos seguidos; devuelve (palabras, n.º eliminadas).

    Un mismo n-grama 4+ veces (n=1) o 3+ veces (n>1) seguidas es un bucle de Whisper: se deja una copia.
    """
    keys = [normalize_word(w["word"] if isinstance(w, dict) else w) for w in words]
    kept = list(range(len(words)))
    changed = True
    while changed:
        changed = False
        for n in range(1, 9):
            min_reps = 4 if n == 1 else 3
            out, i = [], 0
            while i < len(kept):
                gram = [keys[j] for j in kept[i : i + n]]
                reps = 1
                if len(gram) == n:
                    while [keys[j] for j in kept[i + reps * n : i + (reps + 1) * n]] == gram:
                        reps += 1
                if reps >= min_reps:
                    out.extend(kept[i : i + n])
                    i += reps * n
                    changed = True
                else:
                    out.append(kept[i])
                    i += 1
            kept = out
    return [words[j] for j in kept], len(words) - len(kept)


def fmt_time(seconds):
    """Segundos -> 'MM:SS' (los minutos pueden pasar de 59)."""
    return f"{int(seconds // 60):02d}:{int(seconds % 60):02d}"


def capitalize_sentence(text, prev_text):
    """Mayúscula inicial si la pieza anterior cerró oración (o es la primera del archivo)."""
    if prev_text is not None and not prev_text.endswith(_SENTENCE_END):
        return text
    i = 0
    while i < len(text) and text[i] in _CAPITALIZE_SKIP:
        i += 1
    if i < len(text) and text[i].islower():
        text = text[:i] + text[i].upper() + text[i + 1 :]
    return text
