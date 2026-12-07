// Modal "Descargar": una pestaña o todas las del modo visible, en TXT o PDF.

import { dom } from './dom.js';
import { FORMAT_NAMES, hasSegments, state } from './state.js';
import { detectFormat } from './render.js';
import { escapeHtml, safeBaseName, uniqueFileName } from './utils.js';
import { addLog } from './log.js';
import { showToast } from './toast.js';
import { closeModal, openModal } from './modals.js';
import { getTabName, visibleTabs } from './tabs.js';
import { getTabText } from './editor.js';
import { buildPdfBlob } from './pdf.js';

let downloadIds = [];

export function openDownloadFor(id) {
    if (!getTabText(id).trim()) { showToast('Sin texto para descargar'); return; }
    downloadIds = [id];
    dom.dlTitle.textContent = 'Descargar';
    dom.dlSubtitle.textContent = getTabName(id);
    dom.dlList.innerHTML = '';
    dom.dlList.hidden = true;
    openModal(dom.downloadModalOverlay);
}

export function openDownloadAll() {
    const ids = visibleTabs().map(b => b.dataset.id).filter(id => getTabText(id).trim());
    if (!ids.length) { showToast('Sin texto para descargar'); return; }
    downloadIds = ids;
    dom.dlTitle.textContent = 'Descargar todo';
    dom.dlSubtitle.textContent = ids.length === 1 ? '1 transcripción' : `${ids.length} transcripciones`;
    dom.dlList.innerHTML = ids.map(id => {
        const name = escapeHtml(getTabName(id));
        return `<li title="${name}">${name}</li>`;
    }).join('');
    dom.dlList.hidden = false;
    openModal(dom.downloadModalOverlay);
}

function triggerDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);   // revocar en el acto puede cancelar la descarga
}

// Chromium descarta en silencio las descargas que superan ~10 por segundo (con 80 ms llegaban 12 de 15).
// Se encadenan cada 150 ms: cada una programa la siguiente, así un hilo ocupado nunca las amontona.
const DOWNLOAD_SPACING_MS = 150;

function triggerDownloadsSpaced(files) {
    let i = 0;
    const next = () => {
        const f = files[i++];
        triggerDownload(f.blob, f.fileName);
        if (i < files.length) setTimeout(next, DOWNLOAD_SPACING_MS);
    };
    next();
}

export function detectFormatName(text) {
    const format = detectFormat(text);
    return format ? FORMAT_NAMES[format] : 'Texto';
}

// Formato que se anota en el PDF: el elegido, o el que parece tener el texto si fue editado
function formatLabelFor(id, text) {
    if (hasSegments(id) && !state.editedTabs[id] && !state.editingStates[id]) return FORMAT_NAMES[state.outputFormat];
    const label = detectFormatName(text);
    return state.editedTabs[id] ? `${label} (editado)` : label;
}

function downloadAs(fmt) {
    const ids = downloadIds.slice();
    closeModal(dom.downloadModalOverlay);
    if (fmt === 'pdf' && !(window.jspdf && window.jspdf.jsPDF)) {
        showToast('No se pudo cargar el generador de PDF');
        return;
    }
    // 1) Generar todos los archivos de forma síncrona
    const used = new Set();
    const files = [];
    ids.forEach(id => {
        const text = getTabText(id);
        if (!text.trim()) return;
        const name = getTabName(id);
        try {
            const blob = fmt === 'pdf'
                ? buildPdfBlob(text, name, formatLabelFor(id, text))
                : new Blob([text], { type: 'text/plain;charset=utf-8' });
            files.push({ blob, fileName: uniqueFileName(`${safeBaseName(name)}_transcripcion`, fmt, used) });
        } catch (e) {
            addLog('error', `No se pudo generar el ${fmt.toUpperCase()} de ${name}`);
        }
    });
    if (!files.length) { showToast('Sin texto para descargar'); return; }
    // 2) Lanzar las descargas seguidas, sin esperar a que termine ninguna
    triggerDownloadsSpaced(files);
    if (files.length === 1) showToast('Descargando');
    else showToast(`Descargando ${files.length} archivos · si el navegador lo pide, permite las descargas múltiples`, 5000);
}

export function initDownloads() {
    dom.downloadModalOverlay.querySelectorAll('[data-download-format]').forEach(btn => {
        btn.addEventListener('click', () => downloadAs(btn.dataset.downloadFormat));
    });
}
