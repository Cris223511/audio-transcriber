<p align="center">
  <img src="assets/logo/logo.png" alt="Transcriptor logo" width="120">
</p>

<h1 align="center">Transcriptor</h1>

<p align="center">
  <b>Turns Spanish audio and video into text, split by speaker and with timestamps.</b>
  Useful for work meetings, classes, talks, interviews, videos or any recording.
  <i>It runs on your own computer: files never leave it for an external service.</i>
</p>

<p align="center">
  <a href="README.md">Español</a> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/Cris223511/audio-transcriber/actions/workflows/ci.yml"><img src="https://github.com/Cris223511/audio-transcriber/actions/workflows/ci.yml/badge.svg" alt="continuous integration status"></a>
  <img src="https://img.shields.io/badge/version-2.0.0-1f9c7e" alt="version 2.0.0">
  <img src="https://img.shields.io/badge/Python-3.10+-1f9c7e" alt="python 3.10 or later">
  <img src="https://img.shields.io/badge/Whisper-OpenAI-1f9c7e" alt="openai whisper">
  <img src="https://img.shields.io/badge/Flask-3-1f9c7e" alt="flask 3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
</p>

---

## Preview

<p align="center">
  <img src="assets/screenshots/escritorio.png" alt="a meeting transcript split by speaker" width="100%">
</p>

<p align="center">
  <img src="assets/screenshots/formato.png" alt="output format dialog" width="70%">
  <img src="assets/screenshots/movil.png" alt="the page on a phone" width="26%">
</p>

The interface is in Spanish, like the transcriptions it produces.

## Features

- **Speaker separation.** Each turn shows its number, its speaker and its time range. The number of speakers is detected automatically or can be set by hand when known.
- **Two output formats.** *Por hablante* (by speaker), one paragraph per turn, or *Clásico* (classic), fixed 30-second blocks. The format can be changed at any time and the text is rebuilt without transcribing again.
- **Keywords.** An optional field for proper names, acronyms or technical terms, such as "Kubernetes" or "SUNAT". Whisper receives them as a hint and spells them correctly.
- **Many input formats.** MP3, MP4, M4A, WAV, OGG, Opus, WebM, FLAC, AAC, MOV and MKV, up to 2 GB and 3 hours.
- **Live text.** Segments appear while the transcription runs, with a percentage and a log of each step.
- **Single and queue modes.** One file at a time, or several in a row processed one after another, each in its own tab.
- **Editing.** The text of each tab can be corrected by hand. An edited tab keeps its text when the format changes.
- **Downloads.** As TXT or as an A4 PDF with formatting and page numbers, for one tab or all of them at once.
- **Nothing lost on reload.** Transcriptions, pending queue files and settings are stored in the browser.
- **Clean Spanish text.** Correct punctuation and capitalization, no characters from other alphabets, no em dashes and none of the phrases Whisper invents during silence ("Subtítulos realizados por...", "Gracias por ver el video").
- **Responsive design.** The page works the same on a large screen, a tablet or a phone.

## How it works

The browser uploads the file to the server and requests the transcription over Socket.IO. The server checks the file with `ffprobe` and converts it once with FFmpeg to 16 kHz mono WAV, with a filter that removes low hum.

The audio is processed in 6-minute parts that overlap by 10 seconds, so no word is cut between two parts. In each part the Silero voice detector skips long silences and Whisper only transcribes where there is speech. Invented segments are then discarded, looping repetitions are fixed (transcribing that stretch again when needed) and the text is split into pieces of up to 3 seconds.

Each piece gets a voice fingerprint computed with the WeSpeaker ResNet34 model. All fingerprints are grouped by similarity, groups that are too small are merged and isolated speaker switches are smoothed out. This grouping is repeated after every part, so labels already shown may be corrected as more audio arrives.

The server only sends segments and labels. The final format is built by the page, which is why switching formats is instant. When the job ends, the server deletes the uploaded file and its temporary files.

## Tips for better accuracy

- **Fill in the keywords** when the audio contains names of people, brands, acronyms or field-specific terms.
- **Set the number of speakers** if you know it. Separation is more accurate than with automatic detection.
- **Use an NVIDIA GPU** with 6 GB or more. It enables the `turbo` model, which is more accurate than `small`. The model can also be chosen with `WHISPER_MODEL`.
- **Record with a good microphone** and without background music. Nothing improves the result more.

## Limits

- **Spanish only.** The language, the sample text and the allowed characters are designed for Spanish. Other languages require changes in `transcriber/config.py` and `transcriber/asr/decoding.py`.
- **Three hours and 2 GB per file.** Longer files are rejected during validation.
- **One transcription at a time.** If two people use the same server, the second one waits for the first, because both share the GPU.
- **Speed.** Without a GPU transcription still works, but it is much slower and uses the less accurate `small` model.
- **Very similar speakers.** Two very similar voices, or a person who barely speaks, may end up in the same group.

## Installation

Requires **Python 3.10** or later and **FFmpeg** (with `ffmpeg` and `ffprobe` in the PATH).

```
git clone https://github.com/Cris223511/audio-transcriber.git
cd audio-transcriber
pip install -r requirements.txt
python app.py
```

The page is served at `http://localhost:5000` and also at the computer's IP address on the local network. With an NVIDIA GPU, install `torch` and `torchaudio` from [pytorch.org](https://pytorch.org/get-started/locally/) with the matching CUDA version.

Models are downloaded on first use: Whisper into `~/.cache/whisper` and WeSpeaker (about 26 MB) into the Hugging Face cache.

| Command | What it does |
| ------- | ------------ |
| `python app.py` | Starts the server. In development mode it restarts when the code changes and the page reloads when its files change. |
| `pip install -r requirements-dev.txt` | Also installs the testing and linting tools. |
| `pytest` | Runs the automated tests. They need no GPU and no downloaded models. |
| `ruff check .` | Lints the Python code. |

## Configuration

No variable is required.

| Variable | Purpose |
| -------- | ------- |
| `WHISPER_MODEL` | Whisper model: `turbo`, `small`, `medium`, `large-v3`... Defaults to `turbo` with a GPU of 6 GB or more and `small` otherwise. |
| `SPEAKER_THRESHOLD` | How different two voices must be to split them, between 0 and 2. Defaults to `0.7`. A lower value splits more speakers. |
| `TRANSCRIPTOR_HOST` | Address the server listens on. Defaults to `0.0.0.0`, the whole local network. |
| `TRANSCRIPTOR_PORT` | Server port. Defaults to `5000`. |
| `TRANSCRIPTOR_DEBUG` | `0` turns off development mode and automatic reloading. |
| `SECRET_KEY` | Flask session key. If missing, a random one is generated on every start. |

## Security and privacy

- Everything is processed on the computer running the server. Audio is never sent to an external service.
- The uploaded file and its temporary files are deleted when each job ends, whether it succeeds or fails. On startup, leftovers older than 12 hours from an interrupted job are deleted too.
- If the page is closed in the middle of a job, the server stops it before the next part.
- File names are sanitized before being saved and messages are never inserted into the page as HTML.
- By default the server listens on the whole local network, without a password. To use it only on the same computer, set `TRANSCRIPTOR_HOST=127.0.0.1`.

## Technologies

| Component | Tool | Use |
| --------- | ---- | --- |
| Server | [Flask](https://flask.palletsprojects.com/) and [Flask-SocketIO](https://flask-socketio.readthedocs.io/) | The page, file uploads and live updates |
| Transcription | [OpenAI Whisper](https://github.com/openai/whisper) on [PyTorch](https://pytorch.org/) | Speech to text with word timestamps |
| Voice detection | [Silero VAD](https://github.com/snakers4/silero-vad), through [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Skipping long silences (optional) |
| Voice fingerprints | [WeSpeaker ResNet34](https://github.com/wenet-e2e/wespeaker) with [ONNX Runtime](https://onnxruntime.ai/) | Recognizing who speaks in each piece |
| Clustering | [SciPy](https://scipy.org/) | Grouping fingerprints by similarity |
| Audio | [FFmpeg](https://ffmpeg.org/) | Checking and converting any input format |
| Interface | HTML, CSS and JavaScript modules, no build step | The page, with [Socket.IO](https://socket.io/) and [jsPDF](https://github.com/parallax/jsPDF) |

## Structure

| Folder | Contents |
| ------ | -------- |
| `app.py` | Entry point: starts the server. |
| `transcriber/config.py` | All settings in one place. |
| `transcriber/pipeline.py` | The full job for one file, from validation to cleanup. |
| `transcriber/audio/` | FFmpeg conversion, splitting into parts and voice detection. |
| `transcriber/asr/` | Whisper model, decoding parameters, keywords, filters for invented phrases and piece building. |
| `transcriber/diarization/` | Voice fingerprints and speaker clustering. |
| `transcriber/text.py` | Text cleanup: characters, dashes, repetitions and capitalization. |
| `transcriber/storage.py` | Uploaded and temporary files. |
| `transcriber/web/` | HTTP routes, Socket.IO events and automatic reloading during development. |
| `transcriber/templates/` and `transcriber/static/` | The page: HTML, styles, JavaScript modules and images. |
| `tests/` | Tests for text, audio, filters, clustering, the full job and the routes. |

## Responsible use

Transcriptor should be used with your own recordings or with the permission of the people in them. Users are responsible for respecting the participants' privacy and their country's laws on recordings.

## Contributing

Bugs and suggestions are welcome in the [issues](https://github.com/Cris223511/audio-transcriber/issues). To contribute code, open a *pull request*.

## License

**MIT** © [Cris223511](https://github.com/Cris223511). The full text is in the [LICENSE](LICENSE) file.
