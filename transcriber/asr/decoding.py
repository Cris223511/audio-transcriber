"""Parámetros de decodificación de Whisper: prompt, tokens bloqueados y opciones."""

from whisper.tokenizer import get_tokenizer

from ..config import INITIAL_PROMPT, LANGUAGE
from ..text import DISALLOWED_RE
from .model import DEVICE

# Red de seguridad: los tokens de este texto nunca se bloquean. Cubre todos los signos del español,
# incluidos los fragmentos de bytes con que el tokenizador arma letras como ñ, ü o €.
SPANISH_SAMPLE = (
    "Signos del español: á é í ó ú ü ñ Á É Í Ó Ú Ü Ñ ¿ ¡ « » ° º ª “ ” ‘ ’ \u2014 \u2013 … €. "
    "¿Qué tal? ¡Sí, claro! El pingüino y el ñandú. Ángel, Érica, Íñigo, Óscar, Úrsula, Ñuño y GÜEMES. "
    "«Sin prisa», a 30 °C, la 1º y la 2ª vez, “bien” y ‘listo’ \u2014 fin \u2013 ya… Pagó 50 €."
)

_suppress_cache = {}


def build_suppress_tokens(tokenizer):
    """Tokens a bloquear: los que generan caracteres fuera de lo permitido o fragmentos de bytes sueltos."""
    enc = tokenizer.encoding
    ids = set()
    for t in range(tokenizer.eot):
        try:
            b = enc.decode_single_token_bytes(t)
        except KeyError:
            continue
        try:
            s = b.decode("utf-8")
        except UnicodeDecodeError:
            ids.add(t)
            continue
        if DISALLOWED_RE.search(s):
            ids.add(t)
    ids -= set(enc.encode(SPANISH_SAMPLE))
    return sorted(ids)


def get_suppress_tokens(model):
    """Lista de tokens bloqueados para este modelo (se calcula una vez por tipo de tokenizador)."""
    key = (model.is_multilingual, model.num_languages)
    if key not in _suppress_cache:
        tokenizer = get_tokenizer(
            model.is_multilingual,
            num_languages=model.num_languages,
            language=LANGUAGE,
            task="transcribe",
        )
        _suppress_cache[key] = build_suppress_tokens(tokenizer)
    return _suppress_cache[key]


def whisper_params(suppress_ids, **overrides):
    """Opciones de model.transcribe; overrides cambia las que hagan falta (p. ej. al re-transcribir)."""
    params = dict(
        language=LANGUAGE,
        task="transcribe",
        verbose=False,
        initial_prompt=INITIAL_PROMPT,
        carry_initial_prompt=True,  # el prompt se repite en cada ventana de 30 s
        condition_on_previous_text=False,  # evita que un error se arrastre a la ventana siguiente
        temperature=(0.0, 0.2, 0.4, 0.6),
        compression_ratio_threshold=2.4,
        logprob_threshold=-1.0,
        no_speech_threshold=0.6,
        beam_size=5,
        best_of=3,
        word_timestamps=True,
        hallucination_silence_threshold=2.0,
        fp16=DEVICE == "cuda",
        suppress_tokens=[-1, *suppress_ids],
    )
    params.update(overrides)
    return params
