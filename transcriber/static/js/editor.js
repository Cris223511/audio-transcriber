// Edición manual del texto de una pestaña, y copiar al portapapeles.

import { contentEl, textEl } from './dom.js';
import { hasSegments, renderStore, state } from './state.js';
import { showToast } from './toast.js';
import { saveState } from './persistence.js';

const trimEnd = s => s.replace(/\s+$/, '');

export function setEditing(id, on) {
    const text = textEl(id);
    const content = contentEl(id);
    if (!text || !content) return;
    state.editingStates[id] = on;
    text.contentEditable = on ? 'true' : 'false';
    text.classList.toggle('editing', on);
    content.querySelector('[data-action="save"]').classList.toggle('visible', on);
    const editBtn = content.querySelector('[data-action="edit"]');
    editBtn.classList.toggle('editing', on);
    editBtn.setAttribute('aria-pressed', String(on));
    editBtn.title = on ? 'Cancelar edición' : 'Editar';
    const label = editBtn.querySelector('.btn-label');
    if (label) label.textContent = on ? 'Cancelar' : 'Editar';
    if (on) text.focus();
}

export function toggleEdit(id) {
    if (id === state.processingId) { showToast('Espera a que termine la transcripción'); return; }
    const text = textEl(id);
    if (!text) return;
    if (state.editingStates[id]) {
        const dirty = trimEnd(text.innerText) !== trimEnd(state.transcriptions[id] || '');
        if (dirty && !confirm('¿Descartar los cambios sin guardar?')) return;
        setEditing(id, false);
        text.textContent = state.transcriptions[id] || '';   // cancelar: descarta lo no guardado
    } else {
        setEditing(id, true);
    }
}

// Si el texto guardado es igual al generado, la pestaña vuelve a seguir el formato elegido
export function saveEdit(id) {
    const text = textEl(id);
    if (!text) return;
    const value = text.innerText;
    const rendered = hasSegments(id) ? renderStore(id) : (state.transcriptions[id] || '');
    if (trimEnd(value) === trimEnd(rendered)) {
        delete state.editedTabs[id];
        state.transcriptions[id] = rendered;
    } else {
        state.editedTabs[id] = true;
        state.transcriptions[id] = value;
    }
    setEditing(id, false);
    text.textContent = state.transcriptions[id];
    showToast('Guardado');
    saveState();
}

// Texto para copiar/descargar: el del DOM mientras se edita, si no el texto guardado
export function getTabText(id) {
    const text = textEl(id);
    if (state.editingStates[id] && text) {
        if (text.getClientRects().length) return text.innerText;
        // innerText de un elemento oculto (pestaña inactiva) pierde los saltos de línea de los <div>
        const clone = text.cloneNode(true);
        clone.removeAttribute('id');
        clone.style.cssText = 'position:fixed;left:-99999px;top:0;width:800px;max-height:none;';
        document.body.appendChild(clone);
        const value = clone.innerText;
        clone.remove();
        return value;
    }
    return state.transcriptions[id] || '';
}

// Copia sin la API del portapapeles (que solo existe en https o localhost)
function legacyCopy(text) {
    const active = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (active && typeof active.focus === 'function') active.focus({ preventScroll: true });
    return ok;
}

export async function copyText(id) {
    const text = getTabText(id);
    if (!text.trim()) { showToast('Sin texto para copiar'); return; }
    let ok = false;
    if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
    }
    if (!ok) ok = legacyCopy(text);   // http://IP-de-la-red no es contexto seguro
    showToast(ok ? 'Copiado' : 'No se pudo copiar');
}
