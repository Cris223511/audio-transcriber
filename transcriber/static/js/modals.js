// Modales: Escape cierra el de arriba, Tab no sale del diálogo, el foco vuelve a donde estaba al cerrar.

import { dom } from './dom.js';
import { state } from './state.js';
import { escapeHtml, fmtDuration, formatBytes } from './utils.js';
import { ICON } from './icons.js';

const modalStack = [];
let overlayPointerTarget = null;

function getFocusable(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]')]
        .filter(el => !el.disabled && el.tabIndex >= 0 && !el.closest('[hidden]') && el.getClientRects().length > 0);
}

// Bloquea el scroll de fondo sin que la página "salte" al desaparecer la barra
function lockScroll() {
    if (document.body.classList.contains('modal-open')) return;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0) document.body.style.paddingRight = scrollbar + 'px';
    document.body.classList.add('modal-open');
}

function unlockScroll() {
    document.body.classList.remove('modal-open');
    document.body.style.paddingRight = '';
}

export function openModal(overlay, focusEl = null) {
    if (modalStack.some(m => m.overlay === overlay)) return;
    modalStack.push({ overlay, restore: document.activeElement });
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    lockScroll();
    const dialog = overlay.querySelector('[role="dialog"]');
    dialog.scrollTop = 0;
    requestAnimationFrame(() => {
        if (!overlay.classList.contains('open')) return;
        const target = focusEl || dialog.querySelector('[data-autofocus]') || getFocusable(dialog)[0] || dialog;
        target.focus({ preventScroll: true });
    });
}

export function closeModal(overlay) {
    const idx = modalStack.findIndex(m => m.overlay === overlay);
    if (idx === -1) return;
    const [entry] = modalStack.splice(idx, 1);
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    if (!modalStack.length) unlockScroll();
    const back = entry.restore;
    if (back && back !== document.body && document.contains(back) && typeof back.focus === 'function') {
        back.focus({ preventScroll: true });
    }
}

function closeTopModal() {
    const top = modalStack[modalStack.length - 1];
    if (!top) return false;
    closeModal(top.overlay);
    return true;
}

function trapFocus(e) {
    const top = modalStack[modalStack.length - 1];
    if (!top) return;
    const dialog = top.overlay.querySelector('[role="dialog"]');
    const items = getFocusable(dialog);
    if (!items.length) { e.preventDefault(); dialog.focus(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!dialog.contains(active)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && (active === first || active === dialog)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

// Teclado con un modal abierto. Devuelve true si la tecla le pertenece al modal.
export function handleModalKey(e) {
    if (!modalStack.length) return false;
    if (e.key === 'Escape') { e.preventDefault(); closeTopModal(); }
    else if (e.key === 'Tab') trapFocus(e);
    return true;
}

// Modal de detalles del archivo
export function openInfoModal(metaId) {
    const meta = state.fileMetadata[metaId];
    if (!meta) return;
    const modified = meta.lastModified ? new Date(meta.lastModified).toLocaleString('es-PE') : 'No disponible';
    dom.fileModalBody.innerHTML = `
        <div class="meta-file-icon">${ICON.music}</div>
        <div class="meta-row"><span class="meta-label">Nombre</span><span class="meta-value">${escapeHtml(meta.name)}</span></div>
        <div class="meta-row"><span class="meta-label">Tamaño</span><span class="meta-value">${formatBytes(meta.size)}</span></div>
        <div class="meta-row"><span class="meta-label">Duración</span><span class="meta-value">${fmtDuration(meta.duration)}</span></div>
        <div class="meta-row"><span class="meta-label">Tipo</span><span class="meta-value">${escapeHtml(meta.type || 'audio/mpeg')}</span></div>
        <div class="meta-row"><span class="meta-label">Modificado</span><span class="meta-value">${modified}</span></div>
    `;
    openModal(dom.fileModalOverlay);
}

export function initModals() {
    [dom.fileModalOverlay, dom.downloadModalOverlay, dom.formatModalOverlay].forEach(overlay => {
        overlay.addEventListener('pointerdown', e => { overlayPointerTarget = e.target; });
        overlay.addEventListener('click', e => {
            // Clic fuera del diálogo (que empezó también fuera, para no cerrar al seleccionar texto)
            if (e.target === overlay && overlayPointerTarget === overlay) closeModal(overlay);
            else if (e.target.closest('[data-close-modal]')) closeModal(overlay);
            overlayPointerTarget = null;
        });
    });
}
