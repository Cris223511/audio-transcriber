// Guardado local: ajustes en localStorage y estado completo en IndexedDB ('state', clave 'app').
// Así las transcripciones y los archivos pendientes sobreviven a una recarga de la página.

import { dom, textEl } from './dom.js';
import { LEGACY_STATE_KEY, MAX_VOCABULARY_CHARS, SETTINGS_KEY, currentMode, hasSegments, renderStore, state } from './state.js';
import { normalizeStore } from './render.js';
import { fileMeta, withTimeout } from './utils.js';
import { idbClear, idbDelete, idbGet, idbPut } from './idb.js';
import { addLog } from './log.js';
import { showToast } from './toast.js';
import { createTab, getTabBtn, switchTab, updateTabStatus, updateTabsVisibility } from './tabs.js';
import { renderQueue, renderSingleFile, setMode, updateStartButton } from './files.js';
import { updateFormatRow } from './format-modal.js';
import { renderVocabulary } from './vocabulary.js';

let stateReady = false;           // saveState() no hace nada hasta que restoreState() termina
let dirtyBeforeReady = false;
let legacyKeyRemoved = false;
let saveStateTimer = null;

export function normalizeSpeakers(value) {
    if (value === 'auto' || value === null || value === undefined) return 'auto';
    const n = Number(value);
    return Number.isInteger(n) && n >= 2 && n <= 6 ? n : 'auto';
}

function normalizeVocabulary(value) {
    return typeof value === 'string' ? value.slice(0, MAX_VOCABULARY_CHARS) : '';
}

function loadSettings(saved) {
    let src = saved && (saved.outputFormat || saved.numSpeakers) ? saved : null;
    if (!src) {
        try { src = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); } catch (e) { src = null; }
    }
    if (src) {
        state.outputFormat = src.outputFormat === 'classic' ? 'classic' : 'speakers';
        state.numSpeakers = normalizeSpeakers(src.numSpeakers);
        state.vocabulary = normalizeVocabulary(src.vocabulary);
    }
}

function saveSettings() {
    const { outputFormat, numSpeakers, vocabulary } = state;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ outputFormat, numSpeakers, vocabulary })); } catch (e) { }
}

function buildState() {
    const tabs = [...dom.tabsHeader.querySelectorAll('.tab-btn')].map(btn => ({
        id: btn.dataset.id,
        name: btn.dataset.name || '',
        dotStatus: (btn.querySelector('.tab-status')?.className || '').replace('tab-status', '').trim(),
        tabMode: btn.dataset.tabMode || 'single'
    }));
    return {
        version: 2,
        mode: currentMode(),
        outputFormat: state.outputFormat,
        numSpeakers: state.numSpeakers,
        vocabulary: state.vocabulary,
        tabs,
        queue: state.queue.map(({ id, name, size, status }) => ({ id, name, size, status })),
        fileMetadata: { ...state.fileMetadata },
        transcriptions: { ...state.transcriptions },
        segmentsStore: state.segmentsStore,
        editedTabs: { ...state.editedTabs },
        activeTabByMode: { ...state.activeTabByMode }
    };
}

export function saveState() {
    if (!stateReady) { dirtyBeforeReady = true; return Promise.resolve(false); }
    clearTimeout(saveStateTimer);
    saveStateTimer = null;
    saveSettings();
    let snapshot;
    try { snapshot = buildState(); } catch (e) { return Promise.resolve(false); }
    return idbPut('app', snapshot, 'state').then(ok => {
        if (ok && !legacyKeyRemoved) {
            legacyKeyRemoved = true;
            try { localStorage.removeItem(LEGACY_STATE_KEY); } catch (e) { }
        }
        return ok;
    });
}

// Para cambios frecuentes (segmentos que llegan, cambio de pestaña): guarda 2 s después del último
export function debouncedSaveState() {
    if (!stateReady) return;
    clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(saveState, 2000);
}

export function flushSave() {
    if (stateReady && saveStateTimer) saveState();
}

export async function restoreState() {
    try {
        let saved = await withTimeout(idbGet('app', 'state'), 5000, null);
        let fromLegacy = false;
        if (!saved) {
            try {
                const raw = localStorage.getItem(LEGACY_STATE_KEY);
                if (raw) { saved = JSON.parse(raw); fromLegacy = true; }
            } catch (e) { saved = null; }
        }
        loadSettings(saved);
        updateFormatRow();
        renderVocabulary();
        if (saved && typeof saved === 'object') {
            try { await applyState(saved, fromLegacy); } catch (e) { console.error('restoreState', e); }
            if (fromLegacy) dirtyBeforeReady = true;   // migra a IndexedDB en cuanto esté listo
        }

        const savedSingle = await withTimeout(idbGet('single'), 5000, null);
        if (savedSingle) {
            state.singleFileData = savedSingle;
            state.singleFileRestored = true;
            if (!state.fileMetadata['single']) state.fileMetadata['single'] = fileMeta(savedSingle);
        } else {
            delete state.fileMetadata['single'];
        }
    } catch (e) {
        console.error('restoreState', e);
    } finally {
        stateReady = true;
        renderSingleFile();
        renderQueue();
        updateStartButton();
        if (dirtyBeforeReady) { dirtyBeforeReady = false; saveState(); }
    }
}

async function applyState(saved, fromLegacy) {
    if (saved.fileMetadata && typeof saved.fileMetadata === 'object') Object.assign(state.fileMetadata, saved.fileMetadata);
    if (saved.transcriptions && typeof saved.transcriptions === 'object') Object.assign(state.transcriptions, saved.transcriptions);
    if (!fromLegacy) {
        // Las pestañas antiguas (localStorage) solo tienen texto: se muestran tal cual
        if (saved.segmentsStore && typeof saved.segmentsStore === 'object') {
            Object.keys(saved.segmentsStore).forEach(id => {
                const st = normalizeStore(saved.segmentsStore[id]);
                if (st) state.segmentsStore[id] = st;
            });
        }
        if (saved.editedTabs && typeof saved.editedTabs === 'object') {
            Object.keys(saved.editedTabs).forEach(id => { if (saved.editedTabs[id]) state.editedTabs[id] = true; });
        }
    }
    // createTab() activa la primera pestaña de cada modo: se guarda lo recordado para aplicarlo al final
    const rememberedTabs = { single: null, queue: null };
    if (!fromLegacy && saved.activeTabByMode && typeof saved.activeTabByMode === 'object') {
        rememberedTabs.single = saved.activeTabByMode.single || null;
        rememberedTabs.queue = saved.activeTabByMode.queue || null;
    }

    if (saved.mode === 'queue') setMode(true, true); // skipSave: no sobrescribir antes de restaurar pestañas/cola

    const tabIds = new Set();
    (Array.isArray(saved.tabs) ? saved.tabs : []).forEach(tab => {
        if (!tab || !tab.id || tabIds.has(tab.id)) return;
        tabIds.add(tab.id);
        const wasProcessing = tab.dotStatus === 'processing';
        const dotStatus = wasProcessing ? 'error' : (tab.dotStatus || '');
        const tabMode = tab.tabMode === 'queue' || tab.tabMode === 'single'
            ? tab.tabMode : (saved.mode === 'queue' ? 'queue' : 'single');
        const name = tab.name || 'audio';
        createTab(tab.id, name, tabMode);
        if (dotStatus) updateTabStatus(tab.id, dotStatus);
        if (hasSegments(tab.id) && !state.editedTabs[tab.id]) state.transcriptions[tab.id] = renderStore(tab.id);
        const el = textEl(tab.id);
        if (el) el.textContent = state.transcriptions[tab.id] || '';
        if (wasProcessing) {
            addLog('warning', `Transcripción interrumpida: ${name}`);
            dirtyBeforeReady = true;   // guardar el estado ya normalizado para no repetir el aviso
        }
    });

    // Limpieza de datos huérfanos (pestañas que ya no existen)
    [state.transcriptions, state.segmentsStore, state.editedTabs].forEach(obj => {
        Object.keys(obj).forEach(id => { if (!tabIds.has(id)) delete obj[id]; });
    });
    Object.keys(state.fileMetadata).forEach(id => { if (id !== 'single' && !tabIds.has(id)) delete state.fileMetadata[id]; });

    if (Array.isArray(saved.queue) && saved.queue.length > 0) {
        saved.queue.forEach(item => {
            if (item && item.id && !tabIds.has(item.id)) idbDelete(item.id);   // archivo huérfano
        });
        const items = saved.queue.filter(item => item && item.id && tabIds.has(item.id));
        const recovered = await Promise.all(items.map(async item => ({
            item, file: item.status === 'pending' ? await withTimeout(idbGet(item.id), 5000, null) : null
        })));
        recovered.forEach(({ item, file }) => {
            if (item.status === 'pending') {
                if (file) {
                    state.queue.push({ id: item.id, file, name: item.name, size: item.size, status: 'pending', restored: true });
                } else {
                    state.queue.push({ id: item.id, name: item.name, size: item.size, status: 'error' });
                    updateTabStatus(item.id, 'error');
                }
            } else {
                if (item.status === 'processing') dirtyBeforeReady = true;
                state.queue.push({ id: item.id, name: item.name, size: item.size, status: item.status === 'processing' ? 'error' : item.status });
            }
        });
    }

    ['single', 'queue'].forEach(mode => {
        const remembered = rememberedTabs[mode];
        if (!remembered || getTabBtn(remembered)?.dataset.tabMode !== mode) return;
        if (mode === currentMode()) switchTab(remembered);
        else state.activeTabByMode[mode] = remembered;
    });
}

// Botón de la papelera: borra pestañas, cola, archivos guardados y estado
export async function clearAll() {
    if (state.isProcessing) { showToast('Espera a que termine el procesamiento'); return; }
    if (!confirm('¿Borrar todas las transcripciones y archivos guardados?')) return;

    Object.assign(state, {
        queue: [],
        transcriptions: {},
        segmentsStore: {},
        editedTabs: {},
        fileMetadata: {},
        editingStates: {},
        activeTabByMode: { single: null, queue: null },
        singleFileData: null,
        singleFileRestored: false,
    });
    clearTimeout(saveStateTimer);
    saveStateTimer = null;

    dom.tabsHeader.innerHTML = '';
    dom.tabsContent.innerHTML = '';
    renderSingleFile();
    renderQueue();
    updateTabsVisibility();
    updateStartButton();

    try { localStorage.removeItem(LEGACY_STATE_KEY); } catch (e) { }
    await Promise.all([idbClear('files'), idbDelete('app', 'state')]);
    showToast('Todo borrado');
}
