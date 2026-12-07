// Entrada de archivos: modo Individual / Cola, zona de arrastre, lista de la cola y botón Iniciar.

import { dom } from './dom.js';
import { MAX_FILE_BYTES, currentMode, state } from './state.js';
import { escapeHtml, fileMeta, formatBytes, generateId, getAudioDuration, isAccepted } from './utils.js';
import { ICON, QUEUE_ICONS } from './icons.js';
import { idbDelete, idbPut } from './idb.js';
import { addLog } from './log.js';
import { openInfoModal } from './modals.js';
import { saveState } from './persistence.js';
import { closeTab, createTab, deactivateTabs, getTabBtn, switchTab, tabsOfMode, updateTabsVisibility } from './tabs.js';

const FORMAT_HINT = 'usa un archivo de audio o video (MP3, MP4, M4A, WAV, OGG, FLAC...)';

export function setMode(queueMode, skipSave = false) {
    state.isQueueMode = queueMode;
    dom.modeSingle.classList.toggle('active', !queueMode);
    dom.modeQueue.classList.toggle('active', queueMode);
    dom.modeSingle.setAttribute('aria-pressed', String(!queueMode));
    dom.modeQueue.setAttribute('aria-pressed', String(queueMode));
    dom.labelMultiple.style.display = queueMode ? 'inline' : 'none';
    dom.dropHint.textContent = queueMode ? 'o clic para seleccionar varios' : 'o clic para seleccionar';
    dom.fileInput.multiple = queueMode;
    dom.queueSection.classList.toggle('visible', queueMode);
    if (queueMode) renderQueue();
    renderSingleFile();   // el archivo individual se conserva, solo se oculta en Cola

    // Cada modo muestra sus pestañas y recuerda cuál estaba activa
    const target = currentMode();
    dom.tabsHeader.querySelectorAll('.tab-btn').forEach(btn => {
        btn.style.display = btn.dataset.tabMode === target ? '' : 'none';
    });
    const remembered = state.activeTabByMode[target];
    if (remembered && getTabBtn(remembered)?.dataset.tabMode === target) {
        switchTab(remembered);
    } else {
        const first = tabsOfMode(target)[0];
        if (first) switchTab(first.dataset.id);
        else deactivateTabs();
    }

    updateTabsVisibility();
    updateStartButton();
    if (!skipSave) saveState();
}

export function renderSingleFile() {
    const file = state.singleFileData;
    if (file) {
        dom.singleFileName.textContent = file.name;
        dom.singleFileName.title = file.name;
        dom.singleFileSize.textContent = formatBytes(file.size);
    }
    dom.singleFile.classList.toggle('visible', !state.isQueueMode && !!file);
}

export function updateStartButton() {
    const btn = dom.btnStart;
    if (state.isProcessing) {
        btn.disabled = true;
        btn.textContent = 'Procesando...';
        return;
    }
    if (state.isQueueMode) {
        const pending = state.queue.filter(f => f.status === 'pending');
        if (pending.length === 0) {
            btn.disabled = true;
            btn.textContent = 'Iniciar';
        } else {
            btn.disabled = false;
            btn.textContent = pending.some(f => f.restored === true)
                ? `Reanudar (${pending.length})` : `Iniciar (${pending.length})`;
        }
    } else if (!state.singleFileData) {
        btn.disabled = true;
        btn.textContent = 'Iniciar';
    } else {
        btn.disabled = false;
        btn.textContent = state.singleFileRestored ? 'Reanudar' : 'Iniciar';
    }
}

function addToQueue(file) {
    if (file.size > MAX_FILE_BYTES) {
        addLog('error', `${file.name}: excede 2GB`);
        return;
    }
    if (!isAccepted(file)) {
        addLog('error', `${file.name}: formato no admitido, ${FORMAT_HINT}`);
        return;
    }
    const id = generateId();
    state.fileMetadata[id] = fileMeta(file);
    state.queue.push({ id, file, name: file.name, size: file.size, status: 'pending' });
    state.transcriptions[id] = '';
    idbPut(id, file);
    renderQueue();
    createTab(id, file.name, 'queue');
    updateStartButton();
    getAudioDuration(file).then(dur => { if (state.fileMetadata[id]) state.fileMetadata[id].duration = dur; });
    saveState();
}

export function renderQueue() {
    dom.queueCount.textContent = state.queue.length;
    dom.queueList.innerHTML = state.queue.map(item => {
        const status = QUEUE_ICONS[item.status] ? item.status : 'pending';
        const statusText = status === 'processing' ? 'Procesando...'
            : status === 'completed' ? 'Completado'
            : status === 'error' ? 'Error'
            : formatBytes(item.size);
        const name = escapeHtml(item.name);
        const removeBtn = status === 'pending'
            ? `<button type="button" class="queue-remove" data-action="remove" title="Quitar de la cola" aria-label="Quitar ${name}">${ICON.remove14}</button>`
            : '';
        return `
            <div class="queue-item ${status}" data-id="${escapeHtml(item.id)}">
                <div class="queue-icon ${status}">${QUEUE_ICONS[status]}</div>
                <div class="queue-info">
                    <div class="queue-name" title="${name}">${name}</div>
                    <div class="queue-status">${statusText}</div>
                </div>
                <button type="button" class="btn-info" data-action="info" title="Ver detalles" aria-label="Ver detalles de ${name}">${ICON.info14}</button>
                ${removeBtn}
            </div>`;
    }).join('');
}

function handleSingleFile(file) {
    if (file.size > MAX_FILE_BYTES) {
        addLog('error', 'Archivo excede 2GB');
        return;
    }
    if (!isAccepted(file)) {
        addLog('error', `Formato no admitido: ${FORMAT_HINT}`);
        return;
    }
    state.singleFileData = file;
    state.singleFileRestored = false;
    state.fileMetadata['single'] = fileMeta(file);
    renderSingleFile();
    idbPut('single', file);
    updateStartButton();
    getAudioDuration(file).then(dur => {
        if (state.singleFileData === file && state.fileMetadata['single']) state.fileMetadata['single'].duration = dur;
    });
    saveState();
}

function handleFiles(files) {
    if (state.isQueueMode) files.forEach(f => addToQueue(f));
    else if (files[0]) handleSingleFile(files[0]);
}

function removeSingleFile() {
    state.singleFileData = null;
    state.singleFileRestored = false;
    delete state.fileMetadata['single'];
    renderSingleFile();
    idbDelete('single');
    updateStartButton();
    saveState();
}

export function initFiles() {
    const { dropzone, fileInput } = dom;
    dom.modeSingle.addEventListener('click', () => setMode(false));
    dom.modeQueue.addEventListener('click', () => setMode(true));

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('active'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('active'));
    dropzone.addEventListener('drop', e => {
        e.preventDefault();
        dropzone.classList.remove('active');
        handleFiles(Array.from(e.dataTransfer.files));
    });

    fileInput.addEventListener('change', () => {
        handleFiles(Array.from(fileInput.files));
        fileInput.value = '';
    });

    dom.singleFileRemove.addEventListener('click', removeSingleFile);
    dom.singleFileInfo.addEventListener('click', () => openInfoModal('single'));

    dom.queueList.addEventListener('click', e => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.closest('.queue-item')?.dataset.id;
        if (!id) return;
        if (btn.dataset.action === 'info') openInfoModal(id);
        else if (btn.dataset.action === 'remove') closeTab(id);
    });
}
