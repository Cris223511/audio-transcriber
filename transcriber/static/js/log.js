// Panel "Registro": mensajes del servidor y de la propia página.

import { dom } from './dom.js';
import { LOG_ICONS } from './icons.js';

export function addLog(type, msg) {
    const kind = LOG_ICONS[type] ? type : 'info';
    dom.logEmpty.style.display = 'none';
    const item = document.createElement('div');
    item.className = `log-item ${kind}`;
    item.innerHTML = LOG_ICONS[kind];
    const span = document.createElement('span');
    span.textContent = msg == null ? '' : String(msg);   // los mensajes incluyen nombres de archivo: nunca innerHTML
    item.appendChild(span);
    dom.logBox.appendChild(item);
    dom.logBox.scrollTop = dom.logBox.scrollHeight;
}
