// Referencias a los elementos fijos de la página (index.html). Los módulos se cargan con el DOM ya listo.

const byId = id => document.getElementById(id);

export const dom = {
    modeSingle: byId('modeSingle'),
    modeQueue: byId('modeQueue'),
    labelMultiple: byId('labelMultiple'),
    dropHint: byId('dropHint'),
    dropzone: byId('dropzone'),
    fileInput: byId('fileInput'),
    singleFile: byId('singleFile'),
    singleFileName: byId('singleFileName'),
    singleFileSize: byId('singleFileSize'),
    singleFileInfo: byId('singleFileInfo'),
    singleFileRemove: byId('singleFileRemove'),
    queueSection: byId('queueSection'),
    queueList: byId('queueList'),
    queueCount: byId('queueCount'),
    formatValue: byId('formatValue'),
    btnFormat: byId('btnFormat'),
    vocabInput: byId('vocabInput'),
    btnStart: byId('btnStart'),
    progressMini: byId('progressMini'),
    progressLabel: byId('progressLabel'),
    progressPercent: byId('progressPercent'),
    progressTrack: byId('progressTrack'),
    progressFill: byId('progressFill'),
    logBox: byId('logBox'),
    logEmpty: byId('logEmpty'),
    tabsContainer: byId('tabsContainer'),
    tabsHeader: byId('tabsHeader'),
    tabsContent: byId('tabsContent'),
    btnClearAll: byId('btnClearAll'),
    toast: byId('toast'),
    toastText: byId('toastText'),
    fileModalOverlay: byId('fileModalOverlay'),
    fileModalBody: byId('fileModalBody'),
    downloadModalOverlay: byId('downloadModalOverlay'),
    dlTitle: byId('dlTitle'),
    dlSubtitle: byId('dlSubtitle'),
    dlList: byId('dlList'),
    formatModalOverlay: byId('formatModalOverlay'),
    fmtSpeakers: byId('fmtSpeakers'),
    fmtCaption: byId('fmtCaption'),
    fmtPreview: byId('fmtPreview'),
    fmtAccept: byId('fmtAccept'),
};

dom.fmtOptionEls = [...dom.formatModalOverlay.querySelectorAll('.fmt-option')];
dom.fmtSpeakerEls = [...dom.formatModalOverlay.querySelectorAll('[data-speakers]')];

// Texto de una pestaña y su contenedor (se crean al vuelo en tabs.js)
export const textEl = id => byId(`text-${id}`);
export const contentEl = id => byId(`content-${id}`);
