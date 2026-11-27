import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import { ensurePdfUnicodeFonts, prepareSvgForPdfExport } from './pdfFontLoader';

declare module 'jspdf' {
  interface jsPDF {
    svg(element: Node, options?: Record<string, unknown>): Promise<unknown>;
  }
}

/**
 * Sanitizza una stringa per renderla sicura come nome file
 */
export function sanitizeFilename(str: string): string {
  return str
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // rimuove accenti
    .replace(/[^a-zA-Z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

/**
 * Esporta la traccia della verifica scolastica in formato PDF pronto per la stampa in formato A4 verticale (210 x 297 mm)
 */
export async function exportExamWorksheetPDF(
  config: ExamWorksheetConfig,
  svgElement?: SVGSVGElement | null
): Promise<void> {
  const widthMm = 210;
  const heightMm = 297;

  // Inizializza jsPDF in formato A4 verticale in millimetri
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  // Registra i font TrueType Unicode completi (Liberation Sans) con encoding Identity-H
  // per riprodurre fedelmente lettere greche (α, β, γ...), simboli matematici e apici tecnici
  await ensurePdfUnicodeFonts(doc);

  const svg =
    svgElement ||
    (typeof document !== 'undefined'
      ? (document.getElementById('exam-worksheet-svg') as SVGSVGElement | null) ||
        (document.getElementById('exam-modal-preview-svg') as SVGSVGElement | null)
      : null);

  if (!svg) {
    throw new Error('Elemento SVG della tavola di verifica non trovato per la generazione del PDF.');
  }

  let vectorSuccess = false;

  // 1. Esportazione vettoriale tramite svg2pdf
  if (typeof doc.svg === 'function') {
    try {
      const preparedSvg = prepareSvgForPdfExport(svg);
      preparedSvg.setAttribute('width', `${widthMm}mm`);
      preparedSvg.setAttribute('height', `${heightMm}mm`);
      preparedSvg.setAttribute('viewBox', `0 0 ${widthMm} ${heightMm}`);
      preparedSvg.style.width = `${widthMm}mm`;
      preparedSvg.style.height = `${heightMm}mm`;
      preparedSvg.style.pointerEvents = 'auto';

      await doc.svg(preparedSvg, {
        x: 0,
        y: 0,
        width: widthMm,
        height: heightMm,
      });
      vectorSuccess = true;
    } catch (err) {
      console.warn('Vector PDF via svg2pdf failed, falling back to 300 DPI high-res raster:', err);
    }
  }

  // 2. Fallback raster ad altissima risoluzione (300 DPI tipografico)
  if (!vectorSuccess) {
    const dpi = 300;
    const mmToInch = 25.4;
    const canvasWidth = Math.round((widthMm / mmToInch) * dpi); // ~2480 px
    const canvasHeight = Math.round((heightMm / mmToInch) * dpi); // ~3508 px

    const fallbackSvg = svg.cloneNode(true) as SVGSVGElement;
    fallbackSvg.querySelectorAll('[data-export-hide="true"], .no-export').forEach((el) => el.remove());
    fallbackSvg.setAttribute('width', `${canvasWidth}`);
    fallbackSvg.setAttribute('height', `${canvasHeight}`);
    fallbackSvg.setAttribute('viewBox', `0 0 ${widthMm} ${heightMm}`);

    const serializer = new XMLSerializer();
    let svgStr = serializer.serializeToString(fallbackSvg);
    if (!svgStr.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
      svgStr = svgStr.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = canvasWidth;
          canvas.height = canvasHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Impossibile creare il contesto Canvas 2D per il PDF'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvasWidth, canvasHeight);
          ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);

          const imgData = canvas.toDataURL('image/png', 1.0);
          doc.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
          URL.revokeObjectURL(url);
          resolve();
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Caricamento immagine SVG nel canvas non riuscito'));
      };
      img.src = url;
    });
  }

  // Generazione del nome del file significativo e normalizzato (Verifica_...)
  const safeTitle = sanitizeFilename(config.title || 'Verifica');
  const safeClass = config.className ? `_${sanitizeFilename(config.className)}` : '';
  const copiesTag = config.layoutMode === 'double' ? '_2tracce' : '';
  const filename = `Verifica_${safeTitle}${safeClass}${copiesTag}.pdf`;

  doc.save(filename);
}

/**
 * Funzione per aprire la finestra di stampa nativa del browser focalizzata sulla tavola di verifica
 */
export function printExamWorksheet(svgElement?: SVGSVGElement | null): void {
  const svg =
    svgElement ||
    (typeof document !== 'undefined'
      ? (document.getElementById('exam-worksheet-svg') as SVGSVGElement | null) ||
        (document.getElementById('exam-modal-preview-svg') as SVGSVGElement | null)
      : null);

  if (!svg) {
    throw new Error('Elemento da stampare non trovato.');
  }

  const sanitizedSvg = svg.cloneNode(true) as SVGSVGElement;
  sanitizedSvg
    .querySelectorAll('[data-export-hide="true"], .no-export, script')
    .forEach((el) => el.remove());
  sanitizedSvg.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  });

  const printWindow = window.open('', '_blank', 'width=840,height=1100');
  if (!printWindow) {
    throw new Error('Impossibile aprire la finestra di stampa. Verifica il blocco popup.');
  }

  const printDoc = printWindow.document;
  printDoc.title = 'Stampa Verifica';

  const styleEl = printDoc.createElement('style');
  styleEl.textContent = `
    @page {
      size: A4 portrait;
      margin: 0;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    svg {
      width: 100vw;
      height: 100vh;
      max-width: 210mm;
      max-height: 297mm;
      display: block;
    }
  `;
  printDoc.head.appendChild(styleEl);

  const importedSvg = printDoc.importNode(sanitizedSvg, true);
  printDoc.body.replaceChildren(importedSvg);

  printWindow.setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 300);
}
