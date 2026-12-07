// Modal "Formato de salida": por hablante o clásico, número de hablantes y vista previa.

import { dom, textEl } from './dom.js';
import { FORMAT_NAMES, hasSegments, renderStore, state } from './state.js';
import { renderSegments } from './render.js';
import { escapeHtml } from './utils.js';
import { showToast } from './toast.js';
import { closeModal, openModal } from './modals.js';
import { normalizeSpeakers, saveState } from './persistence.js';

// Conversación de ejemplo para la vista previa
const SAMPLE_SEGMENTS = [
    { start: 0.0, end: 4.6, text: 'Buenos días a todos. Empecemos con la reunión de seguimiento del proyecto.' },
    { start: 4.6, end: 9.4, text: 'Primero revisamos los avances de la semana y luego los pendientes.' },
    { start: 10.2, end: 16.1, text: 'Perfecto. Por mi parte, terminamos el diseño de la página principal y ya está en pruebas.' },
    { start: 16.7, end: 22.3, text: 'Yo tengo una duda con las fechas de entrega del módulo de pagos.' },
    { start: 23.0, end: 29.5, text: 'Buena pregunta. La entrega se movió al viernes, lo confirmé ayer con el cliente.' },
    { start: 30.2, end: 38.6, text: 'Entonces nos da tiempo de corregir los errores que salieron en las pruebas del martes.' },
    { start: 38.6, end: 45.8, text: 'Sí, ya los tengo anotados y los reparto hoy en la tarde.' },
    { start: 46.7, end: 52.9, text: 'Genial. Si necesitan apoyo con las pruebas, me avisan.' },
    { start: 53.6, end: 58.1, text: 'Listo. Nos vemos el jueves para la siguiente revisión.' }
];
const SAMPLE_LABELS = [0, 0, 1, 2, 0, 1, 1, 2, 0];

let fmtDraft = { format: 'speakers', speakers: 'auto' };   // lo elegido en el modal, aún sin aplicar
let previewTimer = null;

export function updateFormatRow() {
    let text;
    if (state.outputFormat === 'classic') text = 'Clásico (bloques de 30 s)';
    else text = state.numSpeakers === 'auto' ? 'Por hablante · Auto' : `Por hablante · ${state.numSpeakers} hablantes`;
    dom.formatValue.textContent = text;
    dom.formatValue.title = text;
}

// Colorea cada tipo de línea del ejemplo (número, hablante, tiempo)
function buildPreviewHtml(format) {
    const text = renderSegments({ segs: SAMPLE_SEGMENTS, labels: SAMPLE_LABELS }, format);
    return text.replace(/\s+$/, '').split('\n').map(line => {
        const t = line.trim();
        const safe = escapeHtml(line);
        const m = /^Speaker (\d+)$/.exec(t);
        if (m) return `<span class="pv-spk pv-spk-${(Number(m[1]) - 1) % 6}">${safe}</span>`;
        if (/^\d+$/.test(t) || t === 'S') return `<span class="pv-num">${safe}</span>`;
        if (t === 'Vocero') return `<span class="pv-voc">${safe}</span>`;
        if (/^\d{2,}:\d{2} - \d{2,}:\d{2}$/.test(t)) return `<span class="pv-time">${safe}</span>`;
        return safe;
    }).join('\n');
}

function syncFormatModal(animate) {
    dom.fmtOptionEls.forEach(el => {
        const on = el.dataset.format === fmtDraft.format;
        el.setAttribute('aria-checked', String(on));
        el.tabIndex = on ? 0 : -1;
    });
    dom.fmtSpeakerEls.forEach(el => {
        const on = String(fmtDraft.speakers) === el.dataset.speakers;
        el.setAttribute('aria-checked', String(on));
        el.tabIndex = on ? 0 : -1;
    });
    dom.fmtSpeakers.hidden = fmtDraft.format !== 'speakers';
    dom.fmtCaption.textContent = fmtDraft.format === 'classic'
        ? 'Bloques de 30 s'
        : (fmtDraft.speakers === 'auto' ? 'Hablantes: detección automática' : `Hablantes: ${fmtDraft.speakers}`);

    const preview = dom.fmtPreview;
    if (preview.dataset.format === fmtDraft.format) return;
    preview.dataset.format = fmtDraft.format;
    const html = buildPreviewHtml(fmtDraft.format);
    clearTimeout(previewTimer);
    if (!animate) {
        preview.classList.remove('fading');
        preview.innerHTML = html;
        preview.scrollTop = 0;
        return;
    }
    preview.classList.add('fading');
    previewTimer = setTimeout(() => {
        preview.innerHTML = html;
        preview.scrollTop = 0;
        preview.classList.remove('fading');
    }, 140);
}

function openFormatModal() {
    fmtDraft = { format: state.outputFormat, speakers: state.numSpeakers };
    syncFormatModal(false);
    openModal(dom.formatModalOverlay, dom.fmtOptionEls.find(el => el.dataset.format === fmtDraft.format));
}

// Aplica el formato y vuelve a generar el texto de las pestañas no editadas a mano
function applyFormat() {
    state.outputFormat = fmtDraft.format === 'classic' ? 'classic' : 'speakers';
    state.numSpeakers = normalizeSpeakers(fmtDraft.speakers);
    closeModal(dom.formatModalOverlay);
    updateFormatRow();

    let skipped = 0;
    Object.keys(state.segmentsStore).forEach(id => {
        const el = textEl(id);
        if (!el || !hasSegments(id)) return;
        if (state.editedTabs[id]) { skipped++; return; }
        const prev = state.transcriptions[id] || '';
        state.transcriptions[id] = renderStore(id);
        // En modo edición solo se refresca si el usuario aún no tocó el texto
        if (!state.editingStates[id] || el.textContent === prev) el.textContent = state.transcriptions[id];
    });

    let msg = `Formato aplicado: ${FORMAT_NAMES[state.outputFormat]}`;
    if (skipped) {
        msg += skipped === 1
            ? ' · 1 transcripción editada conserva su texto'
            : ` · ${skipped} transcripciones editadas conservan su texto`;
    }
    showToast(msg, skipped ? 4500 : 2500);
    saveState();
}

// Grupo de radios accesible: clic, flechas, Inicio/Fin, Espacio/Enter
function setupRadioGroup(items, onSelect) {
    items.forEach((el, i) => {
        el.addEventListener('click', () => onSelect(el));
        el.addEventListener('keydown', e => {
            let next = null;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % items.length;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = items.length - 1;
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onSelect(el); return; }
            if (next === null) return;
            e.preventDefault();
            e.stopPropagation();
            onSelect(items[next]);
            items[next].focus();
        });
    });
}

export function initFormatModal() {
    setupRadioGroup(dom.fmtOptionEls, el => {
        fmtDraft.format = el.dataset.format === 'classic' ? 'classic' : 'speakers';
        syncFormatModal(true);
    });
    setupRadioGroup(dom.fmtSpeakerEls, el => {
        fmtDraft.speakers = normalizeSpeakers(el.dataset.speakers);
        syncFormatModal(true);
    });
    dom.btnFormat.addEventListener('click', openFormatModal);
    dom.fmtAccept.addEventListener('click', applyFormat);
}
