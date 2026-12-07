// Conexión Socket.IO con el servidor (cliente cargado como script global en index.html).
// Eventos que llegan: log, archivo_progreso, transcripcion_segmentos, archivo_completado, archivo_error, dev_reload.

import { textEl } from './dom.js';
import { renderStore, state } from './state.js';
import { addLog } from './log.js';
import { showToast } from './toast.js';
import { debouncedSaveState, flushSave, saveState } from './persistence.js';
import { markFileStatus, resolveWait, setProgress } from './processing.js';

export const socket = window.io();

let lostDuringJob = false;

// Agrega los segmentos nuevos y vuelve a generar el texto (las etiquetas pueden cambiar las de antes)
function onSegments(data) {
    if (!data || !data.fileId) return;
    const id = data.fileId;
    const el = textEl(id);
    if (!el) return;
    const st = state.segmentsStore[id] || (state.segmentsStore[id] = { segs: [], labels: null });
    if (Array.isArray(data.segmentos)) {
        data.segmentos.forEach(s => {
            if (!s || typeof s.text !== 'string') return;
            if (Number.isInteger(s.id) && st.segs[s.id] && st.segs[s.id].id === s.id) return;   // duplicado
            st.segs.push({ id: s.id, start: Number(s.start) || 0, end: Number(s.end) || 0, text: s.text });
        });
    }
    if (Array.isArray(data.hablantes)) st.labels = data.hablantes.slice();   // puede reetiquetar todo
    if (!state.editedTabs[id]) {
        state.transcriptions[id] = renderStore(id);
        if (!state.editingStates[id]) {
            const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            el.textContent = state.transcriptions[id];
            if (nearBottom) el.scrollTop = el.scrollHeight;
        }
    }
    debouncedSaveState();
}

export function initSocket() {
    socket.on('dev_reload', () => {
        // Recargar a mitad de una transcripción la cortaría: avisar y esperar
        if (state.isProcessing) { addLog('warning', 'La página cambió: recarga cuando termine la transcripción'); return; }
        flushSave();
        setTimeout(() => window.location.reload(), 150);
    });

    socket.on('log', data => addLog(data && data.tipo, data && data.mensaje));

    socket.on('archivo_progreso', data => {
        if (!data || (state.processingId && data.fileId && data.fileId !== state.processingId)) return;
        setProgress(data.porcentaje);
    });

    socket.on('transcripcion_segmentos', onSegments);

    socket.on('archivo_completado', data => {
        const id = data && data.fileId;
        if (!id || id === state.abortedJob) return;
        markFileStatus(id, 'completed');
        showToast('Transcripción completada');
        resolveWait(id, 'completed');
        saveState();
    });

    socket.on('archivo_error', data => {
        const id = data && data.fileId;
        if (!id || id === state.abortedJob) return;
        markFileStatus(id, 'error');
        resolveWait(id, 'error');
        saveState();
    });

    socket.on('disconnect', () => {
        if (!state.isProcessing || !state.processingId) return;
        const id = state.processingId;
        state.abortedJob = id;
        if (state.uploadController) state.uploadController.abort();   // si aún subía, liberar la interfaz ya
        lostDuringJob = true;
        addLog('error', 'Conexión perdida con el servidor');
        markFileStatus(id, 'error');
        resolveWait(id, 'disconnected');
        saveState();
    });

    socket.on('connect', () => {
        if (!lostDuringJob) return;
        lostDuringJob = false;
        addLog('info', 'Conexión restablecida');
    });
}
