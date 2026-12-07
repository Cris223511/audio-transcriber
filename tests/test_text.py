from transcriber.text import (
    capitalize_sentence,
    clean_chars,
    collapse_repeats,
    fmt_time,
    normalize_text,
    normalize_word,
    replace_dashes,
    sanitize_text,
)


def test_clean_chars_quita_caracteres_fuera_del_espanol():
    assert clean_chars("hola 中文 Жизнь �ñandú €") == "hola   ñandú €"


def test_sanitize_text_arregla_espacios_y_signos():
    assert sanitize_text("  ¿ Qué  tal ?  ¡ Bien !  ") == "¿Qué tal? ¡Bien!"
    assert sanitize_text("uno , dos ; tres …") == "uno, dos; tres…"


def test_sanitize_text_cambia_guiones_largos_por_puntuacion_simple():
    assert sanitize_text("creo \u2014 bueno \u2014 que sí") == "creo, bueno, que sí"
    assert sanitize_text("páginas 10\u201312") == "páginas 10-12"
    assert sanitize_text("\u2014 Hola") == "Hola"
    assert sanitize_text("y entonces \u2014") == "y entonces"
    assert sanitize_text("bueno \u2014, dijo") == "bueno, dijo"
    assert sanitize_text("listo. \u2014 Sigamos") == "listo. Sigamos"


def test_replace_dashes_no_toca_texto_sin_guiones_largos():
    s = "Texto normal, con guion-corto y 10-12."
    assert replace_dashes(s) == s


def test_normalizaciones():
    assert normalize_text("  Árbol   ÑANDÚ ") == "arbol nandu"
    assert normalize_word("¿Qué?") == "que"


def test_collapse_repeats_deja_una_copia_del_bucle():
    words = ["hola"] * 5 + ["y", "la", "casa", "y", "la", "casa", "y", "la", "casa", "fin"]
    kept, removed = collapse_repeats(words)
    assert kept == ["hola", "y", "la", "casa", "fin"]
    assert removed == 10


def test_collapse_repeats_respeta_repeticiones_naturales():
    words = ["no", "no", "no", "sé"]  # 3 veces una palabra no es bucle (hacen falta 4)
    assert collapse_repeats(words) == (words, 0)


def test_capitalize_sentence():
    assert capitalize_sentence("hola", None) == "Hola"
    assert capitalize_sentence("¿qué tal?", "Listo.") == "¿Qué tal?"
    assert capitalize_sentence("y luego", "entonces") == "y luego"


def test_fmt_time():
    assert fmt_time(0) == "00:00"
    assert fmt_time(75.9) == "01:15"
    assert fmt_time(3725) == "62:05"
