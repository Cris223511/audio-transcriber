// PDF A4 de una transcripción con jsPDF (cargado como script global en index.html).

import { detectFormatName } from './downloads.js';

const PDF_STYLES = {
    num: { size: 8, style: 'normal', color: [140, 140, 140], lh: 4.2 },
    speaker: { size: 10, style: 'bold', color: [30, 30, 30], lh: 5.2 },
    time: { size: 9, style: 'normal', color: [120, 120, 120], lh: 4.8 },
    body: { size: 10, style: 'normal', color: [50, 50, 50], lh: 5.2 }
};

// Tipo de línea según el formato de salida: número, hablante, tiempo o texto
function classifyPdfLine(line) {
    const t = line.trim();
    if (!t) return 'blank';
    if (/^\d+$/.test(t) || /^S$/.test(t)) return 'num';
    if (/^(Speaker \d+|Vocero)$/.test(t)) return 'speaker';
    if (/^\d{2,}:\d{2} - \d{2,}:\d{2}$/.test(t)) return 'time';
    return 'body';
}

export function buildPdfBlob(text, name, formatLabel) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const margin = 20;
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const maxW = pageW - margin * 2;
    const bottom = pageH - margin;
    const base = String(name || 'audio').replace(/\.[^./\\]+$/, '') || 'audio';
    const title = `Transcripción de ${base}`;
    let y = margin;

    const applyStyle = st => {
        doc.setFont('helvetica', st.style);
        doc.setFontSize(st.size);
        doc.setTextColor(st.color[0], st.color[1], st.color[2]);
    };
    const newPage = () => { doc.addPage(); y = margin; };

    doc.setProperties({ title });

    // Título
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 30, 30);
    doc.splitTextToSize(title, maxW).forEach(line => {
        doc.text(line, margin, y, { baseline: 'top' });
        y += 6.5;
    });

    // Subtítulo: formato y fecha
    const fecha = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(130, 130, 130);
    doc.text(`Formato: ${formatLabel || detectFormatName(text)} · ${fecha}`, margin, y + 0.5, { baseline: 'top' });
    y += 7;

    // Separador
    doc.setDrawColor(190, 190, 190);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
    y += 6;

    // Cuerpo
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const kinds = lines.map(classifyPdfLine);
    const isHeader = k => k === 'num' || k === 'speaker' || k === 'time';

    for (let i = 0; i < lines.length; i++) {
        const kind = kinds[i];
        if (kind === 'blank') {
            if (y > margin) y += 3.2;
            continue;
        }
        if (isHeader(kind)) {
            // Mantener la cabecera del párrafo junto a su primera línea de texto
            if (i === 0 || !isHeader(kinds[i - 1])) {
                let need = 0;
                let j = i;
                while (j < lines.length && isHeader(kinds[j])) { need += PDF_STYLES[kinds[j]].lh; j++; }
                if (j < lines.length && kinds[j] === 'body') need += PDF_STYLES.body.lh;
                if (y + need > bottom && y > margin) newPage();
            }
            const st = PDF_STYLES[kind];
            if (y + st.lh > bottom) newPage();
            applyStyle(st);
            doc.text(lines[i].trim(), margin, y, { baseline: 'top' });
            y += st.lh;
            continue;
        }
        applyStyle(PDF_STYLES.body);
        doc.splitTextToSize(lines[i], maxW).forEach(wline => {
            if (y + PDF_STYLES.body.lh > bottom) {
                newPage();
                applyStyle(PDF_STYLES.body);
            }
            doc.text(wline, margin, y, { baseline: 'top' });
            y += PDF_STYLES.body.lh;
        });
    }

    // Pie de página
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(150, 150, 150);
        doc.text(`Página ${p} de ${total}`, pageW / 2, pageH - 10, { align: 'center' });
    }
    return doc.output('blob');
}
