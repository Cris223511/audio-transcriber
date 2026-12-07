// Utilidades pequeñas sin estado.

export function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

export function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
}

export function generateId() {
    return 'f' + Math.random().toString(36).slice(2, 11);
}

export function fmtDuration(secs) {
    if (!secs || isNaN(secs)) return 'No disponible';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Duración leída por el propio navegador (null si no puede abrir el archivo)
export function getAudioDuration(file) {
    return new Promise(resolve => {
        const audio = new Audio();
        const url = URL.createObjectURL(file);
        audio.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(audio.duration); };
        audio.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
        audio.src = url;
    });
}

export function withTimeout(promise, ms, fallback) {
    return Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(fallback), ms))]);
}

// Formatos de audio y video admitidos (ffmpeg los convierte en el servidor)
export const ACCEPTED_EXTENSIONS = ['mp3', 'mp4', 'm4a', 'wav', 'ogg', 'opus', 'webm', 'flac', 'aac', 'mov', 'mkv'];

export function isAccepted(file) {
    const type = String(file.type || '');
    const ext = String(file.name || '').split('.').pop().toLowerCase();
    return type.startsWith('audio/') || type.startsWith('video/') || ACCEPTED_EXTENSIONS.includes(ext);
}

// Nombre de archivo sin extensión y sin caracteres que Windows no permite
export function safeBaseName(name) {
    const base = String(name || '')
        .replace(/\.[^./\\]+$/, '')
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
        .trim();
    return base || 'audio';
}

// Evita nombres repetidos en una misma descarga: "a.txt", "a (2).txt", ...
export function uniqueFileName(stem, ext, used) {
    let n = 1;
    let fileName = `${stem}.${ext}`;
    while (used.has(fileName.toLowerCase())) {
        n += 1;
        fileName = `${stem} (${n}).${ext}`;
    }
    used.add(fileName.toLowerCase());
    return fileName;
}

export function fileMeta(file) {
    return { name: file.name, size: file.size, type: file.type || 'audio/mpeg', lastModified: file.lastModified, duration: null };
}
