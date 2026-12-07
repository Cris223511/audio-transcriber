<p align="center">
  <img src="assets/logo/logo.png" alt="logo de Transcriptor" width="120">
</p>

<h1 align="center">Transcriptor</h1>

<p align="center">
  <b>Convierte audio y video en español a texto, separado por hablante y con sus tiempos.</b>
  Sirve para reuniones de trabajo, clases, conferencias, entrevistas, videos o cualquier grabación.
  <i>Funciona en tu propia computadora: los archivos no salen a ningún servicio externo.</i>
</p>

<p align="center">
  <a href="README.md">Español</a> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/Cris223511/audio-transcriber/actions/workflows/ci.yml"><img src="https://github.com/Cris223511/audio-transcriber/actions/workflows/ci.yml/badge.svg" alt="estado de la integración continua"></a>
  <img src="https://img.shields.io/badge/versi%C3%B3n-2.0.0-1f9c7e" alt="versión 2.0.0">
  <img src="https://img.shields.io/badge/Python-3.10+-1f9c7e" alt="python 3.10 o superior">
  <img src="https://img.shields.io/badge/Whisper-OpenAI-1f9c7e" alt="whisper de openai">
  <img src="https://img.shields.io/badge/Flask-3-1f9c7e" alt="flask 3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-green" alt="licencia MIT"></a>
</p>

---

## Vista previa

<p align="center">
  <img src="assets/screenshots/escritorio.png" alt="transcripción de una reunión separada por hablante" width="100%">
</p>

<p align="center">
  <img src="assets/screenshots/formato.png" alt="ventana para elegir el formato de salida" width="70%">
  <img src="assets/screenshots/movil.png" alt="la página en un teléfono" width="26%">
</p>

## Características

- **Separación por hablante.** Cada intervención aparece con su número, su hablante y su rango de tiempo. El número de hablantes se detecta solo o se indica a mano si se conoce.
- **Dos formatos de salida.** *Por hablante*, con un párrafo por cada turno, o *Clásico*, en bloques fijos de 30 segundos. El formato se cambia en cualquier momento y el texto se vuelve a armar sin transcribir otra vez.
- **Palabras clave.** Un campo opcional para escribir nombres propios, siglas o términos técnicos, como «Kubernetes» o «SUNAT». Whisper los recibe como pista y los escribe bien.
- **Muchos formatos de entrada.** MP3, MP4, M4A, WAV, OGG, Opus, WebM, FLAC, AAC, MOV y MKV, de hasta 2 GB y 3 horas.
- **Texto en vivo.** Los segmentos aparecen mientras avanza la transcripción, con el porcentaje y un registro de cada paso.
- **Modo individual y cola.** Un archivo a la vez o varios en fila, que se procesan uno tras otro, cada uno en su pestaña.
- **Edición.** El texto de cada pestaña se puede corregir a mano. Una pestaña editada conserva su texto aunque se cambie el formato.
- **Descargas.** En TXT o en PDF A4 con formato y numeración de páginas, de una pestaña o de todas a la vez.
- **Nada se pierde al recargar.** Las transcripciones, los archivos pendientes de la cola y los ajustes se guardan en el navegador.
- **Español bien escrito.** Puntuación y mayúsculas correctas, sin caracteres de otros alfabetos, sin guiones largos y sin las frases que Whisper inventa en los silencios («Subtítulos realizados por...», «Gracias por ver el video»).
- **Diseño adaptable.** La página se usa igual en una pantalla grande, en una tableta o en un teléfono.

## Cómo funciona

El navegador sube el archivo al servidor y pide la transcripción por Socket.IO. El servidor valida el archivo con `ffprobe` y lo convierte una sola vez con FFmpeg a WAV de 16 kHz en mono, con un filtro que quita los zumbidos graves.

El audio se procesa en partes de 6 minutos que se solapan 10 segundos, para que ninguna palabra quede cortada entre dos partes. En cada parte, el detector de voz Silero salta los silencios largos y Whisper transcribe solo donde hay voz. Después se descartan los segmentos inventados, se corrigen las repeticiones en bucle (volviendo a transcribir ese tramo si hace falta) y el texto se divide en piezas de hasta 3 segundos.

Cada pieza recibe una huella de voz calculada con el modelo WeSpeaker ResNet34. Con todas las huellas se agrupa a las personas por parecido, se unen los grupos demasiado pequeños y se suavizan los cambios sueltos de hablante. Este agrupamiento se repite al terminar cada parte, así que las etiquetas de lo ya mostrado pueden corregirse a medida que llega más audio.

El servidor envía solo los segmentos y las etiquetas. El formato final lo arma la página, por eso cambiar de formato es instantáneo. Al terminar, el servidor borra el archivo subido y sus temporales.

## Consejos para más precisión

- **Escribe las palabras clave** cuando el audio tenga nombres de personas, marcas, siglas o términos de tu área.
- **Indica el número de hablantes** si lo sabes. La separación es más exacta que con la detección automática.
- **Usa una GPU NVIDIA** de 6 GB o más. Con ella se usa el modelo `turbo`, más preciso que `small`. El modelo también se puede elegir con `WHISPER_MODEL`.
- **Graba con buen micrófono** y sin música de fondo. Es lo que más mejora el resultado.

## Límites

- **Solo español.** El idioma, el texto de muestra y los caracteres permitidos están pensados para el español. Otros idiomas requieren cambiar `transcriber/config.py` y `transcriber/asr/decoding.py`.
- **Tres horas y 2 GB por archivo.** Los archivos más largos se rechazan al validar.
- **Una transcripción a la vez.** Si dos personas usan el mismo servidor, la segunda espera a que termine la primera, porque ambas comparten la GPU.
- **Velocidad.** Sin GPU la transcripción funciona, pero es mucho más lenta y usa el modelo `small`, menos preciso.
- **Hablantes muy parecidos.** Dos voces muy similares, o una persona que habla muy poco, pueden quedar en el mismo grupo.

## Instalación

Se requiere **Python 3.10** o superior y **FFmpeg** (con `ffmpeg` y `ffprobe` en el PATH).

```
git clone https://github.com/Cris223511/audio-transcriber.git
cd audio-transcriber
pip install -r requirements.txt
python app.py
```

La página queda en `http://localhost:5000` y también en la IP de la computadora dentro de la red local. Con una GPU NVIDIA conviene instalar `torch` y `torchaudio` desde [pytorch.org](https://pytorch.org/get-started/locally/) con la versión de CUDA que corresponda.

Los modelos se descargan solos la primera vez que se usan: Whisper en `~/.cache/whisper` y WeSpeaker (unos 26 MB) en la caché de Hugging Face.

| Comando | Qué hace |
| ------- | -------- |
| `python app.py` | Inicia el servidor. En modo desarrollo se reinicia al editar el código y la página se recarga al editar sus archivos. |
| `pip install -r requirements-dev.txt` | Instala además las herramientas de pruebas y de estilo. |
| `pytest` | Ejecuta las pruebas automáticas. No necesitan GPU ni modelos descargados. |
| `ruff check .` | Revisa el estilo del código Python. |

## Configuración

Ninguna variable es obligatoria.

| Variable | Para qué sirve |
| -------- | -------------- |
| `WHISPER_MODEL` | Modelo de Whisper: `turbo`, `small`, `medium`, `large-v3`... Por defecto `turbo` con una GPU de 6 GB o más y `small` en otro caso. |
| `SPEAKER_THRESHOLD` | Qué tan distintas deben ser dos voces para separarlas, entre 0 y 2. El valor por defecto es `0.7`. Un número menor separa más hablantes. |
| `TRANSCRIPTOR_HOST` | Dirección en la que escucha el servidor. El valor por defecto es `0.0.0.0`, toda la red local. |
| `TRANSCRIPTOR_PORT` | Puerto del servidor. El valor por defecto es `5000`. |
| `TRANSCRIPTOR_DEBUG` | Con `0` apaga el modo desarrollo y la recarga automática. |
| `SECRET_KEY` | Clave de la sesión de Flask. Si falta, se genera una al azar en cada arranque. |

## Seguridad y privacidad

- Todo se procesa en la computadora donde corre el servidor. El audio no se envía a ningún servicio externo.
- El archivo subido y sus temporales se borran al terminar cada trabajo, salga bien o mal. Al arrancar se borran también los restos de más de 12 horas que hayan quedado de un corte.
- Si se cierra la página a mitad de un trabajo, el servidor lo detiene antes de la siguiente parte.
- Los nombres de archivo se limpian antes de guardarse y los mensajes nunca se insertan como HTML en la página.
- Por defecto el servidor escucha en toda la red local, sin contraseña. Para usarlo solo en la propia computadora basta con `TRANSCRIPTOR_HOST=127.0.0.1`.

## Tecnologías

| Componente | Herramienta | Uso |
| ---------- | ----------- | --- |
| Servidor | [Flask](https://flask.palletsprojects.com/) y [Flask-SocketIO](https://flask-socketio.readthedocs.io/) | La página, la subida de archivos y los avisos en vivo |
| Transcripción | [Whisper de OpenAI](https://github.com/openai/whisper) sobre [PyTorch](https://pytorch.org/) | Voz a texto con marcas de tiempo por palabra |
| Detección de voz | [Silero VAD](https://github.com/snakers4/silero-vad), mediante [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Saltar los silencios largos (opcional) |
| Huellas de voz | [WeSpeaker ResNet34](https://github.com/wenet-e2e/wespeaker) con [ONNX Runtime](https://onnxruntime.ai/) | Reconocer quién habla en cada pieza |
| Agrupamiento | [SciPy](https://scipy.org/) | Agrupar las huellas por parecido |
| Audio | [FFmpeg](https://ffmpeg.org/) | Validar y convertir cualquier formato de entrada |
| Interfaz | HTML, CSS y JavaScript en módulos, sin compilación | La página, con [Socket.IO](https://socket.io/) y [jsPDF](https://github.com/parallax/jsPDF) |

## Estructura

| Carpeta | Contenido |
| ------- | --------- |
| `app.py` | Punto de entrada: inicia el servidor. |
| `transcriber/config.py` | Todos los ajustes en un solo lugar. |
| `transcriber/pipeline.py` | El trabajo completo de un archivo, de la validación a la limpieza. |
| `transcriber/audio/` | Conversión con FFmpeg, división en partes y detector de voz. |
| `transcriber/asr/` | Modelo Whisper, parámetros de decodificación, palabras clave, filtros de frases inventadas y armado de piezas. |
| `transcriber/diarization/` | Huellas de voz y agrupamiento por hablante. |
| `transcriber/text.py` | Limpieza del texto: caracteres, guiones, repeticiones y mayúsculas. |
| `transcriber/storage.py` | Archivos subidos y temporales. |
| `transcriber/web/` | Rutas HTTP, eventos de Socket.IO y recarga automática en desarrollo. |
| `transcriber/templates/` y `transcriber/static/` | La página: HTML, estilos, módulos de JavaScript e imágenes. |
| `tests/` | Pruebas del texto, del audio, de los filtros, del agrupamiento, del trabajo completo y de las rutas. |

## Uso responsable

Transcriptor debe usarse con grabaciones propias o con el permiso de las personas que aparecen en ellas. Quien lo usa es responsable de respetar la privacidad de los participantes y las leyes de su país sobre grabaciones.

## Contribuir

Los errores y las propuestas se reciben en los [issues](https://github.com/Cris223511/audio-transcriber/issues). Para aportar código se puede abrir un *pull request*.

## Licencia

**MIT** © [Cris223511](https://github.com/Cris223511). El texto completo está en el archivo [LICENSE](LICENSE).
