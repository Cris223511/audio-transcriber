# Historial de cambios

Este documento recoge los cambios importantes de Transcriptor, de la versión más reciente a la más antigua.

El formato sigue la convención de [Keep a Changelog](https://keepachangelog.com/es/) y el versionado es [semántico](https://semver.org/lang/es/). El primer número marca los cambios mayores, el segundo las funciones nuevas y el tercero las correcciones.

## 2.0.0 (2026-12-07)

- **Uso general.** Se quitaron las frases de tono judicial del texto de muestra del decodificador («¿Está usted de acuerdo?», «el informe dice conforme») y las referencias a audiencias. La aplicación está pensada para reuniones, clases, entrevistas o videos, y la guía que recibe Whisper es neutra. Las letras y signos que se protegen siguen siendo exactamente los mismos.
- **Palabras clave.** Un campo opcional para escribir nombres propios, siglas o términos técnicos. Whisper los recibe como pista en cada tramo de 30 segundos y los escribe bien. El campo se guarda con los demás ajustes.
- **Más formatos de entrada.** Además de MP3 y MP4 se aceptan M4A, WAV, OGG, Opus, WebM, FLAC, AAC, MOV y MKV.
- **Sin guiones largos.** Los guiones largos que Whisper escribe a veces se cambian por puntuación simple: entre dos números quedan como guion normal («10-12») y una frase entre guiones largos queda entre comas. La interfaz y los PDF tampoco los usan.
- **Logo propio.** Un logo nuevo en los colores de la página, que se usa como ícono de la pestaña y en el encabezado.
- **Diseño adaptable revisado.** Se comprobó la página en anchos de 360, 390, 768, 1024 y 1440 píxeles, con y sin ventanas abiertas, sin que ninguna caja se desborde.
- **Código ordenado por responsabilidad.** El servidor pasa de dos archivos a un paquete `transcriber/` con partes separadas para el audio, la transcripción, la separación por hablante, el texto, los archivos y la web. La página pasa de un solo HTML de 3600 líneas a una plantilla, una hoja de estilos y módulos de JavaScript. La transcripción y la separación por hablante dan exactamente el mismo resultado que antes.
- **Sin Bootstrap.** La página ya no descarga Bootstrap. Las pocas reglas que usaba ahora están en su propia hoja de estilos.
- **Limpieza de la carpeta `uploads`.** Al arrancar se borran los restos de trabajos cortados de más de 12 horas. Antes quedaban para siempre cuando el servidor se reiniciaba a mitad de una transcripción.
- **Configuración por variables.** Puerto, dirección, modo desarrollo y clave de sesión se pueden cambiar sin tocar el código. La clave de sesión ya no está escrita en el código.
- **Pruebas automáticas.** Pruebas del texto, del audio, de los filtros, del agrupamiento por hablante, del trabajo completo y de las rutas, que corren sin GPU. Se ejecutan en GitHub Actions en cada cambio.
- **Documentación.** README en español e inglés, este historial, licencia MIT y lista de dependencias.

## 1.1.1 (2026-10-27)

- **Descargas múltiples completas.** Al descargar muchas transcripciones a la vez, Chromium descartaba algunas en silencio. Ahora las descargas se lanzan cada 150 ms, una detrás de otra, y llegan todas.

## 1.1.0 (2026-10-10)

- **Separación por hablante.** Cada pieza de texto recibe una huella de voz y las voces se agrupan por parecido. El número de hablantes se detecta solo o se indica a mano.
- **Formato por hablante.** Un párrafo numerado por cada turno, con su hablante y su rango de tiempo. El formato clásico de bloques de 30 segundos sigue disponible y se elige en una ventana con vista previa.
- **Texto en vivo.** El servidor envía los segmentos a medida que transcribe y la página arma el texto en el formato elegido.
- **Mejor modelo con GPU.** Con una GPU de 6 GB o más se usa el modelo `turbo` de Whisper.
- **Saltar silencios.** El detector de voz Silero evita transcribir los silencios largos, donde Whisper solía inventar frases.
- **Texto más limpio.** Se descartan las frases típicas de subtítulos de YouTube y se bloquean los caracteres de otros alfabetos.
- **Trabajo cancelado al cerrar la página.** Si el navegador se desconecta, el servidor deja de transcribir antes de la siguiente parte.
- **Corrección de un bloqueo.** Un recorte de voz que pasaba del final del audio hacía que Whisper no terminara nunca.
- **Descargar todo.** Todas las transcripciones del modo visible se descargan de una vez, en TXT o en PDF.
- **Estado en IndexedDB.** Las pestañas, los textos y los archivos pendientes se guardan en el navegador y sobreviven a una recarga.

## 1.0.1 (2026-06-03)

- **Archivos de hasta 2 GB.** El límite de subida pasa de 500 MB a 2 GB.

## 1.0.0 (2026-05-03)

- **Primera versión.** Transcripción de MP3 y MP4 en español con Whisper, en partes de 6 minutos con solape para no cortar palabras.
- **Repeticiones corregidas.** Los tramos en los que Whisper repite la misma frase en bucle se vuelven a transcribir.
- **Formato clásico.** Bloques de 30 segundos con el formato «S / Vocero / tiempo / texto».
- **Modos individual y cola.** Un archivo a la vez o varios en fila, cada uno en su pestaña, con avance y registro en vivo.
- **Edición y descargas.** El texto se puede corregir a mano y descargar en TXT o en PDF.
