"""Trabajo de transcripción completo: validar, preparar, transcribir por partes y separar hablantes.

No depende de Socket.IO ni de Whisper: recibe un `reporter` (a dónde van los avisos), un `engine`
(quien transcribe cada parte) y un `speakers` (quien calcula huellas y agrupa). Así se puede probar
con dobles sin GPU.
"""

import os
from dataclasses import dataclass

from .audio.chunks import plan_chunks, read_wav_slice
from .audio.media import get_duration, prepare_audio
from .config import MAX_DURATION
from .storage import cleanup, display_name, job_paths, remove_file
from .text import capitalize_sentence, fmt_time

# Avance: 5 % al validar; las partes reparten 8-96 %; 100 % al terminar
PROGRESS_VALIDATED = 5
PROGRESS_CHUNKS_START = 8
PROGRESS_CHUNKS_SPAN = 88


@dataclass
class JobRequest:
    filename: str  # nombre ya pasado por secure_filename ("" si no era válido)
    num_speakers: int | None = None  # None = automático


class TranscriptionJob:
    def __init__(self, request, reporter, engine, speakers):
        self.request = request
        self.reporter = reporter
        self.engine = engine
        self.speakers = speakers
        self.name = display_name(request.filename)

    def run(self):
        r, name = self.reporter, self.name
        if not self.request.filename:
            r.log("error", "Nombre de archivo inválido")
            r.failed()
            return

        filepath, chunks_dir = job_paths(self.request.filename)
        try:
            r.log("info", f"[{name}] Validando...")
            duration = get_duration(filepath)
            if duration > MAX_DURATION:
                r.log("error", f"[{name}] Excede 3 horas")
                r.failed()
                remove_file(filepath)
                return

            r.log("success", f"[{name}] Duración: {fmt_time(duration)}")
            r.log("info", f"Dispositivo: {self.engine.device.upper()}")
            r.progress(PROGRESS_VALIDATED)

            self.engine.load(notify=lambda msg: r.log("info", msg))
            r.log("success", f"Modelo listo ({self.engine.model_name})")
            diarizer = self._start_diarizer()

            if self._cancelled():
                return
            r.log("info", f"[{name}] Preparando audio...")
            os.makedirs(chunks_dir, exist_ok=True)
            wav_path = os.path.join(chunks_dir, "prepared.wav")
            chunks = plan_chunks(prepare_audio(filepath, wav_path))
            r.log("success", f"[{name}] {len(chunks)} partes")

            finished, hablantes = self._transcribe_chunks(wav_path, chunks, diarizer)
            if not finished:
                return

            if hablantes:
                r.log("success", f"[{name}] Hablantes detectados: {len(set(hablantes))}")
            r.progress(100)
            r.log("success", f"[{name}] Completado ✓")
            r.completed()

        except Exception as e:
            r.log("error", f"[{name}] Error: {e}")
            r.failed()
        finally:
            cleanup(filepath, chunks_dir)

    def _start_diarizer(self):
        """Agrupador de hablantes, o None si el modelo de huellas no carga (se transcribe igual)."""
        try:
            return self.speakers.start(self.request.num_speakers)
        except Exception as e:
            self.reporter.log("warning", f"[{self.name}] Diarización no disponible: {e}")
            return None

    def _cancelled(self):
        if self.reporter.client_gone():
            print(f"[{self.name}] Cliente desconectado: trabajo cancelado")
            return True
        return False

    def _transcribe_chunks(self, wav_path, chunks, diarizer):
        """Transcribe parte por parte y envía cada tanda.

        Devuelve (terminó, etiquetas): terminó es False si el cliente se desconectó; etiquetas es la
        lista final de hablantes, o None si la diarización no está activa.
        """
        r, name = self.reporter, self.name
        next_id = 0
        prev_text = None
        hablantes = None
        for chunk in chunks:
            if self._cancelled():
                return False, None
            idx, total = chunk["index"], chunk["total"]
            r.progress(PROGRESS_CHUNKS_START + int((idx - 1) / total * PROGRESS_CHUNKS_SPAN))
            r.log("info", f"[{name}] Parte {idx}/{total}...")

            audio = read_wav_slice(wav_path, chunk["start"], chunk["end"])
            pieces = self.engine.transcribe_chunk(audio, chunk)

            segmentos = []
            for p in pieces:
                p["text"] = capitalize_sentence(p["text"], prev_text)
                prev_text = p["text"]
                segmentos.append(
                    {"id": next_id, "start": round(p["start"], 2), "end": round(p["end"], 2), "text": p["text"]}
                )
                next_id += 1

            hablantes = None
            if diarizer is not None:
                try:
                    for p in pieces:
                        emb = self.speakers.embed(audio, p["start"] - chunk["start"], p["end"] - chunk["start"])
                        diarizer.add(p["start"], p["end"], emb)
                    hablantes = diarizer.labels()
                except Exception as e:
                    r.log("warning", f"[{name}] Diarización desactivada: {e}")
                    diarizer = None
                    hablantes = None

            r.segments(segmentos, hablantes)
            r.progress(PROGRESS_CHUNKS_START + int(idx / total * PROGRESS_CHUNKS_SPAN))
            r.log("success", f"[{name}] Parte {idx}/{total} ✓ ({len(segmentos)} segmentos)")

        return True, hablantes if diarizer is not None else None
