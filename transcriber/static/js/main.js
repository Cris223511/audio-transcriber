// Punto de entrada: conecta los eventos de cada parte y recupera lo guardado en el navegador.

import { dom } from './dom.js';
import { initModals } from './modals.js';
import { initTabs } from './tabs.js';
import { initFiles } from './files.js';
import { initVocabulary } from './vocabulary.js';
import { initFormatModal, updateFormatRow } from './format-modal.js';
import { initDownloads } from './downloads.js';
import { initProcessing } from './processing.js';
import { initSocket } from './socket.js';
import { clearAll, flushSave, restoreState } from './persistence.js';

initModals();
initTabs();
initFiles();
initVocabulary();
initFormatModal();
initDownloads();
initProcessing();
initSocket();

dom.btnClearAll.addEventListener('click', clearAll);

// Guardar lo pendiente si se cierra o se oculta la pestaña del navegador
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
});

updateFormatRow();
restoreState();   // async: la interfaz se actualiza dentro
