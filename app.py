"""Punto de entrada: `python app.py` inicia el servidor en http://0.0.0.0:5000."""

import os
from pathlib import Path

from transcriber import config, create_app, storage
from transcriber.asr.model import DEVICE, MODEL_NAME, gpu_name
from transcriber.web.dev_reload import start_watcher
from transcriber.web.extensions import socketio

app = create_app()


def main():
    os.makedirs(config.UPLOAD_DIR, exist_ok=True)
    # Con recarga automática, el proceso que atiende es el hijo (WERKZEUG_RUN_MAIN): solo ahí se
    # limpian restos viejos y se vigilan los archivos de la página, para no hacerlo dos veces.
    serving_process = not config.DEBUG or os.environ.get("WERKZEUG_RUN_MAIN") == "true"
    if serving_process:
        print(f"Dispositivo: {DEVICE.upper()}")
        if gpu_name():
            print(f"GPU: {gpu_name()}")
        print(f"Modelo Whisper: {MODEL_NAME}")
        removed = storage.purge_stale()
        if removed:
            print(f"Restos de trabajos anteriores borrados: {removed}")
        if config.DEBUG:
            package_dir = Path(app.root_path)
            start_watcher(socketio, [package_dir / "templates", package_dir / "static"])
    socketio.run(
        app,
        host=config.HOST,
        port=config.PORT,
        debug=config.DEBUG,
        use_reloader=config.DEBUG,
        allow_unsafe_werkzeug=True,
    )


if __name__ == "__main__":
    main()
