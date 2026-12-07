"""Rutas HTTP: la página y la subida de archivos."""

from flask import Blueprint, render_template, request

from ..storage import save_upload

bp = Blueprint("web", __name__)


@bp.route("/")
def index():
    return render_template("index.html")


@bp.route("/upload", methods=["POST"])
def upload():
    """Recibe el archivo (campo 'archivo') y devuelve {filename, size}; la transcripción se pide aparte."""
    if "archivo" not in request.files:
        return {"error": "No hay archivo"}, 400
    archivo = request.files["archivo"]
    if not archivo.filename:
        return {"error": "Archivo vacío"}, 400
    filename, size = save_upload(archivo)
    return {"filename": filename, "size": size}
