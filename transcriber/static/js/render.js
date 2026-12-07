// Construcción del texto a partir de los segmentos del servidor. Funciones puras: no tocan el DOM ni el estado.

export function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// Signos que se saltan al poner la primera letra en mayúscula
const CAPITALIZE_SKIP = '¿¡"\'«(\u2014';

export function capitalizeFirst(text) {
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
        if (CAPITALIZE_SKIP.includes(s[i])) continue;
        return s.slice(0, i) + s[i].toUpperCase() + s.slice(i + 1);
    }
    return s;
}

// Formato clásico: bloques de 30 s "S / Vocero"
export function renderClassic(segs) {
    if (!Array.isArray(segs) || !segs.length) return '';
    let out = '';
    let blkStart = segs[0].start;
    let blkEnd = segs[0].end;
    let texts = [segs[0].text];
    for (let i = 1; i < segs.length; i++) {
        const seg = segs[i];
        if (seg.start - blkStart >= 30 && texts.length) {
            out += `S\nVocero\n${fmtTime(blkStart)} - ${fmtTime(blkEnd)}\n${texts.join(' ')}\n\n`;
            blkStart = seg.start;
            texts = [];
        }
        texts.push(seg.text);
        blkEnd = seg.end;
    }
    if (texts.length) out += `S\nVocero\n${fmtTime(blkStart)} - ${fmtTime(blkEnd)}\n${texts.join(' ')}\n\n`;
    return out;
}

// Formato por hablante: un párrafo numerado por turno (segmentos seguidos del mismo hablante)
export function renderSpeakers(segs, labels) {
    if (!Array.isArray(segs) || !segs.length) return '';
    const lab = Array.isArray(labels) ? labels : [];
    const fallback = lab.length < segs.length;   // sin diarización (o incompleta): también corta por pausas
    let out = '';
    let n = 0;
    let turn = null;
    const flush = () => {
        if (!turn) return;
        n += 1;
        out += `${n}\nSpeaker ${turn.label + 1}\n${fmtTime(turn.start)} - ${fmtTime(turn.end)}\n${capitalizeFirst(turn.texts.join(' '))}\n\n`;
    };
    for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const raw = i < lab.length ? lab[i] : 0;
        const label = Number.isInteger(raw) && raw >= 0 ? raw : 0;
        const gapBreak = fallback && turn !== null &&
            Math.round((seg.start - turn.end) * 100) / 100 >= 2.0;
        if (!turn || label !== turn.label || gapBreak) {
            flush();
            turn = { label, start: seg.start, end: seg.end, texts: [] };
        }
        turn.texts.push(seg.text);
        turn.end = seg.end;
    }
    flush();
    return out;
}

export function renderSegments(store, format) {
    if (!store || !Array.isArray(store.segs) || !store.segs.length) return '';
    return format === 'classic' ? renderClassic(store.segs) : renderSpeakers(store.segs, store.labels);
}

// Limpia los segmentos leídos del almacenamiento local (datos guardados por versiones anteriores)
export function normalizeStore(raw) {
    if (!raw || !Array.isArray(raw.segs)) return null;
    const segs = raw.segs
        .filter(s => s && typeof s.text === 'string')
        .map(s => ({ id: s.id, start: Number(s.start) || 0, end: Number(s.end) || 0, text: s.text }));
    return { segs, labels: Array.isArray(raw.labels) ? raw.labels.slice() : null };
}

// Adivina el formato de un texto ya escrito (por ejemplo, uno editado a mano)
export function detectFormat(text) {
    if (/^Speaker \d+$/m.test(text)) return 'speakers';
    if (/^Vocero$/m.test(text)) return 'classic';
    return null;
}
