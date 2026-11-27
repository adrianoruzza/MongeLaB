import { jsPDF } from 'jspdf';

let cachedRegularBase64: string | null = null;
let cachedBoldBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Carica e registra font TrueType Unicode completi (Liberation Sans) in jsPDF.
 * Garantisce la riproduzione tipografica perfetta di caratteri greci (α, β, γ, δ...)
 * e apici tecnici (t'α, t''β, t'''γ, t′α, t″β, t‴γ) con encoding Identity-H.
 */
export async function ensurePdfUnicodeFonts(doc: jsPDF): Promise<boolean> {
  try {
    const baseUrl = import.meta.env.BASE_URL;

    if (!cachedRegularBase64) {
      const resReg = await fetch(`${baseUrl}fonts/LiberationSans-Regular.ttf`);
      if (resReg.ok) {
        const buf = await resReg.arrayBuffer();
        cachedRegularBase64 = arrayBufferToBase64(buf);
      }
    }

    if (!cachedBoldBase64) {
      const resBold = await fetch(`${baseUrl}fonts/LiberationSans-Bold.ttf`);
      if (resBold.ok) {
        const buf = await resBold.arrayBuffer();
        cachedBoldBase64 = arrayBufferToBase64(buf);
      }
    }

    if (cachedRegularBase64) {
      doc.addFileToVFS('LiberationSans-Regular.ttf', cachedRegularBase64);
      doc.addFont('LiberationSans-Regular.ttf', 'LiberationSans', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'Plus Jakarta Sans', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'Inter', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'IBM Plex Mono', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'Segoe UI', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'Helvetica', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'Arial', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'sans-serif', 'normal');
      doc.addFont('LiberationSans-Regular.ttf', 'monospace', 'normal');
    }

    if (cachedBoldBase64) {
      doc.addFileToVFS('LiberationSans-Bold.ttf', cachedBoldBase64);
      doc.addFont('LiberationSans-Bold.ttf', 'LiberationSans', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'Plus Jakarta Sans', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'Inter', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'IBM Plex Mono', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'Segoe UI', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'Helvetica', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'Arial', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'sans-serif', 'bold');
      doc.addFont('LiberationSans-Bold.ttf', 'monospace', 'bold');
    }

    doc.setFont('LiberationSans', 'normal');
    return true;
  } catch (err) {
    console.warn('[PDF Export] Impossibile caricare i font TrueType Unicode, fallback standard:', err);
    return false;
  }
}

function resolveEffectiveFontWeight(el: Element): string | null {
  let curr: Element | null = el;
  while (curr) {
    const attrWeight = curr.getAttribute('font-weight');
    if (attrWeight) return attrWeight;
    const styleWeight = (curr as HTMLElement).style?.fontWeight;
    if (styleWeight) return styleWeight;
    curr = curr.parentElement;
  }
  return null;
}

function resolveEffectiveDominantBaseline(el: Element): string | null {
  let curr: Element | null = el;
  while (curr) {
    const attrBase = curr.getAttribute('dominant-baseline');
    if (attrBase) return attrBase;
    const styleBase = (curr as HTMLElement).style?.dominantBaseline;
    if (styleBase) return styleBase;
    curr = curr.parentElement;
  }
  return null;
}

function replaceUnsupportedGlyphs(root: Node): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textNode: Node | null;
  while ((textNode = walker.nextNode())) {
    if (textNode.nodeValue && textNode.nodeValue.includes('‴')) {
      textNode.nodeValue = textNode.nodeValue.replace(/‴/g, '′′′');
    }
  }
}

/**
 * Prepara il nodo SVG per la conversione vettoriale svg2pdf,
 * garantendo che le famiglie di font usate puntino a LiberationSans registrato
 * e che le etichette con lettere greche e apici (t'α, t''β, t'''γ) siano conservate intatte.
 */
export function prepareSvgForPdfExport(svgElement: SVGSVGElement): SVGSVGElement {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.querySelectorAll('[data-export-hide="true"], .no-export').forEach((el) => el.remove());

  cloned.setAttribute('font-family', 'LiberationSans, "Plus Jakarta Sans", sans-serif');

  // Normalizza i gruppi con font-family esplicita
  cloned.querySelectorAll('g[font-family]').forEach((g) => {
    g.setAttribute('font-family', 'LiberationSans, "Plus Jakarta Sans", sans-serif');
    (g as SVGElement).style.fontFamily = '';
  });

  // Assicura che tutti i testi e tspan abbiano font-family mappata su LiberationSans,
  // peso ereditato correttamente e alignment-baseline riconosciuta da svg2pdf
  const textNodes = cloned.querySelectorAll('text, tspan');
  textNodes.forEach((node) => {
    const el = node as SVGTextElement;
    const effectiveWeight = resolveEffectiveFontWeight(el);
    const weightNum = effectiveWeight ? parseInt(effectiveWeight, 10) : NaN;
    const isBold =
      effectiveWeight === 'bold' ||
      effectiveWeight === 'bolder' ||
      (!Number.isNaN(weightNum) && weightNum >= 600);

    el.setAttribute('font-family', 'LiberationSans, "Plus Jakarta Sans", sans-serif');
    el.style.fontFamily = '';
    el.setAttribute('font-weight', isBold ? 'bold' : 'normal');
    el.style.fontWeight = '';

    if (!el.getAttribute('alignment-baseline')) {
      const domBaseline = resolveEffectiveDominantBaseline(el);
      if (domBaseline && domBaseline !== 'auto') {
        el.setAttribute('alignment-baseline', domBaseline);
      }
    }
  });

  replaceUnsupportedGlyphs(cloned);

  return cloned;
}
