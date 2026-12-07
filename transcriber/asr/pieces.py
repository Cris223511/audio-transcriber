"""Armado de las piezas de texto (<= 3 s) que se envían al navegador."""

from ..config import PIECE_MAX_GAP, PIECE_MAX_SEC
from ..text import sanitize_text


def build_pieces(groups):
    """groups: una lista de palabras (tiempos absolutos) por segmento de Whisper -> piezas <= 3 s.

    Una pieza se corta al cambiar de segmento, tras una pausa > 0,5 s o al pasar de 3 s. Piezas
    cortas permiten asignar cada tramo a su hablante.
    """
    raw = []
    for words in groups:
        cur = []
        for w in words:
            if cur and (
                w["start"] - cur[-1]["end"] > PIECE_MAX_GAP
                or w["end"] - cur[0]["start"] > PIECE_MAX_SEC
            ):
                raw.append(cur)
                cur = []
            cur.append(w)
        if cur:
            raw.append(cur)
    pieces = []
    for ws in raw:
        text = sanitize_text("".join(w["word"] for w in ws))
        if text:
            pieces.append({"start": ws[0]["start"], "end": max(w["end"] for w in ws), "text": text})
    return pieces
