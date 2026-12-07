// Aviso breve abajo a la derecha (o a todo el ancho en móvil).

import { dom } from './dom.js';

let toastTimer = null;

export function showToast(msg, ms = 2500) {
    dom.toastText.textContent = msg;
    dom.toast.classList.remove('visible');
    void dom.toast.offsetWidth;   // reinicia la animación si ya estaba visible
    dom.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('visible'), ms);
}
