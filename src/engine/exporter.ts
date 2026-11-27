import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import {
  OrthographicProjectionResult,
  ProjectionRenderSettings,
  SolidInstance,
  getSheetFormatSpec,
} from '../types/geometry';
import { planeUVToSheetXY } from './triedro';
import {
  computeSquadraturaSectionTrace,
  computeTrueSectionShape,
  computeTrueSectionTriedroBounds,
} from './sectionEngine';
import {
  collectAllPlaneObstacles,
  placeVertexLabelsForPlane,
} from './labelPlacement';
import { ensurePdfUnicodeFonts, prepareSvgForPdfExport } from './pdfFontLoader';
import {
  computeAxonometricPreviewData,
  renderAxonometricPreviewToCanvas,
} from './axonometricPreview';

declare module 'jspdf' {
  interface jsPDF {
    svg(element: Node, options?: Record<string, unknown>): Promise<unknown>;
  }
}

export interface SheetThemePalette {
  bg: string;
  paperBg: string;
  frameStroke: string;
  axisStroke: string;
  gridStroke: string;
  constructionStroke: string;
  visibleStroke: string;
  hiddenStroke: string;
  symmetryStroke: string;
  textPrimary: string;
  textSecondary: string;
  quadrantBadgeBg: string;
  useSolidColors: boolean;
  sectionStroke: string;
  sectionFill: string;
  hatchStroke: string;
}

export function getSheetPalette(
  style: ProjectionRenderSettings['visualStyle']
): SheetThemePalette {
  switch (style) {
    case 'technical_section':
      return {
        bg: '#F1F5F9',
        paperBg: '#FFFFFF',
        frameStroke: '#000000',
        axisStroke: '#000000',
        gridStroke: 'rgba(0, 0, 0, 0.15)',
        constructionStroke: 'rgba(2, 132, 199, 0.45)',
        visibleStroke: '#000000',
        hiddenStroke: '#000000',
        symmetryStroke: '#000000',
        textPrimary: '#000000',
        textSecondary: '#000000',
        quadrantBadgeBg: 'rgba(255, 255, 255, 0.95)',
        useSolidColors: false,
        sectionStroke: '#000000',
        sectionFill: 'rgba(0, 0, 0, 0.05)',
        hatchStroke: '#000000',
      };
    case 'face_colors':
      return {
        bg: '#F8FAFC',
        paperBg: '#FFFFFF',
        frameStroke: '#000000',
        axisStroke: '#000000',
        gridStroke: 'rgba(148, 163, 184, 0.22)',
        constructionStroke: 'rgba(2, 132, 199, 0.45)',
        visibleStroke: '#000000',
        hiddenStroke: '#000000',
        symmetryStroke: '#DC2626',
        textPrimary: '#000000',
        textSecondary: '#334155',
        quadrantBadgeBg: 'rgba(248, 250, 252, 0.92)',
        useSolidColors: false,
        sectionStroke: '#000000',
        sectionFill: 'rgba(244, 63, 94, 0.12)',
        hatchStroke: '#000000',
      };
    case 'standard':
    case 'didactic_color':
      return {
        bg: '#F1F5F9',
        paperBg: '#FFFFFF',
        frameStroke: '#1E293B',
        axisStroke: '#0F172A',
        gridStroke: 'rgba(148, 163, 184, 0.22)',
        constructionStroke: 'rgba(2, 132, 199, 0.45)',
        visibleStroke: '#0F172A',
        hiddenStroke: '#475569',
        symmetryStroke: '#DC2626',
        textPrimary: '#0F172A',
        textSecondary: '#475569',
        quadrantBadgeBg: 'rgba(248, 250, 252, 0.92)',
        useSolidColors: true,
        sectionStroke: '#BE123C',
        sectionFill: 'rgba(244, 63, 94, 0.12)',
        hatchStroke: '#BE123C',
      };
    case 'blueprint':
      return {
        bg: '#081C38',
        paperBg: '#0B2548',
        frameStroke: '#93C5FD',
        axisStroke: '#E0F2FE',
        gridStroke: 'rgba(147, 197, 253, 0.14)',
        constructionStroke: 'rgba(125, 211, 252, 0.52)',
        visibleStroke: '#FFFFFF',
        hiddenStroke: '#93C5FD',
        symmetryStroke: '#38BDF8',
        textPrimary: '#F8FAFC',
        textSecondary: '#93C5FD',
        quadrantBadgeBg: 'rgba(15, 23, 42, 0.75)',
        useSolidColors: false,
        sectionStroke: '#38BDF8',
        sectionFill: 'rgba(56, 189, 248, 0.15)',
        hatchStroke: '#7DD3FC',
      };
    case 'technical_bw':
    default:
      return {
        bg: '#F1F5F9',
        paperBg: '#FFFFFF',
        frameStroke: '#000000',
        axisStroke: '#000000',
        gridStroke: 'rgba(0, 0, 0, 0.15)',
        constructionStroke: 'rgba(0, 0, 0, 0.35)',
        visibleStroke: '#000000',
        hiddenStroke: '#000000',
        symmetryStroke: '#000000',
        textPrimary: '#000000',
        textSecondary: '#000000',
        quadrantBadgeBg: 'rgba(255, 255, 255, 0.95)',
        useSolidColors: false,
        sectionStroke: '#000000',
        sectionFill: 'rgba(0, 0, 0, 0.05)',
        hatchStroke: '#000000',
      };
  }
}

/**
 * Wraps text into lines honoring explicit newlines ('\n') and wrapping
 * words automatically when they exceed the available width.
 * Preserves compact width: never increases width for long text, breaks into lines.
 */
export function wrapTextToLines(
  text: string,
  maxWidthMm: number,
  fontSizeMm: number
): string[] {
  if (!text || text.trim() === '') return [''];

  let ctx: CanvasRenderingContext2D | null = null;
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      ctx = canvas.getContext('2d');
    } catch {
      // fallback
    }
  }

  const manualLines = text.split(/\r?\n/);
  const resultLines: string[] = [];

  const testFit = (str: string): boolean => {
    if (ctx) {
      try {
        ctx.font = `bold ${Math.round(fontSizeMm * 10)}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        const measuredMm = ctx.measureText(str).width / 10;
        if (measuredMm > 0) {
          return measuredMm <= maxWidthMm;
        }
      } catch {
        // fallback
      }
    }
    return str.length * (fontSizeMm * 0.55) <= maxWidthMm;
  };

  for (const rawLine of manualLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (resultLines.length > 0) resultLines.push('');
      continue;
    }

    if (testFit(trimmed)) {
      resultLines.push(trimmed);
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (testFit(candidate)) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          resultLines.push(currentLine);
          if (testFit(word)) {
            currentLine = word;
          } else {
            // Split exceptionally long single word across characters
            let subWord = '';
            for (const ch of word) {
              if (testFit(subWord + ch)) {
                subWord += ch;
              } else {
                if (subWord) resultLines.push(subWord);
                subWord = ch;
              }
            }
            currentLine = subWord;
          }
        } else {
          // currentLine is empty and word doesn't fit
          let subWord = '';
          for (const ch of word) {
            if (testFit(subWord + ch)) {
              subWord += ch;
            } else {
              if (subWord) resultLines.push(subWord);
              subWord = ch;
            }
          }
          currentLine = subWord;
        }
      }
    }
    if (currentLine) {
      resultLines.push(currentLine);
    }
  }

  return resultLines.length > 0 ? resultLines : [''];
}

export interface EssentialTitleBlockLayout {
  hasContent: boolean;
  width: number;
  height: number;
  padX: number;
  titleLines: { text: string; y: number; fontSize: number }[];
  authorLine: { text: string; y: number; fontSize: number } | null;
}

/**
 * Calcola l'impaginazione del cartiglio essenziale normato (max 1 cm di altezza):
 * - Gestisce l'a capo automatico del titolo e la conservazione integrale del testo.
 * - Adatta l'altezza al numero di righe fino a un massimo inderogabile di 10 mm (1 cm).
 * - Aderenza della cornice al testo senza aree vuote o etichette descrittive statiche.
 */
export function computeEssentialTitleBlockLayout(
  sheetTitle: string,
  studentName: string,
  maxFrameWidth: number
): EssentialTitleBlockLayout {
  const author = (studentName ?? '').trim();
  const rawTitle = (sheetTitle ?? '').trim();
  const hasAuthor = Boolean(author);
  const hasTitle = Boolean(rawTitle);

  if (!hasAuthor && !hasTitle) {
    return {
      hasContent: false,
      width: 0,
      height: 0,
      padX: 3.0,
      titleLines: [],
      authorLine: null,
    };
  }

  // Ampiezza orizzontale di riferimento per l'a capo automatico del titolo
  const targetLineWidthMm = Math.min(
    maxFrameWidth - 16,
    Math.max(65, Math.min(130, maxFrameWidth * 0.5))
  );
  const titleLinesRaw = hasTitle
    ? wrapTextToLines(rawTitle, targetLineWidthMm, 2.6).filter(
        (l) => l.trim().length > 0
      )
    : [];

  const padX = 3.0;
  let height = 0;
  const titleLines: { text: string; y: number; fontSize: number }[] = [];
  let authorLine: { text: string; y: number; fontSize: number } | null = null;
  const totalLinesCount = titleLinesRaw.length + (hasAuthor ? 1 : 0);

  if (totalLinesCount === 1) {
    // 1 sola riga (solo titolo o solo autore)
    height = 5.2;
    if (hasTitle) {
      titleLines.push({ text: titleLinesRaw[0], y: 3.6, fontSize: 2.8 });
    } else {
      authorLine = { text: author, y: 3.6, fontSize: 2.6 };
    }
  } else if (totalLinesCount === 2) {
    // 2 righe (1 titolo + 1 autore oppure 2 titolo)
    if (hasAuthor && titleLinesRaw.length === 1) {
      height = 8.6;
      titleLines.push({ text: titleLinesRaw[0], y: 3.6, fontSize: 2.8 });
      authorLine = { text: author, y: 7.2, fontSize: 2.2 };
    } else if (titleLinesRaw.length === 2 && !hasAuthor) {
      height = 7.8;
      titleLines.push({ text: titleLinesRaw[0], y: 3.2, fontSize: 2.6 });
      titleLines.push({ text: titleLinesRaw[1], y: 6.3, fontSize: 2.6 });
    } else {
      height = 8.6;
      if (titleLinesRaw.length > 0) {
        titleLines.push({ text: titleLinesRaw[0], y: 3.6, fontSize: 2.6 });
      }
      if (hasAuthor) {
        authorLine = { text: author, y: 7.2, fontSize: 2.2 };
      }
    }
  } else if (totalLinesCount === 3) {
    // 3 righe (2 titolo + 1 autore oppure 3 titolo) -> altezza esattamente 10.0 mm (1 cm)
    height = 10.0;
    if (hasAuthor && titleLinesRaw.length === 2) {
      titleLines.push({ text: titleLinesRaw[0], y: 2.8, fontSize: 2.3 });
      titleLines.push({ text: titleLinesRaw[1], y: 5.6, fontSize: 2.3 });
      authorLine = { text: author, y: 8.5, fontSize: 2.0 };
    } else if (!hasAuthor) {
      titleLines.push({ text: titleLinesRaw[0], y: 2.8, fontSize: 2.3 });
      titleLines.push({ text: titleLinesRaw[1], y: 5.6, fontSize: 2.3 });
      titleLines.push({ text: titleLinesRaw[2], y: 8.4, fontSize: 2.3 });
    } else {
      titleLines.push({ text: titleLinesRaw[0], y: 2.8, fontSize: 2.3 });
      titleLines.push({ text: titleLinesRaw[1], y: 5.6, fontSize: 2.3 });
      authorLine = { text: author, y: 8.5, fontSize: 2.0 };
    }
  } else {
    // 4 o più righe: il testo viene visualizzato integralmente adattando proporzionalmente
    // font size e interlinea per rispettare rigorosamente il limite massimo inderogabile di 1 cm (10.0 mm)
    height = 10.0;
    const fs = Math.max(1.5, Math.min(2.0, 7.8 / totalLinesCount));
    const step = (10.0 - 2.0 - fs) / (totalLinesCount - 1);
    let currentY = 1.6 + fs;

    for (let i = 0; i < titleLinesRaw.length; i++) {
      titleLines.push({
        text: titleLinesRaw[i],
        y: Math.round(currentY * 10) / 10,
        fontSize: fs,
      });
      currentY += step;
    }
    if (hasAuthor) {
      authorLine = {
        text: author,
        y: Math.round(currentY * 10) / 10,
        fontSize: Math.max(1.4, fs * 0.9),
      };
    }
  }

  let maxTextW = 0;
  for (const tl of titleLines) {
    maxTextW = Math.max(maxTextW, tl.text.length * tl.fontSize * 0.55);
  }
  if (authorLine) {
    maxTextW = Math.max(
      maxTextW,
      authorLine.text.length * authorLine.fontSize * 0.55
    );
  }

  const width = Math.min(
    maxFrameWidth,
    Math.max(30, maxTextW + padX * 2)
  );

  return {
    hasContent: true,
    width,
    height: Math.min(10.0, height),
    padX,
    titleLines,
    authorLine,
  };
}

export function renderProjectionToCanvas2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings,
  solids?: SolidInstance[]
): void {
  const palette = getSheetPalette(settings.visualStyle);
  const S = projection.triedroSize;

  ctx.fillStyle = palette.paperBg;
  ctx.fillRect(0, 0, width, height);

  const margin = Math.round(Math.min(width, height) * 0.035);
  const frameX = margin;
  const frameY = margin;
  const frameW = width - margin * 2;
  const frameH = height - margin * 2;

  // Limiti rigorosi della squadratura: nessun tracciato o linea di sezione interna
  // deve oltrepassare il bordo del foglio nelle esportazioni PNG e JPEG
  ctx.save();
  ctx.beginPath();
  ctx.rect(frameX, frameY, frameW, frameH);
  ctx.clip();

  const cScale = settings.cartiglioScale ?? 1.0;
  const titleBlockH = settings.showTitleBlock ? Math.round(height * 0.05 * cScale) : 0;
  const drawAreaH = frameH - titleBlockH;
  let centerX = frameX + frameW * 0.5;
  let centerY =
    settings.cartiglioPosition === 'top'
      ? frameY + titleBlockH + drawAreaH * 0.5
      : frameY + drawAreaH * 0.5;

  // Calcolo dell'ingombro reale della composizione per scala ottimizzata nell'esportazione PNG
  let maxExtent = S * 0.75;
  let leftExtent = S * 0.75;
  let rightExtent = S * 0.75;
  for (const poly of projection.polylines) {
    for (const pt of poly.points) {
      const s = planeUVToSheetXY(poly.plane, pt, S);
      maxExtent = Math.max(maxExtent, Math.abs(s.x), Math.abs(s.y));
      if (s.x < 0) leftExtent = Math.max(leftExtent, Math.abs(s.x));
      else rightExtent = Math.max(rightExtent, s.x);
    }
  }
  for (const corr of projection.correspondences) {
    maxExtent = Math.max(maxExtent, Math.abs(corr.po.y));
    rightExtent = Math.max(rightExtent, Math.abs(corr.po.y));
  }

  // Spostamento dinamico verso destra per la Vera Forma della Sezione anche nell'esportazione PNG
  if (settings.showTrueSectionShape && projection.sectionResult?.hasIntersection) {
    const tsBounds = computeTrueSectionTriedroBounds(projection, S);
    if (tsBounds) {
      leftExtent = Math.max(leftExtent, tsBounds.leftExtent);
      rightExtent = Math.max(rightExtent, tsBounds.rightExtent);
      maxExtent = Math.max(maxExtent, tsBounds.leftExtent, tsBounds.rightExtent, tsBounds.upExtent, tsBounds.downExtent);
    }
    const pad = 6;
    const effL = leftExtent + pad;
    const effR = rightExtent + pad;
    if (effL > effR) {
      const ratioL = effL / (effL + effR);
      const idealCenterX = frameX + ratioL * frameW;
      const minRightSpace = Math.max(38, (effR / (effL + effR)) * frameW);
      centerX = Math.min(frameX + frameW - minRightSpace, Math.max(frameX + frameW * 0.5, idealCenterX));
    }
  }

  const availLeft = Math.max(20, centerX - frameX);
  const availRight = Math.max(20, frameX + frameW - centerX);
  const baseScale = Math.min(frameW * 0.94, drawAreaH * 0.94) / (2 * S);
  const maxSafeScaleL = availLeft / (leftExtent + 6);
  const maxSafeScaleR = availRight / (rightExtent + 6);
  const maxSafeScaleY = (drawAreaH * 0.46) / Math.max(maxExtent + 10, S * 0.7);
  const maxSafeScale = Math.min(maxSafeScaleL, maxSafeScaleR, maxSafeScaleY);

  const dTransform = settings.drawingViewTransform;
  const dZoom = dTransform?.zoom ?? 1.0;
  const dPanX = dTransform?.panX ?? 0;
  const dPanY = dTransform?.panY ?? 0;

  const sheetSpec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
  const frameWidthMm = sheetSpec.widthMm - 2 * sheetSpec.marginMm;
  const pxPerMm = frameW / frameWidthMm;

  centerX += dPanX * pxPerMm;
  centerY += dPanY * pxPerMm;
  const scale = Math.min(maxSafeScale, baseScale * 1.22) * dZoom;

  const toPx = (sheetX: number, sheetY: number) => ({
    x: centerX + sheetX * scale,
    y: centerY - sheetY * scale,
  });

  if (settings.showGrid2D) {
    ctx.strokeStyle = palette.gridStroke;
    ctx.lineWidth = Math.max(1, scale * 0.15);
    ctx.setLineDash([]);
    const step = 20;
    for (let g = -S; g <= S; g += step) {
      if (g === 0) continue;
      const pTop = toPx(g, S);
      const pBot = toPx(g, -S);
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pBot.x, pBot.y);
      ctx.stroke();

      const pLeft = toPx(-S, g);
      const pRight = toPx(S, g);
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.stroke();
    }
  }

  if (settings.showGrid2D) {
    const topL = toPx(-S, S);
    const botR = toPx(S, -S);
    ctx.strokeStyle = palette.gridStroke;
    ctx.lineWidth = Math.max(1, scale * 0.25);
    ctx.strokeRect(topL.x, topL.y, botR.x - topL.x, botR.y - topL.y);
  }

  // Linea di Terra (L.T.) e Linee di Separazione tra i Piani
  const groundLineWidthPx = Math.max(1.5, scale * (settings.lineWeights?.groundLine ?? 0.5) * 1.1);
  const planeSepLineWidthPx = Math.max(1.5, scale * (settings.lineWeights?.planeSeparationLines ?? 0.5) * 1.1);

  ctx.strokeStyle = palette.axisStroke;
  ctx.setLineDash([]);

  // L.T. Orizzontale (estesa esattamente fino al bordo interno della squadratura del foglio)
  ctx.lineWidth = groundLineWidthPx;
  const ltY = centerY;
  ctx.beginPath();
  ctx.moveTo(frameX, ltY);
  ctx.lineTo(frameX + frameW, ltY);
  ctx.stroke();

  // Trattini estetici normati della Linea di Terra agli estremi
  const tickOffset = Math.max(1.5, scale * 1.2);
  const tickLen = Math.max(8, scale * 8);
  ctx.beginPath();
  ctx.moveTo(frameX, ltY + tickOffset);
  ctx.lineTo(frameX + tickLen, ltY + tickOffset);
  ctx.moveTo(frameX + frameW - tickLen, ltY + tickOffset);
  ctx.lineTo(frameX + frameW, ltY + tickOffset);
  ctx.stroke();

  // Asse Verticale (separazione tra i piani, esteso esattamente tra i limiti interni della squadratura)
  ctx.lineWidth = planeSepLineWidthPx;
  const vTopY = settings.cartiglioPosition === 'top' ? frameY + titleBlockH : frameY;
  const vBotY = settings.cartiglioPosition === 'bottom' ? frameY + frameH - titleBlockH : frameY + frameH;
  ctx.beginPath();
  ctx.moveTo(centerX, vTopY);
  ctx.lineTo(centerX, vBotY);
  ctx.stroke();

  const constructionLineWidthPx = Math.max(1.0, scale * (settings.lineWeights?.constructionLines ?? 0.25) * 1.0);

  const isLine45On = Boolean(settings.showLine45);
  const isCompassArcsOn = Boolean(settings.showCompassArcs) && !isLine45On;

  // D. Linee di Costruzione & Raggi Proiettanti
  if (settings.showConstructionLines) {
    ctx.strokeStyle = palette.constructionStroke;
    ctx.lineWidth = constructionLineWidthPx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    interface ExpPt {
      pvSheet: { x: number; y: number };
      poSheet: { x: number; y: number };
      plSheet: { x: number; y: number };
      aggetto: number;
      isApex: boolean;
    }

    const expPoints: ExpPt[] = [];
    for (const corr of projection.correspondences) {
      expPoints.push({
        pvSheet: planeUVToSheetXY('PV', corr.pv, S),
        poSheet: planeUVToSheetXY('PO', corr.po, S),
        plSheet: planeUVToSheetXY('PL', corr.pl, S),
        aggetto: corr.po.y,
        isApex: corr.isApex === true,
      });
    }

    // 1. Verticali PV - PO per colonna X esatta
    const expColGroups = new Map<string, ExpPt[]>();
    for (const ep of expPoints) {
      const cKey = ep.pvSheet.x.toFixed(1);
      if (!expColGroups.has(cKey)) expColGroups.set(cKey, []);
      expColGroups.get(cKey)!.push(ep);
    }

    expColGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      if (isApex) {
        ctx.setLineDash([scale * 4.5, scale * 1.2, scale * 0.8, scale * 1.2]);
      } else {
        ctx.setLineDash([]);
      }
      const topY = Math.max(...pts.map((p) => p.pvSheet.y)); // in Sheet coords, y maggiore = più in alto
      const botY = Math.min(...pts.map((p) => p.poSheet.y)); // in Sheet coords, y minore = più in basso
      const xVal = pts[0].pvSheet.x;
      const pTop = toPx(xVal, topY);
      const pBot = toPx(xVal, botY);
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pBot.x, pBot.y);
      ctx.stroke();
    });

    // 2. Orizzontali PV - PL per quota Z > 0.4
    const expRowGroups = new Map<string, ExpPt[]>();
    for (const ep of expPoints) {
      if (ep.pvSheet.y > 0.4) {
        const rKey = ep.pvSheet.y.toFixed(1);
        if (!expRowGroups.has(rKey)) expRowGroups.set(rKey, []);
        expRowGroups.get(rKey)!.push(ep);
      }
    }

    expRowGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      if (isApex) {
        ctx.setLineDash([scale * 4.5, scale * 1.2, scale * 0.8, scale * 1.2]);
      } else {
        ctx.setLineDash([]);
      }
      const minX = Math.min(...pts.map((p) => p.pvSheet.x));
      const maxX = Math.max(...pts.map((p) => p.plSheet.x));
      const yVal = pts[0].pvSheet.y;
      const pLeft = toPx(minX, yVal);
      const pRight = toPx(maxX, yVal);
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.stroke();
    });

    // 3. Ribaltamento PO -> 4° quadrante -> PL
    const expDepthGroups = new Map<string, ExpPt[]>();
    for (const ep of expPoints) {
      if (ep.aggetto > 0.4) {
        const dKey = ep.aggetto.toFixed(1);
        if (!expDepthGroups.has(dKey)) expDepthGroups.set(dKey, []);
        expDepthGroups.get(dKey)!.push(ep);
      }
    }

    expDepthGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      if (isApex) {
        ctx.setLineDash([scale * 4.5, scale * 1.2, scale * 0.8, scale * 1.2]);
      } else {
        ctx.setLineDash([]);
      }
      const agg = pts[0].aggetto;
      const minPoX = Math.min(...pts.map((p) => p.poSheet.x));
      const maxPlY = Math.max(...pts.map((p) => p.plSheet.y)); // quota più alta in PL

      // Da PO all'asse verticale (0, -agg)
      const pPoStart = toPx(minPoX, -agg);
      const pAxisY = toPx(0, -agg);
      ctx.beginPath();
      ctx.moveTo(pPoStart.x, pPoStart.y);
      ctx.lineTo(pAxisY.x, pAxisY.y);
      ctx.stroke();

      // Curva o spezzata nel 4° quadrante fino alla Linea di Terra (agg, 0)
      const pAxisX = toPx(agg, 0);
      if (isCompassArcsOn) {
        const originPx = toPx(0, 0);
        const radiusPx = agg * scale;
        ctx.beginPath();
        ctx.arc(originPx.x, originPx.y, radiusPx, 0, Math.PI / 2, false);
        ctx.stroke();
      }
      if (isLine45On) {
        // Retta a 45° diretta senza cambi di direzione tra la retta di separazione verticale e la Linea di Terra
        ctx.beginPath();
        ctx.moveTo(pAxisY.x, pAxisY.y);
        ctx.lineTo(pAxisX.x, pAxisX.y);
        ctx.stroke();
      }

      // Verticale di richiamo verso PL fino all'esatta quota del vertice
      if (maxPlY > 0.4) {
        const pPlTarget = toPx(agg, maxPlY);
        ctx.beginPath();
        ctx.moveTo(pAxisX.x, pAxisX.y);
        ctx.lineTo(pPlTarget.x, pPlTarget.y);
        ctx.stroke();
      }
    });

    ctx.setLineDash([]);
  }

  // Didactic Face Colors filling
  if (
    (settings.visualStyle === 'face_colors' || settings.faceColorsMode) &&
    projection.projectedFaces &&
    projection.projectedFaces.length > 0
  ) {
    ctx.save();
    for (const face of projection.projectedFaces) {
      if (face.points.length < 3) continue;
      ctx.beginPath();
      for (let i = 0; i < face.points.length; i++) {
        const sPt = planeUVToSheetXY(face.plane, face.points[i], S);
        const px = toPx(sPt.x, sPt.y);
        if (i === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      }
      ctx.closePath();
      ctx.fillStyle = face.faceColor;
      ctx.globalAlpha = 0.75;
      ctx.fill();
    }
    ctx.restore();
  }

  if (settings.showSymmetryAxes) {
    ctx.strokeStyle = palette.symmetryStroke;
    ctx.lineWidth = Math.max(1.2, scale * 0.26);
    ctx.setLineDash([scale * 5, scale * 1.6, scale * 0.8, scale * 1.6]);

    for (const poly of projection.polylines) {
      if (poly.visibility !== 'axis' || poly.points.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < poly.points.length; i++) {
        const sPt = planeUVToSheetXY(poly.plane, poly.points[i], S);
        const px = toPx(sPt.x, sPt.y);
        if (i === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  if (settings.showHiddenLines) {
    ctx.lineWidth = Math.max(1.2, scale * (settings.lineWeights?.hiddenLines ?? 0.35) * 1.1);
    ctx.setLineDash([scale * 2.8, scale * 1.8]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const isFaceColors =
      settings.visualStyle === 'face_colors' || settings.faceColorsMode;

    for (const poly of projection.polylines) {
      if (poly.visibility !== 'hidden' || poly.points.length < 2) continue;
      if (poly.isSectionCut && settings.showSectionContours === false) continue;
      if (poly.isSectionedPortion && (!settings.showSectionedPart || !settings.showHiddenLines)) continue;
      ctx.strokeStyle = poly.isSectionedPortion
        ? (settings.visualStyle === 'blueprint' ? '#60A5FA' : '#94A3B8')
        : isFaceColors
        ? '#000000'
        : palette.useSolidColors
        ? poly.solidColor
        : palette.hiddenStroke;
      ctx.beginPath();
      for (let i = 0; i < poly.points.length; i++) {
        const sPt = planeUVToSheetXY(poly.plane, poly.points[i], S);
        const px = toPx(sPt.x, sPt.y);
        if (i === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  const isFaceColors =
    settings.visualStyle === 'face_colors' || settings.faceColorsMode;
  ctx.lineWidth = Math.max(2.0, scale * (settings.lineWeights?.contourLines ?? 0.6) * 1.2);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const poly of projection.polylines) {
    if (poly.visibility !== 'visible' || poly.points.length < 2) continue;
    if (poly.isSectionCut && settings.showSectionContours === false) continue;
    if (poly.isSectionedPortion && !settings.showSectionedPart) continue;

    const strokeW = poly.isSectionedPortion
      ? (settings.lineWeights?.constructionLines ?? 0.25)
      : (settings.lineWeights?.contourLines ?? 0.6);
    ctx.lineWidth = Math.max(1.0, scale * strokeW * 1.2);

    ctx.strokeStyle = poly.isSectionedPortion
      ? palette.constructionStroke
      : isFaceColors
      ? '#000000'
      : palette.useSolidColors
      ? poly.solidColor
      : palette.visibleStroke;
    ctx.beginPath();
    for (let i = 0; i < poly.points.length; i++) {
      const sPt = planeUVToSheetXY(poly.plane, poly.points[i], S);
      const px = toPx(sPt.x, sPt.y);
      if (i === 0) ctx.moveTo(px.x, px.y);
      else ctx.lineTo(px.x, px.y);
    }
    ctx.stroke();
  }

  // Superfici di Sezione e Tratteggio Tecnico
  if (projection.sectionResult?.hasIntersection && settings.showSectionContours !== false) {
    ctx.save();
    const secLineWidth = Math.max(1.8, scale * (settings.lineWeights?.sectionLine ?? 0.75) * 1.2);
    const hatchLineWidth = Math.max(1.0, scale * (settings.hatchLineWidth ?? 0.25) * 1.0);

    for (const planeId of ['PO', 'PV', 'PL'] as const) {
      for (const sec of projection.sectionResult.sections) {
        const rawPts =
          planeId === 'PO'
            ? sec.projectedPO
            : planeId === 'PV'
            ? sec.projectedPV
            : sec.projectedPL;
        if (rawPts.length < 3) continue;

        ctx.beginPath();
        for (let i = 0; i < rawPts.length; i++) {
          const sPt = planeUVToSheetXY(planeId, rawPts[i], S);
          const px = toPx(sPt.x, sPt.y);
          if (i === 0) ctx.moveTo(px.x, px.y);
          else ctx.lineTo(px.x, px.y);
        }
        ctx.closePath();
        if (settings.visualStyle !== 'face_colors' && !settings.faceColorsMode) {
          ctx.fillStyle = palette.sectionFill;
          ctx.fill();
        }
        ctx.strokeStyle = palette.sectionStroke;
        ctx.lineWidth = secLineWidth;
        ctx.setLineDash([]); // Linea di sezione continua!
        ctx.lineJoin = 'round';
        ctx.stroke();

        const hatchSegs =
          planeId === 'PO'
            ? sec.projectedHatchPO
            : planeId === 'PV'
            ? sec.projectedHatchPV
            : sec.projectedHatchPL;
        ctx.strokeStyle = palette.hatchStroke;
        ctx.lineWidth = hatchLineWidth;
        for (const seg of hatchSegs) {
          const s0 = planeUVToSheetXY(planeId, seg.p0, S);
          const s1 = planeUVToSheetXY(planeId, seg.p1, S);
          const p0 = toPx(s0.x, s0.y);
          const p1 = toPx(s1.x, s1.y);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Traccia del piano di sezione estesa alla squadratura interna (senza frecce, con etichette)
  if (settings.showSectionTraces !== false && projection.sectionResult) {
    const cfg = projection.sectionResult.config || {
      enabled: true,
      origin: projection.sectionResult.planeOrigin,
      normal: projection.sectionResult.planeNormal,
      label: projection.sectionResult.continuousTrace?.label || 'α',
      rotation: { x: 0, y: 0, z: 0 },
      flipCutSide: false,
      showPlaneHelper: true,
      showHatch: true,
    };
    const spec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
    const fX = spec.marginMm;
    const fY = spec.marginMm;
    const fW = spec.widthMm - 2 * spec.marginMm;
    const fH = spec.heightMm - 2 * spec.marginMm;
    const sqTrace = computeSquadraturaSectionTrace(cfg, {
      frameX: fX,
      frameY: fY,
      frameWidth: fW,
      frameHeight: fH,
      originX: spec.originX,
      originY: spec.originY,
      quadrantSpanMm: spec.quadrantSpanMm,
      triedroSize: S,
    });

    if (sqTrace && sqTrace.pointsMm.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = Math.max(1.8, scale * (settings.lineWeights?.sectionTraceLine ?? 0.65) * 1.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < sqTrace.pointsMm.length; i++) {
        const sx = ((sqTrace.pointsMm[i].x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy = ((spec.originY - sqTrace.pointsMm[i].y) / spec.quadrantSpanMm) * S;
        const px = toPx(sx, sy);
        if (i === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      }
      ctx.stroke();

      // Etichette identificative formali alle estremità (supporto Unicode lettere greche e apici)
      ctx.font = `700 ${Math.round(scale * 3.2)}px "LiberationSans", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const lbl of sqTrace.labels) {
        const sx = ((lbl.pt.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy = ((spec.originY - lbl.pt.y) / spec.quadrantSpanMm) * S;
        const px = toPx(sx, sy);
        const boxHalfW = scale * 4.2;
        const boxHalfH = scale * 3.0;
        // Rientro sicuro affinché il cartellino dell'etichetta non varchi la squadratura
        const clampedX = Math.max(frameX + boxHalfW + 1, Math.min(frameX + frameW - boxHalfW - 1, px.x));
        const clampedY = Math.max(frameY + boxHalfH + 1, Math.min(frameY + frameH - boxHalfH - 1, px.y));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.fillRect(clampedX - boxHalfW, clampedY - boxHalfH, boxHalfW * 2, boxHalfH * 2);
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = Math.max(0.8, scale * 0.25);
        ctx.strokeRect(clampedX - boxHalfW, clampedY - boxHalfH, boxHalfW * 2, boxHalfH * 2);
        ctx.fillStyle = '#DC2626';
        ctx.fillText(lbl.text, clampedX, clampedY);
      }
    }
  }

  // Rendering Vera Forma della Sezione (Ribaltamento del piano secante) su Canvas per PNG, JPEG e Fallback PDF
  if (settings.showTrueSectionShape && projection.sectionResult?.hasIntersection) {
    const spec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
    const trueSection = computeTrueSectionShape(
      projection,
      {
        frameX: spec.marginMm,
        frameY: spec.marginMm,
        frameWidth: spec.widthMm - 2 * spec.marginMm,
        frameHeight: spec.heightMm - 2 * spec.marginMm,
        originX: spec.originX,
        originY: spec.originY,
        quadrantSpanMm: spec.quadrantSpanMm,
        triedroSize: S,
      },
      settings,
      solids || []
    );

    if (trueSection && trueSection.hasTrueShape) {
      ctx.save();

      // 1. Tracce grafiche t'α e (t'α)
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = Math.max(1.0, scale * 0.35);
      ctx.lineCap = 'round';

      if (trueSection.tracePOLineSheetMm) {
        const sx0 = ((trueSection.tracePOLineSheetMm.p0.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy0 = ((spec.originY - trueSection.tracePOLineSheetMm.p0.y) / spec.quadrantSpanMm) * S;
        const p0 = toPx(sx0, sy0);
        const sx1 = ((trueSection.tracePOLineSheetMm.p1.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy1 = ((spec.originY - trueSection.tracePOLineSheetMm.p1.y) / spec.quadrantSpanMm) * S;
        const p1 = toPx(sx1, sy1);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        ctx.font = `700 ${Math.round(scale * 2.6)}px "LiberationSans", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#8B5CF6';
        ctx.fillText(trueSection.tracePOLineSheetMm.label, p1.x + scale * 2.5, p1.y);
      }

      if (trueSection.rebatedTraceLineSheetMm) {
        const sx0 = ((trueSection.rebatedTraceLineSheetMm.p0.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy0 = ((spec.originY - trueSection.rebatedTraceLineSheetMm.p0.y) / spec.quadrantSpanMm) * S;
        const p0 = toPx(sx0, sy0);
        const sx1 = ((trueSection.rebatedTraceLineSheetMm.p1.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy1 = ((spec.originY - trueSection.rebatedTraceLineSheetMm.p1.y) / spec.quadrantSpanMm) * S;
        const p1 = toPx(sx1, sy1);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        ctx.font = `700 ${Math.round(scale * 2.6)}px "LiberationSans", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#8B5CF6';
        ctx.fillText(trueSection.rebatedTraceLineSheetMm.label, p1.x - scale * 3.5, p1.y - scale * 2.0);
      }

      if (trueSection.centerVAlphaSheetMm) {
        const sx = ((trueSection.centerVAlphaSheetMm.x - spec.originX) / spec.quadrantSpanMm) * S;
        const sy = ((spec.originY - trueSection.centerVAlphaSheetMm.y) / spec.quadrantSpanMm) * S;
        const pV = toPx(sx, sy);
        ctx.beginPath();
        ctx.arc(pV.x, pV.y, Math.max(2, scale * 0.9), 0, Math.PI * 2);
        ctx.fillStyle = '#8B5CF6';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(0.6, scale * 0.3);
        ctx.stroke();
      }

      // 2. Linee rettilinee da PO a t'α
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = Math.max(0.8, scale * (settings.lineWeights?.constructionLines ?? 0.25));
      if (trueSection.poToTraceLinesSheetMm) {
        for (const line of trueSection.poToTraceLinesSheetMm) {
          const sxFrom = ((line.from.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syFrom = ((spec.originY - line.from.y) / spec.quadrantSpanMm) * S;
          const pFrom = toPx(sxFrom, syFrom);
          const sxTo = ((line.to.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syTo = ((spec.originY - line.to.y) / spec.quadrantSpanMm) * S;
          const pTo = toPx(sxTo, syTo);
          ctx.beginPath();
          ctx.moveTo(pFrom.x, pFrom.y);
          ctx.lineTo(pTo.x, pTo.y);
          ctx.stroke();
        }
      }

      // 3. Archi di rotazione del ribaltamento (compass arcs)
      if (settings.showCompassArcs !== false && trueSection.rotationArcsSheetMm) {
        for (const arc of trueSection.rotationArcsSheetMm) {
          const rPx = arc.radius * scale;
          if (rPx < 1) continue;
          const sx = ((arc.center.x - spec.originX) / spec.quadrantSpanMm) * S;
          const sy = ((spec.originY - arc.center.y) / spec.quadrantSpanMm) * S;
          const cPx = toPx(sx, sy);
          ctx.beginPath();
          ctx.arc(cPx.x, cPx.y, rPx, arc.startAngleRad, arc.endAngleRad, arc.counterClockwise);
          ctx.stroke();
        }
      }

      // 4. Prosecuzione delle linee sul PV
      if (trueSection.rebatedExtensionLinesSheetMm) {
        for (const line of trueSection.rebatedExtensionLinesSheetMm) {
          const sxFrom = ((line.from.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syFrom = ((spec.originY - line.from.y) / spec.quadrantSpanMm) * S;
          const pFrom = toPx(sxFrom, syFrom);
          const sxTo = ((line.to.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syTo = ((spec.originY - line.to.y) / spec.quadrantSpanMm) * S;
          const pTo = toPx(sxTo, syTo);
          ctx.beginPath();
          ctx.moveTo(pFrom.x, pFrom.y);
          ctx.lineTo(pTo.x, pTo.y);
          ctx.stroke();
        }
      }

      if (trueSection.pvExtensionLinesSheetMm) {
        for (const line of trueSection.pvExtensionLinesSheetMm) {
          const sxFrom = ((line.from.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syFrom = ((spec.originY - line.from.y) / spec.quadrantSpanMm) * S;
          const pFrom = toPx(sxFrom, syFrom);
          const sxTo = ((line.to.x - spec.originX) / spec.quadrantSpanMm) * S;
          const syTo = ((spec.originY - line.to.y) / spec.quadrantSpanMm) * S;
          const pTo = toPx(sxTo, syTo);
          ctx.beginPath();
          ctx.moveTo(pFrom.x, pFrom.y);
          ctx.lineTo(pTo.x, pTo.y);
          ctx.stroke();
        }
      }

      // 5. Poligoni in vera grandezza (contorno e tratteggio identici alle altre sezioni)
      for (const poly of trueSection.polygons) {
        if (poly.vertices.length < 3) continue;

        // Contorno
        ctx.beginPath();
        for (let i = 0; i < poly.vertices.length; i++) {
          const v = poly.vertices[i];
          const sx = ((v.sheetMm.x - spec.originX) / spec.quadrantSpanMm) * S;
          const sy = ((spec.originY - v.sheetMm.y) / spec.quadrantSpanMm) * S;
          const p = toPx(sx, sy);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        ctx.fillStyle =
          settings.visualStyle === 'face_colors' || settings.faceColorsMode
            ? 'transparent'
            : palette.sectionFill;
        ctx.fill();
        ctx.strokeStyle = palette.sectionStroke;
        ctx.lineWidth = Math.max(1.8, scale * (settings.lineWeights?.sectionLine ?? 0.75) * 1.1);
        ctx.stroke();

        // Tratteggio tecnico identico alle altre sezioni
        ctx.strokeStyle = palette.hatchStroke;
        ctx.lineWidth = Math.max(0.8, scale * (settings.hatchLineWidth ?? 0.25) * 1.0);
        for (const seg of poly.hatchSegmentsSheetMm) {
          const sx0 = ((seg.p0.x - spec.originX) / spec.quadrantSpanMm) * S;
          const sy0 = ((spec.originY - seg.p0.y) / spec.quadrantSpanMm) * S;
          const p0 = toPx(sx0, sy0);

          const sx1 = ((seg.p1.x - spec.originX) / spec.quadrantSpanMm) * S;
          const sy1 = ((spec.originY - seg.p1.y) / spec.quadrantSpanMm) * S;
          const p1 = toPx(sx1, sy1);

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        // Nodi vertici ed etichette (1), (2)...
        for (const v of poly.vertices) {
          const sx = ((v.sheetMm.x - spec.originX) / spec.quadrantSpanMm) * S;
          const sy = ((spec.originY - v.sheetMm.y) / spec.quadrantSpanMm) * S;
          const p = toPx(sx, sy);

          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, scale * 0.8), 0, Math.PI * 2);
          ctx.fillStyle = palette.sectionStroke;
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(0.6, scale * 0.3);
          ctx.stroke();

          if (settings.showVertexLabels) {
            const dx = v.sheetMm.x - v.axisProjectionSheetMm.x;
            const dy = v.sheetMm.y - v.axisProjectionSheetMm.y;
            const len = Math.hypot(dx, dy) || 1;
            const lblDist = 3.6;
            const lblSheetX = v.sheetMm.x + (dx / len) * lblDist;
            const lblSheetY = v.sheetMm.y + (dy / len) * lblDist;

            const lblSx = ((lblSheetX - spec.originX) / spec.quadrantSpanMm) * S;
            const lblSy = ((spec.originY - lblSheetY) / spec.quadrantSpanMm) * S;
            const lblPx = toPx(lblSx, lblSy);

            const letterSize = (settings.vertexTypography?.fontSizeMm ?? 2.5) * (settings.fontSizeScale ?? 1.0);
            const fontFam = settings.vertexTypography?.fontFamily || '"Inter", sans-serif';
            ctx.font = `600 ${Math.round(scale * letterSize)}px ${fontFam}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = palette.textPrimary;
            ctx.fillText(v.label, lblPx.x, lblPx.y);
          }
        }
      }

      ctx.restore();
    }
  }

  if (settings.showDimensions) {
    ctx.strokeStyle = palette.textSecondary;
    ctx.fillStyle = palette.textPrimary;
    ctx.lineWidth = Math.max(1.1, scale * 0.22);
    ctx.font = `500 ${Math.round(scale * 3.8)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const dim of projection.dimensions) {
      const s0 = planeUVToSheetXY(dim.plane, dim.p0, S);
      const s1 = planeUVToSheetXY(dim.plane, dim.p1, S);

      if (dim.orientation === 'horizontal') {
        const yOff = dim.plane === 'PO' ? s0.y - dim.offsetMm : s0.y + dim.offsetMm;
        const pA = toPx(s0.x, yOff);
        const pB = toPx(s1.x, yOff);
        const origA = toPx(s0.x, s0.y);
        const origB = toPx(s1.x, s1.y);

        ctx.beginPath();
        ctx.moveTo(origA.x, origA.y);
        ctx.lineTo(pA.x, pA.y);
        ctx.moveTo(origB.x, origB.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();

        ctx.fillText(`${dim.label} mm`, (pA.x + pB.x) / 2, pA.y - scale * 2.5);
      } else {
        const xOff = s0.x + dim.offsetMm;
        const pA = toPx(xOff, s0.y);
        const pB = toPx(xOff, s1.y);
        const origA = toPx(s0.x, s0.y);
        const origB = toPx(s1.x, s1.y);

        ctx.beginPath();
        ctx.moveTo(origA.x, origA.y);
        ctx.lineTo(pA.x, pA.y);
        ctx.moveTo(origB.x, origB.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();

        ctx.save();
        ctx.translate(pA.x - scale * 3, (pA.y + pB.y) / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(`${dim.label} mm`, 0, 0);
        ctx.restore();
      }
    }
  }

  if (settings.showVertexLabels && projection.vertexLabels) {
    const vFont = '"Inter", sans-serif';
    const vSizeMm = settings.vertexTypography?.fontSizeMm ?? 2.5;
    ctx.font = `600 ${Math.round(scale * vSizeMm * 1.4)}px ${vFont}`;
    ctx.fillStyle = palette.textPrimary;

    // Raggruppa i vertici coincidenti entro la soglia sul foglio
    interface ExportLabelGroup {
      plane: string;
      sPt: { x: number; y: number };
      items: { label: string; solidId: string; solidColor: string }[];
    }
    const groups: ExportLabelGroup[] = [];
    const thresholdMm = 0.35;

    for (const vl of projection.vertexLabels) {
      const sPt = planeUVToSheetXY(vl.plane, vl.point, S);
      let found = groups.find(
        (g) =>
          g.plane === vl.plane &&
          Math.hypot(g.sPt.x - sPt.x, g.sPt.y - sPt.y) <= thresholdMm
      );
      if (!found) {
        found = { plane: vl.plane, sPt, items: [] };
        groups.push(found);
      }
      if (!found.items.some((it) => it.label === vl.label)) {
        found.items.push({
          label: vl.label,
          solidId: vl.solidId,
          solidColor: vl.solidColor,
        });
      }
    }

    (['PO', 'PV', 'PL'] as const).forEach((planeId) => {
      const planeGroups = groups.filter((g) => g.plane === planeId);
      if (planeGroups.length === 0) return;

      const placementItems = planeGroups.map((grp, idx) => {
        const sorted = [...grp.items].sort((a, b) => {
          if (a.solidId !== b.solidId) {
            return a.solidId.localeCompare(b.solidId);
          }
          return a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' });
        });
        const compositeText = sorted.map((it) => it.label).join('≡');
        const stableKey = `${planeId}_grp_${sorted.map((it) => `${it.solidId}_${it.label}`).join('__')}`;
        return {
          key: stableKey,
          plane: planeId,
          anchorMm: { x: grp.sPt.x, y: -grp.sPt.y },
          compositeText,
          letterSizeMm: vSizeMm * 1.4,
          items: sorted,
        };
      });

      // Raccoglie gli spigoli del solido in questo piano
      const obstacles: { x1: number; y1: number; x2: number; y2: number }[] = [];
      for (const poly of projection.polylines) {
        if (poly.plane !== planeId || poly.points.length < 2) continue;
        if (poly.isSectionedPortion && !settings.showSectionedPart) continue;
        if (poly.visibility === 'hidden' && !settings.showHiddenLines) continue;
        for (let i = 0; i < poly.points.length - 1; i++) {
          const s0 = planeUVToSheetXY(poly.plane, poly.points[i], S);
          const s1 = planeUVToSheetXY(poly.plane, poly.points[i + 1], S);
          obstacles.push({ x1: s0.x, y1: -s0.y, x2: s1.x, y2: -s1.y });
        }
      }

      const placedInPlane = placeVertexLabelsForPlane(placementItems, obstacles, {
        safetyMarginMm: 0.8,
        labelGapMm: 0.8,
        manualOffsets: settings.manualVertexLabelOffsets,
      });

      for (const pl of placedInPlane) {
        const sorted = pl.items;
        const compositeLabel = pl.compositeText;
        const px = toPx(pl.anchorMm.x, -pl.anchorMm.y);

        if (
          (settings.visualStyle === 'face_colors' || settings.visualStyle === 'didactic_color') &&
          sorted[0]?.solidColor
        ) {
          ctx.fillStyle = sorted[0].solidColor;
        } else {
          ctx.fillStyle = palette.textPrimary;
        }

        ctx.fillText(compositeLabel, px.x + pl.offset.dx * scale, px.y + pl.offset.dy * scale);
      }
    });
  }

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 ${Math.round(scale * 4.6)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const pvCorner = toPx(-S + 6, S - 6);
  ctx.fillText('P.V.', pvCorner.x, pvCorner.y);

  const poCorner = toPx(-S + 6, -S + 14);
  ctx.fillText('P.O.', poCorner.x, poCorner.y);

  const plCorner = toPx(6, S - 6);
  ctx.fillText('P.L.', plCorner.x, plCorner.y);

  ctx.font = `600 ${Math.round(scale * 4.2)}px "IBM Plex Mono", monospace`;
  const ltLabelPos = toPx(-S + 4, 5);
  ctx.fillText('L.T.', ltLabelPos.x, ltLabelPos.y);
  const oLabelPos = toPx(3, -3);
  ctx.fillText('O', oLabelPos.x, oLabelPos.y);

  // Termina il clipping della squadratura
  ctx.restore();

  ctx.strokeStyle = palette.frameStroke;
  ctx.lineWidth = Math.max(2.5, scale * 0.5);
  ctx.strokeRect(frameX, frameY, frameW, frameH);

  let tbBottomRightH = 0;
  if (settings.showTitleBlock) {
    const sheetSpec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
    const frameWidthMm = sheetSpec.widthMm - 2 * sheetSpec.marginMm;
    const tbLayout = computeEssentialTitleBlockLayout(
      settings.sheetTitle,
      settings.studentName,
      frameWidthMm
    );

    if (tbLayout.hasContent) {
      const pos = settings.cartiglioPosition ?? 'bottom_right';
      const tbW = Math.round(tbLayout.width * scale);
      const tbH = Math.round(tbLayout.height * scale);
      let tbX = frameX + frameW - tbW;
      let tbY = frameY + frameH - tbH;

      if (pos === 'top') {
        tbY = frameY;
      } else {
        tbBottomRightH = tbLayout.height;
      }

      ctx.fillStyle = palette.paperBg;
      ctx.fillRect(tbX, tbY, tbW, tbH);
      ctx.strokeStyle = palette.frameStroke;
      ctx.lineWidth = Math.max(1.5, scale * 0.4);
      ctx.strokeRect(tbX, tbY, tbW, tbH);

      ctx.fillStyle = palette.textPrimary;
      for (const tl of tbLayout.titleLines) {
        ctx.font = `600 ${Math.round(tl.fontSize * scale)}px "Inter", sans-serif`;
        ctx.fillText(
          tl.text,
          tbX + Math.round(tbLayout.padX * scale),
          tbY + Math.round(tl.y * scale)
        );
      }
      if (tbLayout.authorLine) {
        ctx.font = `500 ${Math.round(tbLayout.authorLine.fontSize * scale)}px "Inter", sans-serif`;
        ctx.fillText(
          tbLayout.authorLine.text,
          tbX + Math.round(tbLayout.padX * scale),
          tbY + Math.round(tbLayout.authorLine.y * scale)
        );
      }
    }
  }

  // Anteprima proporzionata e integrata della composizione 3D sulla tavola
  if (settings.show3DCompositionPreview && solids && solids.length > 0) {
    const spec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
    const defaultWMm = 48;
    const defaultHMm = 38;
    const defaultMarginMm = 4;

    const defaultBoxX = spec.widthMm - spec.marginMm - defaultWMm - defaultMarginMm;
    const defaultBoxY = spec.heightMm - spec.marginMm - tbBottomRightH - defaultHMm - defaultMarginMm;

    const box = settings.preview3DBox ?? {
      x: defaultBoxX,
      y: defaultBoxY,
      width: defaultWMm,
      height: defaultHMm,
    };

    const previewData = computeAxonometricPreviewData(
      solids,
      box,
      projection.sectionResult?.config,
      { showHiddenLines: settings.showHiddenLines }
    );

    if (previewData) {
      const mmToCanvasPx = (mmX: number, mmY: number) => {
        const relX = (mmX - spec.marginMm) / (spec.widthMm - 2 * spec.marginMm);
        const relY = (mmY - spec.marginMm) / (spec.heightMm - 2 * spec.marginMm);
        return {
          x: frameX + relX * frameW,
          y: frameY + relY * frameH,
        };
      };

      renderAxonometricPreviewToCanvas(
        ctx,
        previewData,
        mmToCanvasPx,
        scale,
        palette.paperBg,
        palette.frameStroke
      );
    }
  }
}

export function exportOrthographicPNG(
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings,
  solids?: SolidInstance[]
): void {
  const canvas = document.createElement('canvas');
  const format = settings.sheetFormat ?? 'A4_landscape';
  if (format === 'A4_landscape') {
    canvas.width = 2970;
    canvas.height = 2100;
  } else if (format === 'A4_portrait') {
    canvas.width = 2100;
    canvas.height = 2970;
  } else if (format === 'A3_landscape') {
    canvas.width = 4200;
    canvas.height = 2970;
  } else {
    canvas.width = 2400;
    canvas.height = 2400;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  renderProjectionToCanvas2D(ctx, canvas.width, canvas.height, projection, settings, solids);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (settings.sheetTitle || 'proiezione-ortogonale')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `${safeName}-mongelab.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

export function exportOrthographicSVG(
  svgElement: SVGSVGElement | null,
  sheetTitle: string
): void {
  if (!svgElement) return;
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.querySelectorAll('[data-export-hide="true"], .no-export').forEach((el) => el.remove());
  const serializer = new XMLSerializer();
  let source = serializer.serializeToString(cloned);
  if (!source.match(/^<svg[^>]+xmlns="http\:\/\/www\.w3\.org\/2000\/svg"/)) {
    source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (sheetTitle || 'tavola_2d')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  link.href = url;
  link.download = `${safeName}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Esporta la tavola tecnica 2D in formato PDF vettoriale per la stampa
 * Rispetta le dimensioni fisiche del foglio (A4 / A3 in mm), la qualità delle linee
 * e incorpora i font TrueType Unicode per preservare lettere greche e apici (t'α, t''β, t'''γ).
 */
export async function exportOrthographicPDF(
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings,
  svgElement?: SVGSVGElement | null,
  solids?: SolidInstance[]
): Promise<void> {
  const sheetSpec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
  const { widthMm, heightMm } = sheetSpec;
  const isLandscape = widthMm >= heightMm;
  const orientation = isLandscape ? 'landscape' : 'portrait';

  // 1. Inizializzazione jsPDF con formato pagina esatto in millimetri
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  // Registra i font TrueType completi nel VFS per supporto Identity-H Unicode
  // (lettere greche α, β, γ, δ... e apici tecnici t'α, t''β, t'''γ, t′α, t″β, t‴γ)
  await ensurePdfUnicodeFonts(doc);

  const svg =
    svgElement ||
    (typeof document !== 'undefined'
      ? (document.getElementById(
          'monge-orthographic-sheet-svg'
        ) as SVGSVGElement | null)
      : null);

  let success = false;
  if (svg && typeof doc.svg === 'function') {
    try {
      const preparedSvg = prepareSvgForPdfExport(svg);
      preparedSvg.setAttribute('width', `${widthMm}mm`);
      preparedSvg.setAttribute('height', `${heightMm}mm`);
      await doc.svg(preparedSvg, {
        x: 0,
        y: 0,
        width: widthMm,
        height: heightMm,
      });
      success = true;
    } catch (err) {
      console.warn('Vector PDF via svg2pdf fallback to high-res canvas render:', err);
    }
  }

  // 2. Fallback ad altissima risoluzione (300 DPI per stampa tipografica)
  if (!success) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(widthMm * 11.811);
    canvas.height = Math.round(heightMm * 11.811);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      renderProjectionToCanvas2D(
        ctx,
        canvas.width,
        canvas.height,
        projection,
        settings,
        solids
      );
      const imgData = canvas.toDataURL('image/png', 1.0);
      doc.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
    }
  }

  const safeName = (settings.sheetTitle || 'tavola_2d')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  doc.save(`${safeName}.pdf`);
}

/**
 * Esporta la tavola tecnica 2D in formato JPEG ad alta risoluzione (300 DPI)
 * Garantisce sfondo solido e nitidezza senza includere menu o toolbar
 */
export function exportOrthographicJPEG(
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings,
  solids?: SolidInstance[]
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      const sheetSpec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
      const { widthMm, heightMm } = sheetSpec;

      // Stampa ad alta definizione a 300 DPI (circa 11.811 pixel al millimetro)
      const dpiScale = 11.811;
      canvas.width = Math.round(widthMm * dpiScale);
      canvas.height = Math.round(heightMm * dpiScale);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Impossibile inizializzare il contesto Canvas 2D per il file JPEG');
      }

      // Sfondo solido opaco (il formato JPEG non ammette trasparenze)
      const palette = getSheetPalette(settings.visualStyle);
      ctx.fillStyle = palette.paperBg || '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Renderizza esclusivamente la tavola tecnica 2D
      renderProjectionToCanvas2D(
        ctx,
        canvas.width,
        canvas.height,
        projection,
        settings,
        solids
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Generazione del blob JPEG non riuscita'));
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          const safeName = (settings.sheetTitle || 'tavola_2d')
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '_');
          link.href = url;
          link.download = `${safeName}.jpg`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          resolve();
        },
        'image/jpeg',
        0.95
      );
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Genera il file CAD DXF ASCII (AutoCAD Release 12 / AC1009)
 * Contiene entità geometriche vettoriali (LINE, ARC, TEXT) organizzate per layer tecnici
 */
export function generateOrthographicDXFString(
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings
): string {
  const sheetSpec = getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
  const { widthMm, heightMm, marginMm, originX, originY } = sheetSpec;
  const S = projection.triedroSize;

  let ox = originX;
  let oy = originY;
  const safetyPadX = 8;
  const safetyPadY = 8;
  const cartiglioPos = settings.cartiglioPosition ?? 'bottom';
  const cartiglioHeight =
    sheetSpec.cartiglioHeightMm * (settings.cartiglioScale ?? 1.0);

  let topLimit = marginMm + safetyPadY;
  let bottomLimit = heightMm - marginMm - safetyPadY;
  if (settings.showTitleBlock) {
    if (cartiglioPos === 'top') {
      topLimit = marginMm + cartiglioHeight + safetyPadY;
      oy = (topLimit + bottomLimit) / 2;
    } else if (cartiglioPos === 'bottom') {
      bottomLimit = heightMm - marginMm - cartiglioHeight - safetyPadY;
      oy = (topLimit + bottomLimit) / 2;
    }
  }

  const maxHalfHeight = Math.min(oy - topLimit, bottomLimit - oy);
  const baseSpan = Math.min(sheetSpec.quadrantSpanMm, maxHalfHeight * 0.96);

  let calculatedSpan = baseSpan;
  let maxExtent = S * 0.75;
  for (const poly of projection.polylines) {
    for (const pt of poly.points) {
      const s = planeUVToSheetXY(poly.plane, pt, S);
      maxExtent = Math.max(maxExtent, Math.abs(s.x), Math.abs(s.y));
    }
  }
  for (const corr of projection.correspondences) {
    maxExtent = Math.max(maxExtent, Math.abs(corr.po.y));
  }
  if (maxExtent > 0) {
    const maxSafeScale = (maxHalfHeight * 0.9) / (maxExtent + 8);
    const targetDynamicSpan = maxSafeScale * S;
    calculatedSpan = Math.max(
      baseSpan,
      Math.min(targetDynamicSpan, baseSpan * 1.3)
    );
  }

  const dTransform = settings.drawingViewTransform;
  if (dTransform) {
    ox += dTransform.panX;
    oy += dTransform.panY;
    calculatedSpan *= dTransform.zoom;
  }

  // Funzione di conversione coordinate: dal sistema foglio (Y verso il basso) a mm reali
  const toSheetMm = (triedroX: number, triedroY: number) => ({
    x: ox + (triedroX / S) * calculatedSpan,
    y: oy - (triedroY / S) * calculatedSpan,
  });

  // Dal foglio al sistema cartesiano standard CAD (origine in basso a sinistra, Y verso l'alto)
  const toCad = (ptSheetMm: { x: number; y: number }) => ({
    x: Number(ptSheetMm.x.toFixed(3)),
    y: Number((heightMm - ptSheetMm.y).toFixed(3)),
  });

  const lines: string[] = [];
  const add = (...args: (string | number)[]) => {
    for (const arg of args) {
      lines.push(String(arg));
    }
  };

  const addLine = (
    layer: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    ltype?: string
  ) => {
    add(0, 'LINE', 8, layer);
    if (ltype) add(6, ltype);
    add(10, x1.toFixed(3), 20, y1.toFixed(3), 30, '0.0');
    add(11, x2.toFixed(3), 21, y2.toFixed(3), 31, '0.0');
  };

  const addArc = (
    layer: string,
    cx: number,
    cy: number,
    r: number,
    startAngle: number,
    endAngle: number
  ) => {
    add(0, 'ARC', 8, layer);
    add(10, cx.toFixed(3), 20, cy.toFixed(3), 30, '0.0');
    add(40, r.toFixed(3));
    add(50, startAngle.toFixed(1));
    add(51, endAngle.toFixed(1));
  };

  const addText = (
    layer: string,
    x: number,
    y: number,
    height: number,
    text: string,
    rotation = 0
  ) => {
    const clean = text.replace(/[\r\n]+/g, ' ').trim();
    if (!clean) return;
    add(0, 'TEXT', 8, layer);
    add(10, x.toFixed(3), 20, y.toFixed(3), 30, '0.0');
    add(40, height.toFixed(2));
    add(1, clean);
    if (rotation !== 0) add(50, rotation.toFixed(1));
  };

  // 1. HEADER SECTION
  add(0, 'SECTION', 2, 'HEADER');
  add(9, '$ACADVER', 1, 'AC1009'); // AutoCAD R12 ASCII DXF per la massima compatibilità universale
  add(9, '$INSUNITS', 70, 4); // Millimetri
  add(9, '$MEASUREMENT', 70, 1); // Metrico
  add(9, '$EXTMIN', 10, '0.000', 20, '0.000', 30, '0.000');
  add(9, '$EXTMAX', 10, widthMm.toFixed(3), 20, heightMm.toFixed(3), 30, '0.000');
  add(0, 'ENDSEC');

  // 2. TABLES SECTION
  add(0, 'SECTION', 2, 'TABLES');

  // Tabella Tipi di Linea (Linetypes)
  add(0, 'TABLE', 2, 'LTYPE', 70, 3);
  add(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0');
  add(0, 'LTYPE', 2, 'DASHED', 70, 0, 3, '__ __ __ __', 72, 65, 73, 2, 40, '6.0', 49, '4.0', 49, '-2.0');
  add(0, 'LTYPE', 2, 'DASHDOT', 70, 0, 3, '____ . ____', 72, 65, 73, 4, 40, '10.0', 49, '6.0', 49, '-2.0', 49, '0.0', 49, '-2.0');
  add(0, 'ENDTAB');

  // Tabella Livelli CAD (Layers)
  const layers = [
    { name: '0', color: 7, ltype: 'CONTINUOUS' },
    { name: 'SQUADRATURA', color: 7, ltype: 'CONTINUOUS' },
    { name: 'LINEA_DI_TERRA', color: 7, ltype: 'CONTINUOUS' },
    { name: 'SOLIDI_VISIBILI', color: 5, ltype: 'CONTINUOUS' },
    { name: 'SOLIDI_NASCOSTI', color: 1, ltype: 'DASHED' },
    { name: 'ASSI_SIMMETRIA', color: 1, ltype: 'DASHDOT' },
    { name: 'LINEE_RICHIAMO', color: 8, ltype: 'CONTINUOUS' },
    { name: 'ARCHI_RIBALTAMENTO', color: 30, ltype: 'CONTINUOUS' },
    { name: 'LINEE_RICHIAMO_VERTICE', color: 4, ltype: 'DASHDOT' },
    { name: 'ARCHI_RIBALTAMENTO_VERTICE', color: 4, ltype: 'DASHDOT' },
    { name: 'QUOTE', color: 4, ltype: 'CONTINUOUS' },
    { name: 'TESTI_VERTICI', color: 2, ltype: 'CONTINUOUS' },
    { name: 'VERA_FORMA_SEZIONE', color: 4, ltype: 'CONTINUOUS' },
    { name: 'VERA_FORMA_TRATTEGGIO', color: 4, ltype: 'CONTINUOUS' },
    { name: 'VERA_FORMA_RICHIAMO', color: 8, ltype: 'DASHED' },
    { name: 'CARTIGLIO', color: 7, ltype: 'CONTINUOUS' },
  ];

  add(0, 'TABLE', 2, 'LAYER', 70, layers.length);
  for (const l of layers) {
    add(0, 'LAYER', 2, l.name, 70, 0, 62, l.color, 6, l.ltype);
  }
  add(0, 'ENDTAB');
  add(0, 'ENDSEC');

  // 3. BLOCKS SECTION
  add(0, 'SECTION', 2, 'BLOCKS', 0, 'ENDSEC');

  // 4. ENTITIES SECTION
  add(0, 'SECTION', 2, 'ENTITIES');

  // A. Squadratura del Foglio (ISO 5457)
  addLine('SQUADRATURA', 0, 0, widthMm, 0);
  addLine('SQUADRATURA', widthMm, 0, widthMm, heightMm);
  addLine('SQUADRATURA', widthMm, heightMm, 0, heightMm);
  addLine('SQUADRATURA', 0, heightMm, 0, 0);

  const innerX1 = marginMm;
  const innerY1 = marginMm;
  const innerX2 = widthMm - marginMm;
  const innerY2 = heightMm - marginMm;
  addLine('SQUADRATURA', innerX1, innerY1, innerX2, innerY1);
  addLine('SQUADRATURA', innerX2, innerY1, innerX2, innerY2);
  addLine('SQUADRATURA', innerX2, innerY2, innerX1, innerY2);
  addLine('SQUADRATURA', innerX1, innerY2, innerX1, innerY1);

  // B. Assi di Monge: Linea di Terra (L.T.) e Asse Verticale
  const cadOrigin = toCad({ x: ox, y: oy });
  const ltY = cadOrigin.y;
  const vertX = cadOrigin.x;

  addLine('LINEA_DI_TERRA', innerX1 + 2, ltY, innerX2 - 2, ltY);
  addLine('LINEA_DI_TERRA', vertX, innerY1 + 2, vertX, innerY2 - 2);

  addText('LINEA_DI_TERRA', innerX1 + 4, ltY + 1.5, 3.0, 'L.T.');
  addText('LINEA_DI_TERRA', innerX2 - 14, ltY + 1.5, 3.0, 'L.T.');
  addText('LINEA_DI_TERRA', vertX + 1.5, ltY + 1.5, 2.5, 'O');

  // Intestazioni didattiche dei quadranti
  addText(
    'LINEA_DI_TERRA',
    vertX - calculatedSpan * 0.75,
    ltY + calculatedSpan * 0.75,
    3.0,
    'PV'
  );
  addText(
    'LINEA_DI_TERRA',
    vertX - calculatedSpan * 0.75,
    ltY - calculatedSpan * 0.75,
    3.0,
    'PO'
  );
  addText(
    'LINEA_DI_TERRA',
    vertX + calculatedSpan * 0.45,
    ltY + calculatedSpan * 0.75,
    3.0,
    'PL'
  );

  // C. Polilinee e Spigoli dei Solidi
  for (const poly of projection.polylines) {
    const pts = poly.points;
    if (pts.length < 2) continue;

    if (poly.isSectionedPortion && !settings.showSectionedPart) continue;

    let targetLayer = 'SOLIDI_VISIBILI';
    let targetLtype: string | undefined = 'CONTINUOUS';

    if (poly.isSectionedPortion) {
      targetLayer = 'SOLIDI_SEZIONATI';
    } else if (poly.visibility === 'hidden') {
      targetLayer = 'SOLIDI_NASCOSTI';
      targetLtype = 'DASHED';
    } else if (poly.visibility === 'axis') {
      targetLayer = 'ASSI_SIMMETRIA';
      targetLtype = 'DASHDOT';
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const s0 = planeUVToSheetXY(poly.plane, pts[i], S);
      const s1 = planeUVToSheetXY(poly.plane, pts[i + 1], S);
      const c0 = toCad(toSheetMm(s0.x, s0.y));
      const c1 = toCad(toSheetMm(s1.x, s1.y));
      addLine(targetLayer, c0.x, c0.y, c1.x, c1.y, targetLtype);
    }
  }

  // D. Linee di Costruzione & Raggi Proiettanti
  if (settings.showConstructionLines) {
    interface DxfPt {
      pvCad: { x: number; y: number };
      poCad: { x: number; y: number };
      plCad: { x: number; y: number };
      aggettoMm: number;
      worldZ: number;
      isApex: boolean;
    }

    const dxfPoints: DxfPt[] = [];
    for (const corr of projection.correspondences) {
      const pvSheet = planeUVToSheetXY('PV', corr.pv, S);
      const poSheet = planeUVToSheetXY('PO', corr.po, S);
      const plSheet = planeUVToSheetXY('PL', corr.pl, S);

      const aggettoMm = (Math.abs(corr.po.y) / S) * calculatedSpan;

      dxfPoints.push({
        pvCad: toCad(toSheetMm(pvSheet.x, pvSheet.y)),
        poCad: toCad(toSheetMm(poSheet.x, poSheet.y)),
        plCad: toCad(toSheetMm(plSheet.x, plSheet.y)),
        aggettoMm,
        worldZ: corr.worldPoint.z,
        isApex: corr.isApex === true,
      });
    }

    // 1. Linee verticali tra PO e PV per colonna X
    const dxfColGroups = new Map<string, DxfPt[]>();
    for (const dp of dxfPoints) {
      const cKey = dp.pvCad.x.toFixed(1);
      if (!dxfColGroups.has(cKey)) dxfColGroups.set(cKey, []);
      dxfColGroups.get(cKey)!.push(dp);
    }

    dxfColGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      const layer = isApex ? 'LINEE_RICHIAMO_VERTICE' : 'LINEE_RICHIAMO';
      // In CAD: Y maggiore = quota più alta in PV, Y minore = aggetto più basso in PO
      const maxPvY = Math.max(...pts.map((p) => p.pvCad.y));
      const minPoY = Math.min(...pts.map((p) => p.poCad.y));
      const colX = pts[0].pvCad.x;
      if (maxPvY > minPoY + 0.5) {
        addLine(layer, colX, minPoY, colX, maxPvY);
      }
    });

    // 2. Linee orizzontali tra PV e PL per quota Z > 0.4
    const dxfRowGroups = new Map<string, DxfPt[]>();
    for (const dp of dxfPoints) {
      if (dp.worldZ > 0.4) {
        const rKey = dp.pvCad.y.toFixed(1);
        if (!dxfRowGroups.has(rKey)) dxfRowGroups.set(rKey, []);
        dxfRowGroups.get(rKey)!.push(dp);
      }
    }

    dxfRowGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      const layer = isApex ? 'LINEE_RICHIAMO_VERTICE' : 'LINEE_RICHIAMO';
      const minX = Math.min(...pts.map((p) => p.pvCad.x));
      const maxX = Math.max(...pts.map((p) => p.plCad.x));
      const rowY = pts[0].pvCad.y;
      if (maxX > minX + 0.5) {
        addLine(layer, minX, rowY, maxX, rowY);
      }
    });

    // 3. Linea di richiamo e arco di ribaltamento per l'aggetto
    const dxfDepthGroups = new Map<string, DxfPt[]>();
    for (const dp of dxfPoints) {
      if (dp.aggettoMm > 0.4) {
        const dKey = dp.aggettoMm.toFixed(1);
        if (!dxfDepthGroups.has(dKey)) dxfDepthGroups.set(dKey, []);
        dxfDepthGroups.get(dKey)!.push(dp);
      }
    }

    const isLine45On = Boolean(settings.showLine45);
    const isCompassArcsOn = Boolean(settings.showCompassArcs) && !isLine45On;

    dxfDepthGroups.forEach((pts) => {
      const isApex = pts.some((p) => p.isApex);
      const lineLayer = isApex ? 'LINEE_RICHIAMO_VERTICE' : 'LINEE_RICHIAMO';
      const arcLayer = isApex ? 'ARCHI_RIBALTAMENTO_VERTICE' : 'ARCHI_RIBALTAMENTO';

      const aggettoMm = pts[0].aggettoMm;
      const minPoX = Math.min(...pts.map((p) => p.poCad.x));
      const poY = pts[0].poCad.y;
      const maxPlY = Math.max(...pts.map((p) => p.plCad.y));

      // Linea orizzontale su PO fino all'asse verticale (vertX)
      addLine(lineLayer, minPoX, poY, vertX, poY);

      if (isCompassArcsOn) {
        // Arco dal semiasse negativo Y (270°) al semiasse positivo X (360°)
        addArc(arcLayer, vertX, ltY, aggettoMm, 270.0, 360.0);
      }
      if (isLine45On) {
        // Retta a 45° diretta senza cambi di direzione tra la retta di separazione verticale e la Linea di Terra
        addLine(arcLayer, vertX, poY, vertX + aggettoMm, ltY);
      }

      // Linea verticale di richiamo verso PL fino all'esatta quota del vertice
      if (maxPlY > ltY + 0.4) {
        addLine(
          lineLayer,
          vertX + aggettoMm,
          ltY,
          vertX + aggettoMm,
          maxPlY
        );
      }
    });
  }

  // E. Quote e Dimensioni
  if (settings.showDimensions && projection.dimensions) {
    for (const dim of projection.dimensions) {
      const s0 = planeUVToSheetXY(dim.plane, dim.p0, S);
      const s1 = planeUVToSheetXY(dim.plane, dim.p1, S);
      const c0 = toCad(toSheetMm(s0.x, s0.y));
      const c1 = toCad(toSheetMm(s1.x, s1.y));

      addLine('QUOTE', c0.x, c0.y, c1.x, c1.y);
      const midX = (c0.x + c1.x) / 2;
      const midY = (c0.y + c1.y) / 2 + 1.2;
      addText('QUOTE', midX, midY, 2.2, dim.label || `${dim.valueMm} mm`);
    }
  }

  // F. Testi dei Vertici (A', A'', A''') con unione dei coincidenti (A'≡B')
  if (settings.showVertexLabels && projection.vertexLabels) {
    interface DxfLabelGroup {
      plane: string;
      pointMm: { x: number; y: number };
      items: { label: string; solidId: string }[];
    }
    const dxfGroups: DxfLabelGroup[] = [];
    const thresholdMm = 0.35;

    for (const vl of projection.vertexLabels) {
      const s = planeUVToSheetXY(vl.plane, vl.point, S);
      const mm = toSheetMm(s.x, s.y);
      let found = dxfGroups.find(
        (g) =>
          g.plane === vl.plane &&
          Math.hypot(g.pointMm.x - mm.x, g.pointMm.y - mm.y) <= thresholdMm
      );
      if (!found) {
        found = { plane: vl.plane, pointMm: mm, items: [] };
        dxfGroups.push(found);
      }
      if (!found.items.some((it) => it.label === vl.label)) {
        found.items.push({ label: vl.label, solidId: vl.solidId });
      }
    }

    (['PO', 'PV', 'PL'] as const).forEach((planeId) => {
      const planeGroups = dxfGroups.filter((g) => g.plane === planeId);
      if (planeGroups.length === 0) return;

      const placementItems = planeGroups.map((grp, idx) => {
        const sorted = [...grp.items].sort((a, b) => {
          if (a.solidId !== b.solidId) {
            return a.solidId.localeCompare(b.solidId);
          }
          return a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' });
        });
        const compositeText = sorted.map((it) => it.label).join('≡');
        const stableKey = `${planeId}_grp_${sorted.map((it) => `${it.solidId}_${it.label}`).join('__')}`;
        return {
          key: stableKey,
          plane: planeId,
          anchorMm: grp.pointMm,
          compositeText,
          letterSizeMm: 2.2,
          items: sorted,
        };
      });

      const obstacles: { x1: number; y1: number; x2: number; y2: number }[] = [];
      for (const poly of projection.polylines) {
        if (poly.plane !== planeId || poly.points.length < 2) continue;
        if (poly.isSectionedPortion && !settings.showSectionedPart) continue;
        if (poly.visibility === 'hidden' && !settings.showHiddenLines) continue;
        for (let i = 0; i < poly.points.length - 1; i++) {
          const s0 = planeUVToSheetXY(poly.plane, poly.points[i], S);
          const s1 = planeUVToSheetXY(poly.plane, poly.points[i + 1], S);
          const m0 = toSheetMm(s0.x, s0.y);
          const m1 = toSheetMm(s1.x, s1.y);
          obstacles.push({ x1: m0.x, y1: m0.y, x2: m1.x, y2: m1.y });
        }
      }

      const placedInPlane = placeVertexLabelsForPlane(placementItems, obstacles, {
        safetyMarginMm: 0.8,
        labelGapMm: 0.8,
        manualOffsets: settings.manualVertexLabelOffsets,
      });

      for (const pl of placedInPlane) {
        const c = toCad(pl.anchorMm);
        addText('TESTI_VERTICI', c.x + pl.offset.dx, c.y - pl.offset.dy, 2.2, pl.compositeText);
      }
    });
  }

  // Vera Forma della Sezione in DXF
  if (settings.showTrueSectionShape && projection.sectionResult?.hasIntersection) {
    const trueSection = computeTrueSectionShape(
      projection,
      {
        frameX: marginMm,
        frameY: marginMm,
        frameWidth: widthMm - 2 * marginMm,
        frameHeight: heightMm - 2 * marginMm,
        originX: ox,
        originY: oy,
        quadrantSpanMm: calculatedSpan,
        triedroSize: S,
      },
      settings,
      []
    );

    if (trueSection && trueSection.hasTrueShape) {
      // Linee di richiamo da PO a t'α
      if (trueSection.poToTraceLinesSheetMm) {
        for (const line of trueSection.poToTraceLinesSheetMm) {
          const cFrom = toCad(line.from);
          const cTo = toCad(line.to);
          addLine('VERA_FORMA_RICHIAMO', cFrom.x, cFrom.y, cTo.x, cTo.y);
        }
      }

      // Prosecuzione delle linee sul PV
      if (trueSection.rebatedExtensionLinesSheetMm) {
        for (const line of trueSection.rebatedExtensionLinesSheetMm) {
          const cFrom = toCad(line.from);
          const cTo = toCad(line.to);
          addLine('VERA_FORMA_RICHIAMO', cFrom.x, cFrom.y, cTo.x, cTo.y);
        }
      }

      if (trueSection.pvExtensionLinesSheetMm) {
        for (const line of trueSection.pvExtensionLinesSheetMm) {
          const cFrom = toCad(line.from);
          const cTo = toCad(line.to);
          addLine('VERA_FORMA_RICHIAMO', cFrom.x, cFrom.y, cTo.x, cTo.y);
        }
      }

      // Tracce t'α e ribaltata (t'α)
      if (trueSection.tracePOLineSheetMm) {
        const c0 = toCad(trueSection.tracePOLineSheetMm.p0);
        const c1 = toCad(trueSection.tracePOLineSheetMm.p1);
        addLine('VERA_FORMA_TRACCE', c0.x, c0.y, c1.x, c1.y);
      }
      if (trueSection.rebatedTraceLineSheetMm) {
        const c0 = toCad(trueSection.rebatedTraceLineSheetMm.p0);
        const c1 = toCad(trueSection.rebatedTraceLineSheetMm.p1);
        addLine('VERA_FORMA_TRACCE', c0.x, c0.y, c1.x, c1.y);
      }

      // Poligoni
      for (const poly of trueSection.polygons) {
        const nV = poly.vertices.length;
        for (let i = 0; i < nV; i++) {
          const v0 = toCad(poly.vertices[i].sheetMm);
          const v1 = toCad(poly.vertices[(i + 1) % nV].sheetMm);
          addLine('VERA_FORMA_SEZIONE', v0.x, v0.y, v1.x, v1.y);

          // Etichetta vertice (1), (2)...
          if (settings.showVertexLabels) {
            addText('TESTI_VERTICI', v0.x + 1.2, v0.y + 1.2, 2.2, poly.vertices[i].label);
          }
        }

        // Tratteggio
        for (const seg of poly.hatchSegmentsSheetMm) {
          const p0 = toCad(seg.p0);
          const p1 = toCad(seg.p1);
          addLine('VERA_FORMA_TRATTEGGIO', p0.x, p0.y, p1.x, p1.y);
        }
      }
    }
  }

  // G. Cartiglio Essenziale (UNI EN ISO 7200 & 5457: max 1 cm / 10 mm, aderente al testo)
  const dxfTitle = (settings.sheetTitle ?? '').trim();
  const dxfAuthor = (settings.studentName ?? '').trim();
  if (settings.showTitleBlock) {
    const frameWidthMm = widthMm - 2 * marginMm;
    const tbLayout = computeEssentialTitleBlockLayout(
      settings.sheetTitle,
      settings.studentName,
      frameWidthMm
    );

    if (tbLayout.hasContent) {
      const cWidth = tbLayout.width;
      const cHeight = tbLayout.height;
      const cx1 = innerX2 - cWidth;
      const cx2 = innerX2;
      const cy1 = cartiglioPos === 'top' ? innerY2 - cHeight : innerY1;
      const cy2 = cartiglioPos === 'top' ? innerY2 : innerY1 + cHeight;

      addLine('CARTIGLIO', cx1, cy1, cx2, cy1);
      addLine('CARTIGLIO', cx2, cy1, cx2, cy2);
      addLine('CARTIGLIO', cx2, cy2, cx1, cy2);
      addLine('CARTIGLIO', cx1, cy2, cx1, cy1);

      for (const tl of tbLayout.titleLines) {
        addText(
          'CARTIGLIO',
          cx1 + tbLayout.padX,
          cy2 - tl.y,
          tl.fontSize,
          tl.text
        );
      }
      if (tbLayout.authorLine) {
        addText(
          'CARTIGLIO',
          cx1 + tbLayout.padX,
          cy2 - tbLayout.authorLine.y,
          tbLayout.authorLine.fontSize,
          tbLayout.authorLine.text
        );
      }
    }
  }

  add(0, 'ENDSEC');
  add(0, 'EOF');

  return lines.join('\r\n');
}

/**
 * Esporta la tavola tecnica 2D in formato DXF per software CAD (AutoCAD, LibreCAD, QCAD)
 */
export function exportOrthographicDXF(
  projection: OrthographicProjectionResult,
  settings: ProjectionRenderSettings
): void {
  const dxfString = generateOrthographicDXFString(projection, settings);
  const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (settings.sheetTitle || 'tavola_2d')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  link.href = url;
  link.download = `${safeName}.dxf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportSceneJSON(solids: SolidInstance[], title: string): void {
  const payload = {
    version: '1.0',
    application: 'MongeLab',
    title,
    exportedAt: new Date().toISOString(),
    solids,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `costruzione-3d-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Recupera l'elemento Canvas WebGL della scena 3D corrente.
 */
function getScene3DCanvas(): HTMLCanvasElement {
  const canvas =
    (document.getElementById('monge-3d-viewport-canvas') as HTMLCanvasElement | null) ||
    (document.querySelector('.relative.w-full.h-full canvas') as HTMLCanvasElement | null) ||
    (document.querySelector('canvas') as HTMLCanvasElement | null);

  if (!canvas) {
    throw new Error('Canvas della scena 3D non trovato nel viewport.');
  }
  return canvas;
}

/**
 * Esporta un'immagine raster della scena 3D attualmente visualizzata in formato PNG.
 * Rispetta inquadratura, camera, luci e solidi visibili, preservando la qualità dell'immagine.
 */
export function exportScene3DPNG(filename = 'scena_3d'): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = getScene3DCanvas();
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Generazione del blob PNG della scena 3D non riuscita.'));
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeName = filename.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'scena_3d';
        link.href = url;
        link.download = `${safeName}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        resolve();
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Esporta un'immagine raster della scena 3D in formato JPEG.
 * Sostituisce eventuali trasparenze con uno sfondo opaco uniforme ad alta qualità (0.95).
 */
export function exportScene3DJPEG(filename = 'scena_3d', bgColor = '#F1F5F9'): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = getScene3DCanvas();
      const offscreen = document.createElement('canvas');
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        throw new Error('Impossibile inizializzare il contesto Canvas per il file JPEG.');
      }

      // Sfondo solido opaco appropriato (JPEG non ammette trasparenze)
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, offscreen.width, offscreen.height);
      ctx.drawImage(canvas, 0, 0);

      offscreen.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Generazione del blob JPEG della scena 3D non riuscita.'));
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          const safeName = filename.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'scena_3d';
          link.href = url;
          link.download = `${safeName}.jpg`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          resolve();
        },
        'image/jpeg',
        0.95
      );
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Genera un documento PDF contenente l'immagine della scena 3D corrente.
 * Inserisce l'immagine con proporzioni corrette, margini ragionevoli e alta risoluzione.
 */
export function exportScene3DPDF(filename = 'scena_3d'): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = getScene3DCanvas();
      const imgData = canvas.toDataURL('image/png', 1.0);

      const isLandscape = canvas.width >= canvas.height;
      const doc = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = isLandscape ? 297 : 210;
      const pageHeight = isLandscape ? 210 : 297;
      const margin = 12;

      const availWidth = pageWidth - margin * 2;
      const availHeight = pageHeight - margin * 2;

      const imgAspect = canvas.width / canvas.height;
      let finalWidth = availWidth;
      let finalHeight = finalWidth / imgAspect;

      if (finalHeight > availHeight) {
        finalHeight = availHeight;
        finalWidth = finalHeight * imgAspect;
      }

      const x = (pageWidth - finalWidth) / 2;
      const y = (pageHeight - finalHeight) / 2;

      doc.addImage(imgData, 'PNG', x, y, finalWidth, finalHeight, undefined, 'FAST');

      const safeName = filename.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'scena_3d';
      doc.save(`${safeName}.pdf`);
      resolve();
    } catch (err) {
      reject(err);
    }
  });
}
