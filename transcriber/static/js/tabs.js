// Pestañas de resultados: una por archivo. Cada modo (Individual / Cola) muestra solo las suyas.

import { contentEl, dom } from './dom.js';
import { currentMode, state } from './state.js';
import { escapeHtml } from './utils.js';
import { ICON } from './icons.js';
import { idbDelete } from './idb.js';
import { showToast } from './toast.js';
import { handleModalKey } from './modals.js';
import { debouncedSaveState, saveState } from './persistence.js';
import { renderQueue, updateStartButton } from './files.js';
import { copyText, saveEdit, toggleEdit } from './editor.js';
import { openDownloadAll, openDownloadFor } from './downloads.js';

export function getTabBtn(id) {
    return document.getElementById(`tab-${id}`);
}

export function tabsOfMode(mode) {
    return [...dom.tabsHeader.querySelectorAll('.tab-btn')].filter(b => b.dataset.tabMode === mode);
}

export function visibleTabs() {
    return tabsOfMode(currentMode());
}

export function getTabName(id) {
    return getTabBtn(id)?.dataset.name || state.fileMetadata[id]?.name || 'audio';
}

export function createTab(id, name, tabMode = null) {
    const mode = tabMode || currentMode();
    const safeName = escapeHtml(name);

    // role="tab" en un <div>: la "x" es un <button> anidado (no se permiten botones dentro de botones)
    const btn = document.createElement('div');
    btn.className = 'tab-btn';
    btn.id = `tab-${id}`;
    btn.dataset.id = id;
    btn.dataset.name = name;
    btn.dataset.tabMode = mode;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.setAttribute('aria-controls', `content-${id}`);
    btn.tabIndex = -1;
    btn.title = name;
    if (mode !== currentMode()) btn.style.display = 'none';
    btn.innerHTML = `<span class="tab-status" aria-hidden="true"></span><span class="tab-label">${safeName}</span><button type="button" class="tab-close" tabindex="-1" title="Cerrar" aria-label="Cerrar ${safeName}">${ICON.close}</button>`;
    dom.tabsHeader.appendChild(btn);

    const content = document.createElement('div');
    content.className = 'tab-content';
    content.id = `content-${id}`;
    content.dataset.id = id;
    content.dataset.tabMode = mode;
    content.setAttribute('role', 'tabpanel');
    content.setAttribute('aria-labelledby', `tab-${id}`);
    content.innerHTML = `
        <div class="result-card">
            <div class="result-header">
                <div class="result-filename">
                    ${ICON.music}
                    <span class="result-filename-text" title="${safeName}">${safeName}</span>
                </div>
                <div class="result-actions">
                    <button type="button" class="btn-action" data-action="edit" aria-pressed="false" title="Editar">${ICON.edit}<span class="btn-label">Editar</span></button>
                    <button type="button" class="btn-action save-btn" data-action="save">${ICON.save}Guardar</button>
                    <button type="button" class="btn-action" data-action="copy">${ICON.copy}Copiar</button>
                    <button type="button" class="btn-action" data-action="download" aria-haspopup="dialog">${ICON.download}Descargar</button>
                    <button type="button" class="btn-action" data-action="download-all" aria-haspopup="dialog">${ICON.downloadAll}Descargar todo</button>
                </div>
            </div>
            <div class="result-text" id="text-${id}" contenteditable="false" aria-label="Transcripción de ${safeName}"></div>
        </div>
    `;
    dom.tabsContent.appendChild(content);

    if (mode === currentMode() && !tabsOfMode(mode).some(b => b.classList.contains('active'))) switchTab(id);
    updateTabsVisibility();
}

export function deactivateTabs() {
    dom.tabsHeader.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
        b.tabIndex = -1;
    });
    dom.tabsContent.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
}

export function switchTab(id, focus = false) {
    const btn = getTabBtn(id);
    if (!btn) return;
    dom.tabsHeader.querySelectorAll('.tab-btn').forEach(b => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;   // roving tabindex
    });
    dom.tabsContent.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `content-${id}`));
    state.activeTabByMode[btn.dataset.tabMode] = id;
    if (focus) {
        btn.focus({ preventScroll: true });
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    debouncedSaveState();
}

// Activa la pestaña del archivo en proceso solo si pertenece al modo visible
export function showProcessingTab(id) {
    const btn = getTabBtn(id);
    if (!btn) return;
    if (btn.dataset.tabMode === currentMode()) switchTab(id);
    else state.activeTabByMode[btn.dataset.tabMode] = id;
}

export function updateTabsVisibility() {
    dom.tabsContainer.classList.toggle('visible', visibleTabs().length > 0);
}

export function updateTabStatus(id, status) {
    const dot = getTabBtn(id)?.querySelector('.tab-status');
    if (dot) dot.className = `tab-status ${status || ''}`.trim();
}

export function closeTab(id) {
    const queueItem = state.queue.find(f => f.id === id);
    if (id === state.processingId || (queueItem && queueItem.status === 'processing')) {
        showToast('No se puede cerrar mientras procesa');
        return;
    }
    const btn = getTabBtn(id);
    const mode = btn?.dataset.tabMode || (queueItem ? 'queue' : 'single');
    const wasActive = !!btn && btn.classList.contains('active');
    const hadFocus = !!btn && btn.contains(document.activeElement);
    let neighbour = null;
    if (wasActive) {
        const list = tabsOfMode(mode);
        const idx = list.indexOf(btn);
        neighbour = list[idx + 1] || list[idx - 1] || null;   // derecha, si no izquierda
    }

    if (queueItem) {
        state.queue = state.queue.filter(f => f.id !== id);
        idbDelete(id);
    }
    delete state.transcriptions[id];
    delete state.segmentsStore[id];
    delete state.editedTabs[id];
    delete state.editingStates[id];
    delete state.fileMetadata[id];
    btn?.remove();
    contentEl(id)?.remove();
    if (state.activeTabByMode[mode] === id) state.activeTabByMode[mode] = null;
    if (neighbour) switchTab(neighbour.dataset.id, hadFocus);

    renderQueue();
    updateTabsVisibility();
    updateStartButton();
    saveState();
}

// Flechas para cambiar de pestaña (Inicio/Fin solo con el foco en la barra de pestañas)
function handleTabKeys(e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;

    const inTablist = dom.tabsHeader.contains(document.activeElement);
    const tabs = visibleTabs();
    if (tabs.length < 2) return;
    const idx = tabs.findIndex(b => b.classList.contains('active'));
    let next;
    switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowUp':
            next = idx <= 0 ? tabs.length - 1 : idx - 1;
            break;
        case 'ArrowRight':
        case 'ArrowDown':
            next = idx === -1 || idx >= tabs.length - 1 ? 0 : idx + 1;
            break;
        case 'Home':
            if (!inTablist) return;
            next = 0;
            break;
        case 'End':
            if (!inTablist) return;
            next = tabs.length - 1;
            break;
        default:
            return;
    }
    e.preventDefault();
    switchTab(tabs[next].dataset.id, true);
}

export function initTabs() {
    dom.tabsHeader.addEventListener('click', e => {
        const closeBtn = e.target.closest('.tab-close');
        const tab = e.target.closest('.tab-btn');
        if (!tab) return;
        if (closeBtn) {
            e.stopPropagation();
            closeTab(tab.dataset.id);
            return;
        }
        switchTab(tab.dataset.id, true);
    });

    dom.tabsContent.addEventListener('click', e => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const id = btn.closest('.tab-content')?.dataset.id;
        if (!id) return;
        switch (btn.dataset.action) {
            case 'edit': toggleEdit(id); break;
            case 'save': saveEdit(id); break;
            case 'copy': copyText(id); break;
            case 'download': openDownloadFor(id); break;
            case 'download-all': openDownloadAll(); break;
        }
    });

    // Teclado global: primero los modales (Escape / Tab), después la navegación entre pestañas
    document.addEventListener('keydown', e => {
        if (handleModalKey(e)) return;
        handleTabKeys(e);
    });
}
