// Campo "Palabras clave": nombres, siglas o términos que Whisper debe escribir bien.
// Se guarda con los ajustes y se envía con cada transcripción nueva.

import { dom } from './dom.js';
import { MAX_VOCABULARY_CHARS, state } from './state.js';
import { debouncedSaveState } from './persistence.js';

export function renderVocabulary() {
    dom.vocabInput.value = state.vocabulary;
}

// Texto que se manda al servidor (el servidor lo vuelve a limpiar)
export function vocabularyForJob() {
    return state.vocabulary.trim().slice(0, MAX_VOCABULARY_CHARS);
}

export function initVocabulary() {
    dom.vocabInput.maxLength = MAX_VOCABULARY_CHARS;
    dom.vocabInput.addEventListener('input', () => {
        state.vocabulary = dom.vocabInput.value.slice(0, MAX_VOCABULARY_CHARS);
        debouncedSaveState();
    });
}
