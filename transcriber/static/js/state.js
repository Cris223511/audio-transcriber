// Estado compartido de la aplicación. Un solo objeto para que todos los módulos vean los mismos datos.

import { renderSegments } from './render.js';

export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_VOCABULARY_CHARS = 200;
export const FORMAT_NAMES = { speakers: 'Por hablante', classic: 'Clásico' };

// Claves de almacenamiento: no cambiarlas o se pierden las transcripciones guardadas
export const LEGACY_STATE_KEY = 'transcriptorState';
export const SETTINGS_KEY = 'transcriptorSettings';

export const state = {
    isQueueMode: false,
    singleFileData: null,
    singleFileRestored: false,   // archivo individual recuperado de IndexedDB y aún no iniciado
    queue: [],                   // { id, file, name, size, status, restored? }
    isProcessing: false,
    processingId: null,          // id de la pestaña que se está transcribiendo
    pendingWait: null,           // { id, resolve } espera de archivo_completado / archivo_error
    abortedJob: null,            // id del trabajo cortado por desconexión
    uploadController: null,      // permite cancelar la subida en curso si se cae la conexión
    transcriptions: {},          // id -> texto mostrado / copiado / descargado
    segmentsStore: {},           // id -> { segs: [{id,start,end,text}], labels: number[] | null }
    editedTabs: {},              // id -> true si el usuario guardó una edición manual distinta
    editingStates: {},           // id -> true mientras la pestaña está en modo edición
    fileMetadata: {},            // id -> { name, size, type, lastModified, duration }
    activeTabByMode: { single: null, queue: null },
    outputFormat: 'speakers',    // 'speakers' | 'classic'
    numSpeakers: 'auto',         // 'auto' | 2..6
    vocabulary: '',              // palabras clave que se pasan a Whisper como pista
};

export function currentMode() {
    return state.isQueueMode ? 'queue' : 'single';
}

export function hasSegments(id) {
    const st = state.segmentsStore[id];
    return !!(st && Array.isArray(st.segs) && st.segs.length);
}

// Texto de una pestaña en el formato de salida elegido
export function renderStore(id) {
    return renderSegments(state.segmentsStore[id], state.outputFormat);
}
