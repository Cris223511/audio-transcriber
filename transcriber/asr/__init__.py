"""Reconocimiento de voz con Whisper.

Solo `engine`, `model` y `decoding` cargan torch y whisper; `prompt`, `filters` y `pieces` no,
así las pruebas pueden usarlos sin GPU ni modelos instalados.
"""
