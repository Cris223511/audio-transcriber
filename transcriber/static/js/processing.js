// Flujo de trabajo: subir el archivo, pedir la transcripción y esperar a que el servidor termine.
// Un archivo a la vez; en modo Cola se procesan uno tras otro.

import { dom, textEl } from './dom.js';
import { state } from './state.js';
import { fileMeta, generateId } from './utils.js';
import { idbDelete } from './idb.js';
import { addLog } from './log.js';
import { showToast } from './toast.js';
import { saveState } from './persistence.js';
import { createTab, showProcessingTab, updateTabStatus } from './tabs.js';
import { renderQueue, renderSingleFile, updateStartButton } from './files.js';
import { setEditing } from './editor.js';
import { vocabularyForJob } from './vocabulary.js';
import { socket } from './socket.js';

export function setProgress(pct) {
    const v = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    dom.progressFill.style.width = v + '%';
    dom.progressPercent.textContent = v + '%';
    dom.progressTrack.setAttribute('aria-valuenow', String(v));
}

export function markFileStatus(id, status) {
    const item = state.queue.find(f => f.id === id);
    if (item) {
        item.status = status;
        renderQueue();
    }
    updateTabStatus(id, status);
}

function waitForFile(id) {
    return new Promise(resolve => { state.pendingWait = { id, resolve }; });
}

// Despierta a runJob() cuando llega el final del trabajo (o se corta la conexión)
export function resolveWait(id, outcome) {
    if (state.pendingWait && state.pendingWait.id === id) {
        const { resolve } = state.pendingWait;
        state.pendingWait = null;
        resolve(outcome);
    }
}

async function uploadFile(file) {
    const formData = new FormData();
    formData.append('archivo', file);
    state.uploadController = new AbortController();
    try {
        const res = await fetch('/upload', { method: 'POST', body: formData, signal: state.uploadController.signal });
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok || !data || data.error || !data.filename) {
            addLog('error', (data && data.error) || `Error al subir (${res.status})`);
            return null;
        }
        return data.filename;
    } catch (err) {
        if (err && err.name === 'AbortError') return null;   // cortado por desconexión
        addLog('error', 'Error al subir');
        return null;
    } finally {
        state.uploadController = null;
    }
}

// Sube y transcribe un archivo. Devuelve 'completed' | 'error' | 'upload_error' | 'disconnected'
async function runJob(id, file) {
    state.processingId = id;
    state.abortedJob = null;
    state.segmentsStore[id] = { segs: [], labels: null };
    state.transcriptions[id] = '';
    delete state.editedTabs[id];
    if (state.editingStates[id]) setEditing(id, false);
    const el = textEl(id);
    if (el) el.textContent = '';

    const filename = await uploadFile(file);
    if (state.abortedJob === id) return 'disconnected';
    if (!filename) return 'upload_error';
    const done = waitForFile(id);
    socket.emit('transcribir', {
        filename,
        fileId: id,
        numSpeakers: state.numSpeakers === 'auto' ? null : Number(state.numSpeakers),
        vocabulario: vocabularyForJob()
    });
    return await done;
}

function startProcessingUi(label) {
    state.isProcessing = true;
    updateStartButton();
    dom.progressMini.classList.add('visible');
    dom.progressLabel.textContent = label;
    dom.progressLabel.title = label;
    setProgress(0);
}

function endProcessingUi() {
    state.isProcessing = false;
    state.processingId = null;
    state.pendingWait = null;
    dom.progressMini.classList.remove('visible');
    updateStartButton();
}

async function processQueue() {
    if (state.isProcessing || !state.queue.some(f => f.status === 'pending')) return;
    startProcessingUi('Procesando...');
    let stopped = false;

    for (;;) {
        const item = state.queue.find(f => f.status === 'pending');
        if (!item) break;
        if (!item.file) { markFileStatus(item.id, 'error'); continue; }

        item.status = 'processing';
        item.restored = false;
        idbDelete(item.id);
        renderQueue();
        updateTabStatus(item.id, 'processing');
        showProcessingTab(item.id);
        updateStartButton();

        dom.progressLabel.textContent = item.name;
        dom.progressLabel.title = item.name;
        setProgress(0);
        addLog('info', `Subiendo: ${item.name}`);

        const outcome = await runJob(item.id, item.file);
        item.file = null;
        if (outcome === 'upload_error') markFileStatus(item.id, 'error');
        saveState();
        if (outcome === 'disconnected') { stopped = true; break; }
    }

    endProcessingUi();
    saveState();
    if (!stopped) showToast('Cola completada');
}

async function processSingle() {
    if (state.isProcessing || !state.singleFileData) return;
    const file = state.singleFileData;
    state.singleFileRestored = false;
    idbDelete('single');
    startProcessingUi(file.name);

    const id = generateId();
    state.fileMetadata[id] = { ...(state.fileMetadata['single'] || fileMeta(file)) };
    createTab(id, file.name, 'single');
    updateTabStatus(id, 'processing');
    showProcessingTab(id);
    addLog('info', `Subiendo: ${file.name}`);

    const outcome = await runJob(id, file);
    if (outcome === 'upload_error') updateTabStatus(id, 'error');

    if (state.singleFileData === file) {   // si eligieron otro archivo mientras tanto, se conserva
        state.singleFileData = null;
        delete state.fileMetadata['single'];
    }
    endProcessingUi();
    renderSingleFile();
    saveState();
}

export function initProcessing() {
    dom.btnStart.addEventListener('click', () => {
        if (state.isQueueMode) processQueue();
        else processSingle();
    });
}
