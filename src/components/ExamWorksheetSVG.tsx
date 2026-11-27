import React, { useMemo, useRef, useState } from 'react';
import {
  OrthographicProjectionResult,
  ProjectionRenderSettings,
  SectionPlaneConfig,
  SolidInstance,
} from '../types/geometry';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import { planeUVToSheetXY } from '../engine/triedro';
import {
  computeSquadraturaSectionTrace,
} from '../engine/sectionEngine';
import {
  computeAxonometricPreviewData,
  DEFAULT_AXONOMETRIC_AZIMUTH_DEG,
  DEFAULT_AXONOMETRIC_ELEVATION_DEG,
} from '../engine/axonometricPreview';
import { placeVertexLabelsForPlane } from '../engine/labelPlacement';

interface ExamWorksheetSVGProps {
  config: ExamWorksheetConfig;
  projection: OrthographicProjectionResult;
  solids: SolidInstance[];
  settings: ProjectionRenderSettings;
  sectionConfig?: SectionPlaneConfig | null;
  interactive3D?: boolean;
  onUpdateConfig?: (patch: Partial<ExamWorksheetConfig>) => void;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
}

interface SingleCopyLayoutSpec {
  copyIndex: number;
  frameX: number;
  frameY: number;
  frameWidth: number;
  frameHeight: number;
  headerY: number;
  headerHeight: number;
  titleLines: string[];
  drawingAreaTop: number;
  drawingAreaHeight: number;
  originX: number;
  originY: number;
  quadrantSpanMm: number;
  isCompact: boolean;
}

/**
 * Funzione di text wrapping reale basata sulla larghezza fisica disponibile in millimetri
 * (Requisito 8: wrapping calcolato sui margini interni del foglio senza numeri fissi di caratteri)
 */
export function wrapTextByWidthMm(
  text: string,
  maxWidthMm: number,
  fontSizeMm: number
): string[] {
  if (!text || !text.trim()) return ['Proiezioni ortogonali nel triedro di Monge'];

  const getCharWidthMm = (ch: string): number => {
    if (/[ijlI1\.,;:'"′″‴!\(\)\[\]\/\\]/.test(ch)) return 0.30 * fontSizeMm;
    if (/[frtJ\-\s]/.test(ch)) return 0.38 * fontSizeMm;
    if (/[abcdeghknopquvxyz0-9]/.test(ch)) return 0.56 * fontSizeMm;
    if (/[ABCDEFGHJKLMNOPQRSTUVXYZ]/.test(ch)) return 0.70 * fontSizeMm;
    if (/[mwMW@#&]/.test(ch)) return 0.90 * fontSizeMm;
    if (/[Α-Ω]/.test(ch)) return 0.72 * fontSizeMm;
    if (/[μωφψπ]/.test(ch)) return 0.66 * fontSizeMm;
    if (/[α-ω]/.test(ch)) return 0.56 * fontSizeMm;
    if (/[≡±×÷≤≥≠≈∞√°ªº²³]/.test(ch)) return 0.62 * fontSizeMm;
    return 0.58 * fontSizeMm;
  };

  const getWordWidthMm = (word: string): number => {
    let w = 0;
    for (let i = 0; i < word.length; i++) {
      w += getCharWidthMm(word[i]);
    }
    return w;
  };

  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';
    let currentWidth = 0;
    const spaceWidth = 0.35 * fontSizeMm;

    for (const word of words) {
      const wordWidth = getWordWidthMm(word);

      if (!currentLine) {
        if (wordWidth <= maxWidthMm) {
          currentLine = word;
          currentWidth = wordWidth;
        } else {
          let chunk = '';
          let chunkWidth = 0;
          for (const ch of word) {
            const chW = getCharWidthMm(ch);
            if (chunkWidth + chW <= maxWidthMm) {
              chunk += ch;
              chunkWidth += chW;
            } else {
              lines.push(chunk);
              chunk = ch;
              chunkWidth = chW;
            }
          }
          if (chunk) {
            currentLine = chunk;
            currentWidth = chunkWidth;
          }
        }
      } else {
        if (currentWidth + spaceWidth + wordWidth <= maxWidthMm) {
          currentLine += ' ' + word;
          currentWidth += spaceWidth + wordWidth;
        } else {
          lines.push(currentLine);
          if (wordWidth <= maxWidthMm) {
            currentLine = word;
            currentWidth = wordWidth;
          } else {
            let chunk = '';
            let chunkWidth = 0;
            for (const ch of word) {
              const chW = getCharWidthMm(ch);
              if (chunkWidth + chW <= maxWidthMm) {
                chunk += ch;
                chunkWidth += chW;
              } else {
                lines.push(chunk);
                chunk = ch;
                chunkWidth = chW;
              }
            }
            currentLine = chunk;
            currentWidth = chunkWidth;
          }
        }
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [text];
}

export const ExamWorksheetSVG: React.FC<ExamWorksheetSVGProps> = ({
  config,
  projection,
  solids,
  settings,
  sectionConfig,
  interactive3D = false,
  onUpdateConfig,
  id = 'exam-worksheet-svg',
  className = '',
  style,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const S = projection.triedroSize || 200;

  const [localBoxDrag, setLocalBoxDrag] = useState<{
    mode: 'single' | 'double';
    relX: number;
    relY: number;
    width: number;
    height: number;
  } | null>(null);

  const [localViewRot, setLocalViewRot] = useState<{
    azimuthDeg: number;
    elevationDeg: number;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);

  const getSvgCoordinates = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  // Dimensioni standard ISO 216 A4 verticale
  const widthMm = 210;
  const heightMm = 297;
  const marginMm = 10;

  // Calcolo dell'ingombro reale della composizione geometrica (in unità triedro)
  const compositionBounds = useMemo(() => {
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    let count = 0;

    for (const poly of projection.polylines) {
      if (poly.points.length === 0) continue;
      // Se il piano non è attivo, non considerarlo nel calcolo dei limiti
      if (poly.plane === 'PO' && !config.showPO) continue;
      if (poly.plane === 'PV' && !config.showPV) continue;
      if (poly.plane === 'PL' && !config.showPL) continue;

      for (const pt of poly.points) {
        const s = planeUVToSheetXY(poly.plane, pt, S);
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minY = Math.min(minY, s.y);
        maxY = Math.max(maxY, s.y);
        count++;
      }
    }

    if (config.showConstructionLines && config.showPO) {
      for (const corr of projection.correspondences) {
        const aggetto = Math.abs(corr.po.y);
        maxX = Math.max(maxX, aggetto);
        minY = Math.min(minY, -aggetto);
        count++;
      }
    }

    return {
      hasGeometry: count > 0,
      leftExtent: Math.max(15, Math.abs(minX)),
      rightExtent: Math.max(15, maxX),
      upExtent: Math.max(15, maxY),
      downExtent: Math.max(15, Math.abs(minY)),
    };
  }, [projection, S, config.showPO, config.showPV, config.showPL, config.showConstructionLines]);

  // Calcolo specifiche di layout per le copie (1 o 2 copie su A4 con wrapping dinamico del titolo)
  const copiesLayout = useMemo<SingleCopyLayoutSpec[]>(() => {
    const rawTitle = (config.title || 'Proiezioni ortogonali nel triedro di Monge').trim();

    if (config.layoutMode === 'double') {
      // DUE TRACCE IDENTICHE: dividi a metà il foglio A4 a Y = 148.5 mm
      const halfHeight = heightMm / 2; // 148.5 mm
      const padY = 7;
      const frameW = widthMm - marginMm * 2; // 190 mm
      const frameH = halfHeight - padY * 2; // 134.5 mm

      // Calcola wrapping analitico del titolo per la modalità compatta
      const fsTitle = 3.0;
      const titleIndent = 22;
      const maxTextWidthMm = frameW - titleIndent - 3.5; // ~164.5 mm
      const titleLines = wrapTextByWidthMm(rawTitle, maxTextWidthMm, fsTitle);
      const lineSpacingMm = 4.0;

      // Altezza testata dinamica adattata al numero di righe del titolo (Requisito 7 & 8)
      const headerH = Math.max(18, 9.2 + (titleLines.length - 1) * lineSpacingMm + 3.8);
      const drawingAreaH = frameH - headerH;
      const availHalfH = drawingAreaH / 2;
      const availHalfW = frameW / 2;

      let span = Math.min(availHalfH * 0.90, availHalfW * 0.82);
      if (compositionBounds.hasGeometry) {
        const scaleW = (availHalfW * 0.85) / Math.max(compositionBounds.leftExtent, compositionBounds.rightExtent);
        const scaleH = (availHalfH * 0.85) / Math.max(compositionBounds.upExtent, compositionBounds.downExtent);
        const autoSpan = Math.min(scaleW, scaleH) * S;
        span = Math.min(span, Math.max(24, autoSpan));
      }

      return [
        {
          copyIndex: 1,
          frameX: marginMm,
          frameY: padY,
          frameWidth: frameW,
          frameHeight: frameH,
          headerY: padY,
          headerHeight: headerH,
          titleLines,
          drawingAreaTop: padY + headerH,
          drawingAreaHeight: drawingAreaH,
          originX: marginMm + frameW / 2, // 105 mm
          originY: padY + headerH + drawingAreaH / 2,
          quadrantSpanMm: span,
          isCompact: true,
        },
        {
          copyIndex: 2,
          frameX: marginMm,
          frameY: halfHeight + padY,
          frameWidth: frameW,
          frameHeight: frameH,
          headerY: halfHeight + padY,
          headerHeight: headerH,
          titleLines,
          drawingAreaTop: halfHeight + padY + headerH,
          drawingAreaHeight: drawingAreaH,
          originX: marginMm + frameW / 2, // 105 mm
          originY: halfHeight + padY + headerH + drawingAreaH / 2,
          quadrantSpanMm: span,
          isCompact: true,
        },
      ];
    } else {
      // UNA SOLA TRACCIA: occupa l'intero spazio utile A4
      const frameW = widthMm - marginMm * 2; // 190 mm
      const frameH = heightMm - marginMm * 2; // 277 mm

      const fsTitle = 3.6;
      const titleIndent = 25;
      const maxTextWidthMm = frameW - titleIndent - 3.5; // ~161.5 mm
      const titleLines = wrapTextByWidthMm(rawTitle, maxTextWidthMm, fsTitle);
      const lineSpacingMm = 4.6;

      // Altezza testata dinamica adattata al numero di righe (Requisito 7 & 8)
      const headerH = Math.max(22, 11.2 + (titleLines.length - 1) * lineSpacingMm + 4.2);
      const drawingAreaH = frameH - headerH;
      const availHalfH = drawingAreaH / 2;
      const availHalfW = frameW / 2;

      let span = Math.min(availHalfH * 0.92, availHalfW * 0.88);
      if (compositionBounds.hasGeometry) {
        const scaleW = (availHalfW * 0.88) / Math.max(compositionBounds.leftExtent, compositionBounds.rightExtent);
        const scaleH = (availHalfH * 0.88) / Math.max(compositionBounds.upExtent, compositionBounds.downExtent);
        const autoSpan = Math.min(scaleW, scaleH) * S;
        span = Math.min(span, Math.max(36, autoSpan));
      }

      return [
        {
          copyIndex: 1,
          frameX: marginMm,
          frameY: marginMm,
          frameWidth: frameW,
          frameHeight: frameH,
          headerY: marginMm,
          headerHeight: headerH,
          titleLines,
          drawingAreaTop: marginMm + headerH,
          drawingAreaHeight: drawingAreaH,
          originX: marginMm + frameW / 2, // 105 mm
          originY: marginMm + headerH + drawingAreaH / 2,
          quadrantSpanMm: span,
          isCompact: false,
        },
      ];
    }
  }, [config.layoutMode, config.title, widthMm, heightMm, marginMm, compositionBounds, S]);

  const activeSectionConfig = sectionConfig ?? projection.sectionResult?.config ?? null;

  const activeRotation = localViewRot ?? {
    azimuthDeg: config.view3DRotation?.azimuthDeg ?? DEFAULT_AXONOMETRIC_AZIMUTH_DEG,
    elevationDeg: config.view3DRotation?.elevationDeg ?? DEFAULT_AXONOMETRIC_ELEVATION_DEG,
    zoom: config.view3DRotation?.zoom ?? 1.0,
    panX: config.view3DRotation?.panX ?? 0,
    panY: config.view3DRotation?.panY ?? 0,
  };

  const getClamped3DBox = (layout: SingleCopyLayoutSpec) => {
    const isDouble = config.layoutMode === 'double';
    const defaultW = isDouble ? 44 : 54;
    const defaultH = isDouble ? 35 : 44;
    const defaultRelX = Math.max(1.5, layout.frameWidth - defaultW - 2.5);
    const defaultRelY = isDouble ? 2.5 : 3.0;

    const stored =
      localBoxDrag && localBoxDrag.mode === (isDouble ? 'double' : 'single')
        ? localBoxDrag
        : isDouble
        ? config.view3DBoxDouble
        : config.view3DBoxSingle;

    const rawW = stored?.width ?? defaultW;
    const rawH = stored?.height ?? defaultH;
    const width = Math.max(28, Math.min(layout.frameWidth - 3, rawW));
    const height = Math.max(24, Math.min(layout.drawingAreaHeight - 3, rawH));

    const maxRelX = Math.max(1.5, layout.frameWidth - width - 1.5);
    const maxRelY = Math.max(1.5, layout.drawingAreaHeight - height - 1.5);

    const relX = Math.max(1.5, Math.min(maxRelX, stored?.relX ?? defaultRelX));
    const relY = Math.max(1.5, Math.min(maxRelY, stored?.relY ?? defaultRelY));

    return {
      relX,
      relY,
      width,
      height,
      x: layout.frameX + relX,
      y: layout.drawingAreaTop + relY,
    };
  };

  const handleStart3DBoxDrag = (e: React.PointerEvent, layout: SingleCopyLayoutSpec) => {
    if (!interactive3D || !onUpdateConfig) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();

    const startPt = getSvgCoordinates(e.clientX, e.clientY);
    if (!startPt) return;

    const modeKey = config.layoutMode === 'double' ? 'double' : 'single';
    const box = getClamped3DBox(layout);
    const maxRelX = Math.max(1.5, layout.frameWidth - box.width - 1.5);
    const maxRelY = Math.max(1.5, layout.drawingAreaHeight - box.height - 1.5);

    let latest = {
      relX: box.relX,
      relY: box.relY,
      width: box.width,
      height: box.height,
    };

    const onMove = (ev: PointerEvent) => {
      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;
      const nextRelX = Number(Math.max(1.5, Math.min(maxRelX, box.relX + dx)).toFixed(2));
      const nextRelY = Number(Math.max(1.5, Math.min(maxRelY, box.relY + dy)).toFixed(2));
      latest = { relX: nextRelX, relY: nextRelY, width: box.width, height: box.height };
      setLocalBoxDrag({ mode: modeKey, ...latest });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setLocalBoxDrag(null);
      if (modeKey === 'double') {
        onUpdateConfig({ view3DBoxDouble: latest });
      } else {
        onUpdateConfig({ view3DBoxSingle: latest });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleStart3DBoxResize = (e: React.PointerEvent, layout: SingleCopyLayoutSpec) => {
    if (!interactive3D || !onUpdateConfig) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();

    const startPt = getSvgCoordinates(e.clientX, e.clientY);
    if (!startPt) return;

    const modeKey = config.layoutMode === 'double' ? 'double' : 'single';
    const box = getClamped3DBox(layout);
    const aspect = box.width / box.height;

    let latest = {
      relX: box.relX,
      relY: box.relY,
      width: box.width,
      height: box.height,
    };

    const onMove = (ev: PointerEvent) => {
      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;
      const dx = pt.x - startPt.x;
      const maxW = layout.frameWidth - box.relX - 1.5;
      const maxH = layout.drawingAreaHeight - box.relY - 1.5;
      const maxAllowedW = Math.min(maxW, maxH * aspect);
      const nextW = Number(Math.max(28, Math.min(maxAllowedW, box.width + dx)).toFixed(2));
      const nextH = Number((nextW / aspect).toFixed(2));
      latest = { relX: box.relX, relY: box.relY, width: nextW, height: nextH };
      setLocalBoxDrag({ mode: modeKey, ...latest });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setLocalBoxDrag(null);
      if (modeKey === 'double') {
        onUpdateConfig({ view3DBoxDouble: latest });
      } else {
        onUpdateConfig({ view3DBoxSingle: latest });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleStart3DModelInteract = (e: React.PointerEvent, boxWidth: number, boxHeight: number) => {
    if (!interactive3D || !onUpdateConfig) return;
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    e.stopPropagation();
    e.preventDefault();

    const startPt = getSvgCoordinates(e.clientX, e.clientY);
    if (!startPt) return;

    const isPanGesture = e.button === 2 || e.button === 1 || e.shiftKey;
    const initRot = { ...activeRotation };
    let latest = { ...initRot };

    const onMove = (ev: PointerEvent) => {
      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;

      if (isPanGesture) {
        const maxPanX = boxWidth * 0.65;
        const maxPanY = boxHeight * 0.65;
        latest = {
          ...initRot,
          panX: Number(Math.max(-maxPanX, Math.min(maxPanX, initRot.panX + dx)).toFixed(2)),
          panY: Number(Math.max(-maxPanY, Math.min(maxPanY, initRot.panY + dy)).toFixed(2)),
        };
      } else {
        latest = {
          ...initRot,
          azimuthDeg: Number((initRot.azimuthDeg - dx * 3.2).toFixed(2)),
          elevationDeg: Number(
            Math.max(-82, Math.min(82, initRot.elevationDeg + dy * 2.6)).toFixed(2)
          ),
        };
      }
      setLocalViewRot(latest);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setLocalViewRot(null);
      onUpdateConfig({ view3DRotation: latest });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handle3DModelWheel = (e: React.WheelEvent) => {
    if (!interactive3D || !onUpdateConfig) return;
    e.stopPropagation();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Number(
      Math.max(0.5, Math.min(2.8, activeRotation.zoom * factor)).toFixed(2)
    );
    onUpdateConfig({
      view3DRotation: {
        ...activeRotation,
        zoom: nextZoom,
      },
    });
  };

  return (
    <svg
      ref={svgRef}
      id={id}
      viewBox={`0 0 ${widthMm} ${heightMm}`}
      className={`select-none ${className}`}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        backgroundColor: '#FFFFFF',
        ...style,
      }}
    >
      {/* 1. SFONDO FOGLIO BIANCO A4 (210 x 297 mm) */}
      <rect
        x={0}
        y={0}
        width={widthMm}
        height={heightMm}
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth={0.25}
      />

      {/* LINEA DI TAGLIO CENTRALE SE MODALITÀ DUE TRACCE (Requisito 7: carattere normale/regular, no grassetto) */}
      {config.layoutMode === 'double' && (
        <g className="cut-line-group">
          {/* Linea tratteggiata di taglio lungo tutta la larghezza */}
          <line
            x1={5}
            y1={heightMm / 2}
            x2={widthMm - 5}
            y2={heightMm / 2}
            stroke="#94A3B8"
            strokeWidth={0.3}
            strokeDasharray="3 2"
          />
          {/* Badge centrale discreto con forbici vettoriali e testo in peso REGULAR (normale) */}
          <rect
            x={widthMm / 2 - 28}
            y={heightMm / 2 - 2.8}
            width={56}
            height={5.6}
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth={0.25}
            rx={1.2}
          />
          {/* Icona forbici vettoriale sinistra (indipendente da glifi font PDF) */}
          <g
            transform={`translate(${widthMm / 2 - 19.5}, ${heightMm / 2})`}
            stroke="#64748B"
            strokeWidth={0.28}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx={-0.9} cy={-0.75} r={0.55} />
            <circle cx={-0.9} cy={0.75} r={0.55} />
            <line x1={-0.35} y1={-0.5} x2={1.7} y2={0.65} />
            <line x1={-0.35} y1={0.5} x2={1.7} y2={-0.65} />
          </g>
          <text
            x={widthMm / 2}
            y={heightMm / 2}
            fill="#475569"
            fontSize={2.3}
            fontFamily='"Inter", "Segoe UI", sans-serif'
            fontWeight={400}
            textAnchor="middle"
            dominantBaseline="central"
            alignmentBaseline="central"
          >
            Linea di taglio
          </text>
          {/* Icona forbici vettoriale destra */}
          <g
            transform={`translate(${widthMm / 2 + 19.5}, ${heightMm / 2}) scale(-1, 1)`}
            stroke="#64748B"
            strokeWidth={0.28}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx={-0.9} cy={-0.75} r={0.55} />
            <circle cx={-0.9} cy={0.75} r={0.55} />
            <line x1={-0.35} y1={-0.5} x2={1.7} y2={0.65} />
            <line x1={-0.35} y1={0.5} x2={1.7} y2={-0.65} />
          </g>
        </g>
      )}

      {/* RENDERIZZA CIASCUNA TRACCIA (1 o 2 copie) */}
      {copiesLayout.map((layout) => {
        const {
          copyIndex,
          frameX,
          frameY,
          frameWidth,
          frameHeight,
          headerY,
          headerHeight,
          titleLines,
          drawingAreaTop,
          originX,
          originY,
          quadrantSpanMm,
          isCompact,
        } = layout;

        // Convertitore da coordinate triedro normalizzate a millimetri nel foglio
        const toSheetMm = (sx: number, sy: number) => ({
          x: originX + (sx / S) * quadrantSpanMm,
          y: originY - (sy / S) * quadrantSpanMm,
        });

        // Testi identificativi (Requisito 4: nessun valore predefinito nei campi lasciati vuoti dall'utente)
        const studentText = (config.studentName || '').trim();
        const classText = (config.className || '').trim();
        const dateText = (config.date || '').trim();

        const fsTitle = isCompact ? 3.0 : 3.6;
        const fsMeta = isCompact ? 2.5 : 2.9;
        const lineSpacingMm = isCompact ? 4.0 : 4.6;
        const titleStartY = headerY + (isCompact ? 12.2 : 14.5);

        return (
          <g key={`copy_${copyIndex}`} className={`exam-copy-${copyIndex}`}>
            {/* CORNICE PERIMETRALE DELLA TRACCIA */}
            <rect
              x={frameX}
              y={frameY}
              width={frameWidth}
              height={frameHeight}
              fill="none"
              stroke="#000000"
              strokeWidth={0.5}
            />

            {/* SEZIONE A: DATI IDENTIFICATIVI DELLA TRACCIA (IN ALTO, ORDINATI E PULITI) */}
            <g className="exam-header-group">
              {/* Box testata con linea divisoria inferiore dinamica (Requisito 8) */}
              <line
                x1={frameX}
                y1={headerY + headerHeight}
                x2={frameX + frameWidth}
                y2={headerY + headerHeight}
                stroke="#000000"
                strokeWidth={0.35}
              />

              {/* RIGA 1: Alunno/a, Classe, Data (Requisito 7: altezza moderatamente ridotta, comoda per la scrittura manuale) */}
              <g
                fontFamily='"Inter", sans-serif'
                fontSize={fsMeta}
                fill="#000000"
              >
                {/* Nome e Cognome Alunno/a */}
                <text
                  x={frameX + 3.5}
                  y={headerY + (isCompact ? 5.2 : 6.2)}
                  fontWeight={600}
                >
                  ALUNNO/A:
                </text>
                {studentText ? (
                  <text
                    x={frameX + (isCompact ? 22 : 25)}
                    y={headerY + (isCompact ? 5.2 : 6.2)}
                    fontWeight={500}
                    fontFamily='"Plus Jakarta Sans", sans-serif'
                  >
                    {studentText}
                  </text>
                ) : (
                  <line
                    x1={frameX + (isCompact ? 22 : 25)}
                    y1={headerY + (isCompact ? 5.8 : 6.8)}
                    x2={frameX + frameWidth * (isCompact ? 0.58 : 0.62)}
                    y2={headerY + (isCompact ? 5.8 : 6.8)}
                    stroke="#94A3B8"
                    strokeWidth={0.3}
                    strokeDasharray="1.5 1"
                  />
                )}

                {/* Classe */}
                <text
                  x={frameX + frameWidth * (isCompact ? 0.60 : 0.64)}
                  y={headerY + (isCompact ? 5.2 : 6.2)}
                  fontWeight={600}
                >
                  CLASSE:
                </text>
                {classText ? (
                  <text
                    x={frameX + frameWidth * (isCompact ? 0.74 : 0.77)}
                    y={headerY + (isCompact ? 5.2 : 6.2)}
                    fontWeight={500}
                  >
                    {classText}
                  </text>
                ) : (
                  <line
                    x1={frameX + frameWidth * (isCompact ? 0.74 : 0.77)}
                    y1={headerY + (isCompact ? 5.8 : 6.8)}
                    x2={frameX + frameWidth * (isCompact ? 0.82 : 0.85)}
                    y2={headerY + (isCompact ? 5.8 : 6.8)}
                    stroke="#94A3B8"
                    strokeWidth={0.3}
                    strokeDasharray="1.5 1"
                  />
                )}

                {/* Data */}
                <text
                  x={frameX + frameWidth * (isCompact ? 0.84 : 0.87)}
                  y={headerY + (isCompact ? 5.2 : 6.2)}
                  fontWeight={600}
                >
                  DATA:
                </text>
                {dateText ? (
                  <text
                    x={frameX + frameWidth - 3.5}
                    y={headerY + (isCompact ? 5.2 : 6.2)}
                    fontWeight={500}
                    textAnchor="end"
                  >
                    {dateText}
                  </text>
                ) : (
                  <line
                    x1={frameX + frameWidth * (isCompact ? 0.91 : 0.93)}
                    y1={headerY + (isCompact ? 5.8 : 6.8)}
                    x2={frameX + frameWidth - 3.5}
                    y2={headerY + (isCompact ? 5.8 : 6.8)}
                    stroke="#94A3B8"
                    strokeWidth={0.3}
                    strokeDasharray="1.5 1"
                  />
                )}
              </g>

              {/* SEPARATORE GRAFICO (Requisito 4): linea orizzontale continua, grigio chiaro e sottile */}
              <line
                x1={frameX}
                y1={headerY + (isCompact ? 8.2 : 9.6)}
                x2={frameX + frameWidth}
                y2={headerY + (isCompact ? 8.2 : 9.6)}
                stroke="#CBD5E1"
                strokeWidth={0.3}
              />

              {/* RIGA 2+: Titolo della traccia dell'esercizio con text wrapping dinamico reale (Requisito 8) */}
              <g
                fontFamily='"Plus Jakarta Sans", "Inter", sans-serif'
                fontSize={fsTitle}
                fill="#000000"
              >
                <text
                  x={frameX + 3.5}
                  y={titleStartY}
                  fontWeight={700}
                >
                  TRACCIA:
                </text>
                {titleLines.map((line, lIdx) => (
                  <text
                    key={`title_line_${copyIndex}_${lIdx}`}
                    x={frameX + (isCompact ? 22 : 25)}
                    y={titleStartY + lIdx * lineSpacingMm}
                    fontWeight={600}
                    fill="#0F172A"
                  >
                    {line}
                  </text>
                ))}
              </g>
            </g>

            {/* SEZIONE B: DISEGNO TECNICO NEL TRIEDRO DI MONGE */}
            {/* 1. Assi cartesiani del triedro: Linea di Terra (L.T.) e Asse Verticale */}
            <g className="monge-axes" stroke="#000000">
              {/* Linea di Terra (L.T.) orizzontale */}
              <line
                x1={frameX}
                y1={originY}
                x2={frameX + frameWidth}
                y2={originY}
                strokeWidth={0.5}
              />
              {/* Trattini estetici normati della Linea di Terra agli estremi */}
              <line
                x1={frameX}
                y1={originY + 1.2}
                x2={frameX + 8}
                y2={originY + 1.2}
                strokeWidth={0.35}
              />
              <line
                x1={frameX + frameWidth - 8}
                y1={originY + 1.2}
                x2={frameX + frameWidth}
                y2={originY + 1.2}
                strokeWidth={0.35}
              />

              {/* Asse Verticale (separazione tra i piani) */}
              <line
                x1={originX}
                y1={drawingAreaTop}
                x2={originX}
                y2={frameY + frameHeight}
                strokeWidth={0.4}
              />
            </g>

            {/* Etichette dei quadranti e degli assi */}
            <g
              fontFamily='"Plus Jakarta Sans", sans-serif'
              fill="#000000"
            >
              {/* P.V. */}
              {config.showPV && (
                <text
                  x={frameX + 3.5}
                  y={drawingAreaTop + (isCompact ? 5.5 : 6.5)}
                  fontSize={isCompact ? 3.0 : 3.6}
                  fontWeight={700}
                >
                  P.V.
                </text>
              )}
              {/* P.L. */}
              {config.showPL && (
                <text
                  x={frameX + frameWidth - 3.5}
                  y={drawingAreaTop + (isCompact ? 5.5 : 6.5)}
                  fontSize={isCompact ? 3.0 : 3.6}
                  fontWeight={700}
                  textAnchor="end"
                >
                  P.L.
                </text>
              )}
              {/* P.O. */}
              {config.showPO && (
                <text
                  x={frameX + 3.5}
                  y={frameY + frameHeight - 3.5}
                  fontSize={isCompact ? 3.0 : 3.6}
                  fontWeight={700}
                >
                  P.O.
                </text>
              )}
              {/* Piano di Ribaltamento (4° quadrante in basso a destra) */}
              <text
                x={frameX + frameWidth - 3.5}
                y={frameY + frameHeight - 3.5}
                fontSize={isCompact ? 1.7 : 2.0}
                fontWeight={500}
                textAnchor="end"
                fill="#64748B"
              >
                Ribaltamento
              </text>

              {/* L.T. e Origine O */}
              <text
                x={frameX + 3.5}
                y={originY - 1.2}
                fontFamily='"IBM Plex Mono", monospace'
                fontSize={isCompact ? 2.3 : 2.7}
                fontWeight={700}
              >
                L.T.
              </text>
              <text
                x={frameX + frameWidth - 9}
                y={originY - 1.2}
                fontFamily='"IBM Plex Mono", monospace'
                fontSize={isCompact ? 2.3 : 2.7}
                fontWeight={700}
              >
                L.T.
              </text>
              <text
                x={originX + 1.2}
                y={originY + (isCompact ? 2.6 : 3.0)}
                fontFamily='"IBM Plex Mono", monospace'
                fontSize={isCompact ? 2.2 : 2.6}
                fontWeight={700}
              >
                O
              </text>
            </g>

            {/* 2. Linee di Costruzione & Raggi Proiettanti */}
            {config.showConstructionLines && (
              <g
                stroke="#0284C7"
                strokeWidth={0.22}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              >
                {/* A. Verticali PV - PO (solo se entrambi attivi) */}
                {config.showPV && config.showPO && (() => {
                  const pts: { pvX: number; pvY: number; poY: number; isApex: boolean }[] = [];
                  for (const corr of projection.correspondences) {
                    const pvPt = planeUVToSheetXY('PV', corr.pv, S);
                    const poPt = planeUVToSheetXY('PO', corr.po, S);
                    const pvMm = toSheetMm(pvPt.x, pvPt.y);
                    const poMm = toSheetMm(poPt.x, poPt.y);
                    pts.push({
                      pvX: pvMm.x,
                      pvY: pvMm.y,
                      poY: poMm.y,
                      isApex: corr.isApex === true,
                    });
                  }

                  const colGroups = new Map<string, typeof pts>();
                  for (const p of pts) {
                    const k = p.pvX.toFixed(1);
                    if (!colGroups.has(k)) colGroups.set(k, []);
                    colGroups.get(k)!.push(p);
                  }

                  const lines: React.ReactNode[] = [];
                  colGroups.forEach((group, k) => {
                    const minY = Math.min(...group.map((p) => p.pvY));
                    const maxY = Math.max(...group.map((p) => p.poY));
                    const x = group[0].pvX;
                    const isApex = group.some((p) => p.isApex);
                    if (maxY > minY + 0.5) {
                      lines.push(
                        <line
                          key={`vl_${copyIndex}_${k}`}
                          x1={x}
                          y1={minY}
                          x2={x}
                          y2={maxY}
                          strokeDasharray={isApex ? '4 1 0.8 1' : undefined}
                        />
                      );
                    }
                  });
                  return lines;
                })()}

                {/* B. Orizzontali PV - PL (solo se entrambi attivi) */}
                {config.showPV && config.showPL && (() => {
                  const pts: { pvX: number; plX: number; y: number; isApex: boolean }[] = [];
                  for (const corr of projection.correspondences) {
                    const pvPt = planeUVToSheetXY('PV', corr.pv, S);
                    const plPt = planeUVToSheetXY('PL', corr.pl, S);
                    const pvMm = toSheetMm(pvPt.x, pvPt.y);
                    const plMm = toSheetMm(plPt.x, plPt.y);
                    if (pvMm.y < originY - 0.4) {
                      pts.push({
                        pvX: pvMm.x,
                        plX: plMm.x,
                        y: pvMm.y,
                        isApex: corr.isApex === true,
                      });
                    }
                  }

                  const rowGroups = new Map<string, typeof pts>();
                  for (const p of pts) {
                    const k = p.y.toFixed(1);
                    if (!rowGroups.has(k)) rowGroups.set(k, []);
                    rowGroups.get(k)!.push(p);
                  }

                  const lines: React.ReactNode[] = [];
                  rowGroups.forEach((group, k) => {
                    const minX = Math.min(...group.map((p) => p.pvX));
                    const maxX = Math.max(...group.map((p) => p.plX));
                    const y = group[0].y;
                    const isApex = group.some((p) => p.isApex);
                    if (maxX > minX + 0.5) {
                      lines.push(
                        <line
                          key={`hl_${copyIndex}_${k}`}
                          x1={minX}
                          y1={y}
                          x2={maxX}
                          y2={y}
                          strokeDasharray={isApex ? '4 1 0.8 1' : undefined}
                        />
                      );
                    }
                  });
                  return lines;
                })()}

                {/* C. Ribaltamento PO -> 4° quadrante -> PL (solo se PO e PL sono attivi) */}
                {config.showPO && config.showPL && (() => {
                  interface DepthPt {
                    poX: number;
                    plY: number;
                    aggettoMm: number;
                    isApex: boolean;
                  }
                  const pts: DepthPt[] = [];
                  for (const corr of projection.correspondences) {
                    const poPt = planeUVToSheetXY('PO', corr.po, S);
                    const plPt = planeUVToSheetXY('PL', corr.pl, S);
                    const poMm = toSheetMm(poPt.x, poPt.y);
                    const plMm = toSheetMm(plPt.x, plPt.y);
                    const aggettoMm = (Math.abs(corr.po.y) / S) * quadrantSpanMm;
                    if (aggettoMm > 0.4) {
                      pts.push({
                        poX: poMm.x,
                        plY: plMm.y,
                        aggettoMm,
                        isApex: corr.isApex === true,
                      });
                    }
                  }

                  const depthGroups = new Map<string, DepthPt[]>();
                  for (const p of pts) {
                    const k = p.aggettoMm.toFixed(1);
                    if (!depthGroups.has(k)) depthGroups.set(k, []);
                    depthGroups.get(k)!.push(p);
                  }

                  const elements: React.ReactNode[] = [];
                  const isCompass = config.showCompassArcs && !config.showLine45;
                  const is45 = config.showLine45;

                  depthGroups.forEach((group, k) => {
                    const R = group[0].aggettoMm;
                    const minPoX = Math.min(...group.map((p) => p.poX));
                    const targetPlY = Math.min(...group.map((p) => p.plY));
                    const hasPlElevation = targetPlY < originY - 0.4;
                    const isApex = group.some((p) => p.isApex);
                    const dash = isApex ? '4 1 0.8 1' : undefined;

                    // 1. Da PO all'asse verticale
                    elements.push(
                      <line
                        key={`po_ax_${copyIndex}_${k}`}
                        x1={minPoX}
                        y1={originY + R}
                        x2={originX}
                        y2={originY + R}
                        strokeDasharray={dash}
                      />
                    );

                    // 2. Curva compasso o linea 45° nel 4° quadrante
                    if (isCompass) {
                      const d = `M ${originX} ${originY + R} A ${R} ${R} 0 0 0 ${originX + R} ${originY}`;
                      elements.push(
                        <path
                          key={`arc_${copyIndex}_${k}`}
                          d={d}
                          strokeDasharray={dash}
                        />
                      );
                    } else if (is45) {
                      const d = `M ${originX} ${originY + R} L ${originX + R} ${originY}`;
                      elements.push(
                        <path
                          key={`l45_${copyIndex}_${k}`}
                          d={d}
                          strokeDasharray={dash}
                        />
                      );
                    }

                    // 3. Da Linea di Terra a quota PL
                    if (hasPlElevation) {
                      elements.push(
                        <line
                          key={`ax_pl_${copyIndex}_${k}`}
                          x1={originX + R}
                          y1={originY}
                          x2={originX + R}
                          y2={targetPlY}
                          strokeDasharray={dash}
                        />
                      );
                    }
                  });

                  return elements;
                })()}
              </g>
            )}

            {/* 3. Assi di simmetria (se abilitati) */}
            {config.showSymmetryAxes && (
              <g
                stroke="#DC2626"
                strokeWidth={0.22}
                strokeDasharray="4 1.2 0.8 1.2"
                fill="none"
              >
                {projection.polylines
                  .filter((p) => {
                    if (p.visibility !== 'axis') return false;
                    if (p.plane === 'PO' && !config.showPO) return false;
                    if (p.plane === 'PV' && !config.showPV) return false;
                    if (p.plane === 'PL' && !config.showPL) return false;
                    return true;
                  })
                  .map((poly) => {
                    const pts = poly.points
                      .map((pt) => {
                        const s = planeUVToSheetXY(poly.plane, pt, S);
                        const mm = toSheetMm(s.x, s.y);
                        return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                      })
                      .join(' ');
                    return <polyline key={`axis_${copyIndex}_${poly.id}`} points={pts} />;
                  })}
              </g>
            )}

            {/* 4. Linee Nascoste (Dashed) */}
            {config.showHiddenLines && (
              <g
                stroke="#000000"
                strokeWidth={0.32}
                strokeDasharray="2.5 1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              >
                {projection.polylines
                  .filter((p) => {
                    if (p.visibility !== 'hidden') return false;
                    if (p.isSectionCut && !config.showSectionContours) return false;
                    if (p.plane === 'PO' && !config.showPO) return false;
                    if (p.plane === 'PV' && !config.showPV) return false;
                    if (p.plane === 'PL' && !config.showPL) return false;
                    return true;
                  })
                  .map((poly) => {
                    const pts = poly.points
                      .map((pt) => {
                        const s = planeUVToSheetXY(poly.plane, pt, S);
                        const mm = toSheetMm(s.x, s.y);
                        return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                      })
                      .join(' ');
                    return <polyline key={`hid_${copyIndex}_${poly.id}`} points={pts} />;
                  })}
              </g>
            )}

            {/* 5. Spigoli e Contorni Visibili (Continuous Solid Black) */}
            {config.showVisibleEdges && (
              <g
                stroke="#000000"
                strokeWidth={0.55}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              >
                {projection.polylines
                  .filter((p) => {
                    if (p.visibility !== 'visible') return false;
                    if (p.isSectionCut && !config.showSectionContours) return false;
                    if (p.plane === 'PO' && !config.showPO) return false;
                    if (p.plane === 'PV' && !config.showPV) return false;
                    if (p.plane === 'PL' && !config.showPL) return false;
                    return true;
                  })
                  .map((poly) => {
                    const pts = poly.points
                      .map((pt) => {
                        const s = planeUVToSheetXY(poly.plane, pt, S);
                        const mm = toSheetMm(s.x, s.y);
                        return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                      })
                      .join(' ');
                    return <polyline key={`vis_${copyIndex}_${poly.id}`} points={pts} />;
                  })}
              </g>
            )}

            {/* 6. Contorni della Sezione e Tratteggio Tecnico (se presenti nella scena e abilitati) */}
            {config.showSectionContours && projection.sectionResult?.hasIntersection && (
              <g className="exam-section-contours-group">
                {(['PO', 'PV', 'PL'] as const).map((planeId) => {
                  if (planeId === 'PO' && !config.showPO) return null;
                  if (planeId === 'PV' && !config.showPV) return null;
                  if (planeId === 'PL' && !config.showPL) return null;

                  return (
                    <g key={`sec_${copyIndex}_${planeId}`}>
                      {projection.sectionResult!.sections.map((sec, secIdx) => {
                        const rawPts =
                          planeId === 'PO'
                            ? sec.projectedPO
                            : planeId === 'PV'
                            ? sec.projectedPV
                            : sec.projectedPL;
                        if (rawPts.length < 3) return null;

                        const ptsSheet = rawPts.map((p) => {
                          const s = planeUVToSheetXY(planeId, p, S);
                          return toSheetMm(s.x, s.y);
                        });
                        const pointsStr = ptsSheet
                          .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                          .join(' ');

                        const hatchSegs =
                          planeId === 'PO'
                            ? sec.projectedHatchPO
                            : planeId === 'PV'
                            ? sec.projectedHatchPV
                            : sec.projectedHatchPL;

                        return (
                          <g key={`sec_geom_${copyIndex}_${secIdx}_${planeId}`}>
                            {/* Poligono di sezione con contorno marcato */}
                            <polygon
                              points={pointsStr}
                              fill="rgba(0, 0, 0, 0.04)"
                              stroke="#000000"
                              strokeWidth={0.65}
                              strokeLinejoin="round"
                            />
                            {/* Tratteggio tecnico */}
                            {hatchSegs.map((seg, sIdx) => {
                              const s0 = planeUVToSheetXY(planeId, seg.p0, S);
                              const s1 = planeUVToSheetXY(planeId, seg.p1, S);
                              const p0 = toSheetMm(s0.x, s0.y);
                              const p1 = toSheetMm(s1.x, s1.y);
                              return (
                                <line
                                  key={`hatch_${copyIndex}_${sIdx}`}
                                  x1={p0.x}
                                  y1={p0.y}
                                  x2={p1.x}
                                  y2={p1.y}
                                  stroke="#000000"
                                  strokeWidth={0.22}
                                  strokeLinecap="round"
                                />
                              );
                            })}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            )}

            {/* 7. Traccia del Piano di Sezione (estesa alla squadratura interna, senza frecce, con etichette) */}
            {config.showSectionTraces && (() => {
              const secRes = projection.sectionResult;
              if (!secRes) return null;
              const cfg = secRes.config || {
                enabled: true,
                origin: secRes.planeOrigin,
                normal: secRes.planeNormal,
                label: secRes.continuousTrace?.label || 'α',
                rotation: { x: 0, y: 0, z: 0 },
                flipCutSide: false,
                showPlaneHelper: true,
                showHatch: true,
              };
              const sqTrace = computeSquadraturaSectionTrace(cfg, {
                frameX,
                frameY,
                frameWidth,
                frameHeight,
                originX,
                originY,
                quadrantSpanMm,
                triedroSize: S,
              });
              if (!sqTrace) return null;

              return (
                <g className="exam-section-trace">
                  <path
                    d={sqTrace.pathD}
                    stroke="#DC2626"
                    strokeWidth={0.65}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  {sqTrace.labels.map((lbl, idx) => (
                    <g key={`exam_sec_lbl_${copyIndex}_${idx}`}>
                      <rect
                        x={lbl.pt.x - 3.8}
                        y={lbl.pt.y - 2.8}
                        width={7.6}
                        height={5.6}
                        rx={1.0}
                        fill="rgba(255, 255, 255, 0.95)"
                        stroke="#DC2626"
                        strokeWidth={0.25}
                      />
                      <text
                        x={lbl.pt.x}
                        y={lbl.pt.y}
                        fill="#DC2626"
                        fontSize={2.8}
                        fontWeight={700}
                        fontFamily='"Plus Jakarta Sans", sans-serif'
                        textAnchor="middle"
                        dominantBaseline="central"
                        alignmentBaseline="central"
                      >
                        {lbl.text}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })()}

            {/* 8. Vertici geometrici (piccoli nodi circolari) */}
            {config.showVertices && (
              <g fill="#000000" stroke="#FFFFFF" strokeWidth={0.25}>
                {(projection.vertexLabels || [])
                  .filter((vl) => {
                    if (vl.plane === 'PO' && !config.showPO) return false;
                    if (vl.plane === 'PV' && !config.showPV) return false;
                    if (vl.plane === 'PL' && !config.showPL) return false;
                    return true;
                  })
                  .map((vl, vIdx) => {
                    const sPt = planeUVToSheetXY(vl.plane, vl.point, S);
                    const mm = toSheetMm(sPt.x, sPt.y);
                    return (
                      <circle
                        key={`vdot_${copyIndex}_${vIdx}`}
                        cx={mm.x}
                        cy={mm.y}
                        r={0.65}
                      />
                    );
                  })}
              </g>
            )}

            {/* 9. Lettere identificative dei vertici (A', A'', A''') con unione compatti (A'≡B') */}
            {config.showVertexLabels && (() => {
              const letterSize = isCompact ? 2.2 : 2.6;
              const approxCharWidth = letterSize * 0.58;
              const thresholdMm = 0.35;

              interface VLabelItem {
                rawLabel: string;
                plane: string;
                mm: { x: number; y: number };
                solidId: string;
              }

              const items: VLabelItem[] = (projection.vertexLabels || [])
                .filter((vl) => {
                  if (vl.plane === 'PO' && !config.showPO) return false;
                  if (vl.plane === 'PV' && !config.showPV) return false;
                  if (vl.plane === 'PL' && !config.showPL) return false;
                  return true;
                })
                .map((vl) => {
                  const s = planeUVToSheetXY(vl.plane, vl.point, S);
                  return {
                    rawLabel: vl.label,
                    plane: vl.plane,
                    mm: toSheetMm(s.x, s.y),
                    solidId: vl.solidId,
                  };
                });

              // Raggruppamento punti coincidenti e posizionamento anti-collisione
              interface CoincGroup {
                key: string;
                anchor: { x: number; y: number };
                plane: 'PO' | 'PV' | 'PL';
                labels: string[];
              }
              const groups: CoincGroup[] = [];

              for (const it of items) {
                let grp = groups.find(
                  (g) =>
                    g.plane === it.plane &&
                    Math.hypot(g.anchor.x - it.mm.x, g.anchor.y - it.mm.y) <= thresholdMm
                );
                if (!grp) {
                  grp = {
                    key: `grp_${groups.length}`,
                    anchor: { ...it.mm },
                    plane: it.plane as 'PO' | 'PV' | 'PL',
                    labels: [],
                  };
                  groups.push(grp);
                }
                if (!grp.labels.includes(it.rawLabel)) {
                  grp.labels.push(it.rawLabel);
                }
              }

              const placedLabels: {
                key: string;
                labelPos: { x: number; y: number };
                compositeText: string;
              }[] = [];

              (['PO', 'PV', 'PL'] as const).forEach((planeId) => {
                const planeGroups = groups.filter((g) => g.plane === planeId);
                if (planeGroups.length === 0) return;

                const placementItems = planeGroups.map((grp) => {
                  const sorted = grp.labels
                    .slice()
                    .sort((a, b) =>
                      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
                    );
                  const compositeText = sorted.join('≡');
                  return {
                    key: grp.key,
                    plane: planeId,
                    anchorMm: grp.anchor,
                    compositeText,
                    letterSizeMm: letterSize,
                  };
                });

                const obstacles: { x1: number; y1: number; x2: number; y2: number }[] = [];
                for (const poly of projection.polylines) {
                  if (poly.plane !== planeId || poly.points.length < 2) continue;
                  for (let i = 0; i < poly.points.length - 1; i++) {
                    const s0 = planeUVToSheetXY(poly.plane, poly.points[i], S);
                    const s1 = planeUVToSheetXY(poly.plane, poly.points[i + 1], S);
                    const m0 = toSheetMm(s0.x, s0.y);
                    const m1 = toSheetMm(s1.x, s1.y);
                    obstacles.push({ x1: m0.x, y1: m0.y, x2: m1.x, y2: m1.y });
                  }
                }

                const placedInPlane = placeVertexLabelsForPlane(placementItems, obstacles, {
                  safetyMarginMm: 0.75,
                  labelGapMm: 0.8,
                  manualOffsets: settings.manualVertexLabelOffsets,
                });

                placedLabels.push(...placedInPlane);
              });

              return (
                <g
                  fontFamily='"Inter", sans-serif'
                  fontSize={letterSize}
                  fontWeight={600}
                  fill="#000000"
                >
                  {placedLabels.map((pl) => (
                    <text
                      key={`lbl_${copyIndex}_${pl.key}`}
                      x={pl.labelPos.x}
                      y={pl.labelPos.y}
                    >
                      {pl.compositeText}
                    </text>
                  ))}
                </g>
              );
            })()}

            {/* 10. Quote dimensionali (se abilitate) */}
            {config.showDimensions && projection.dimensions && (
              <g
                stroke="#334155"
                strokeWidth={0.2}
                fill="#000000"
                fontFamily='"IBM Plex Mono", monospace'
                fontSize={isCompact ? 1.8 : 2.2}
                fontWeight={500}
                textAnchor="middle"
              >
                {projection.dimensions
                  .filter((dim) => {
                    if (dim.plane === 'PO' && !config.showPO) return false;
                    if (dim.plane === 'PV' && !config.showPV) return false;
                    if (dim.plane === 'PL' && !config.showPL) return false;
                    return true;
                  })
                  .map((dim) => {
                    const s0 = planeUVToSheetXY(dim.plane, dim.p0, S);
                    const s1 = planeUVToSheetXY(dim.plane, dim.p1, S);
                    const p0Mm = toSheetMm(s0.x, s0.y);
                    const p1Mm = toSheetMm(s1.x, s1.y);
                    const offsetMm = (dim.offsetMm / S) * quadrantSpanMm;

                    if (dim.orientation === 'horizontal') {
                      const yDim = dim.plane === 'PO' ? p0Mm.y + offsetMm : p0Mm.y - offsetMm;
                      return (
                        <g key={`dim_${copyIndex}_${dim.id}`}>
                          <line x1={p0Mm.x} y1={p0Mm.y} x2={p0Mm.x} y2={yDim} />
                          <line x1={p1Mm.x} y1={p1Mm.y} x2={p1Mm.x} y2={yDim} />
                          <line x1={p0Mm.x} y1={yDim} x2={p1Mm.x} y2={yDim} />
                          <circle cx={p0Mm.x} cy={yDim} r={0.4} fill="#000000" />
                          <circle cx={p1Mm.x} cy={yDim} r={0.4} fill="#000000" />
                          <text x={(p0Mm.x + p1Mm.x) / 2} y={yDim - 0.8} stroke="none">
                            {dim.label} mm
                          </text>
                        </g>
                      );
                    } else {
                      const xDim = p0Mm.x + offsetMm;
                      const midY = (p0Mm.y + p1Mm.y) / 2;
                      return (
                        <g key={`dim_${copyIndex}_${dim.id}`}>
                          <line x1={p0Mm.x} y1={p0Mm.y} x2={xDim} y2={p0Mm.y} />
                          <line x1={p1Mm.x} y1={p1Mm.y} x2={xDim} y2={p1Mm.y} />
                          <line x1={xDim} y1={p0Mm.y} x2={xDim} y2={p1Mm.y} />
                          <circle cx={xDim} cy={p0Mm.y} r={0.4} fill="#000000" />
                          <circle cx={xDim} cy={p1Mm.y} r={0.4} fill="#000000" />
                          <text
                            x={xDim - 1.0}
                            y={midY}
                            transform={`rotate(-90, ${xDim - 1.0}, ${midY})`}
                            stroke="none"
                          >
                            {dim.label} mm
                          </text>
                        </g>
                      );
                    }
                  })}
              </g>
            )}

            {/* 11. Finestra Vista 3D solida e sezionata (trascinabile liberamente e interattiva) */}
            {config.show3DView && solids.length > 0 && (() => {
              const box = getClamped3DBox(layout);
              const previewData = computeAxonometricPreviewData(
                solids,
                { x: box.x, y: box.y, width: box.width, height: box.height },
                activeSectionConfig,
                {
                  showHiddenLines: config.showHiddenLines,
                  azimuthDeg: activeRotation.azimuthDeg,
                  elevationDeg: activeRotation.elevationDeg,
                  zoom: activeRotation.zoom,
                  panX: activeRotation.panX,
                  panY: activeRotation.panY,
                  printBwOptimized: true,
                }
              );

              if (!previewData) return null;

              const headerH = 3.8;
              const isRotatedOrPanned =
                Math.abs(activeRotation.azimuthDeg - DEFAULT_AXONOMETRIC_AZIMUTH_DEG) > 0.5 ||
                Math.abs(activeRotation.elevationDeg - DEFAULT_AXONOMETRIC_ELEVATION_DEG) > 0.5 ||
                Math.abs(activeRotation.zoom - 1) > 0.02 ||
                Math.abs(activeRotation.panX) > 0.1 ||
                Math.abs(activeRotation.panY) > 0.1;

              return (
                <g className="exam-axonometry-3d-box select-none">
                  {/* Sfondo e cornice della finestra 3D */}
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.width}
                    height={box.height}
                    fill="#FFFFFF"
                    stroke="#475569"
                    strokeWidth={0.35}
                  />

                  {/* Intestazione trascinabile per spostare la finestra 3D */}
                  <g
                    className="exam-3d-window-header"
                    onPointerDown={(e) => handleStart3DBoxDrag(e, layout)}
                    style={{ cursor: interactive3D ? 'grab' : 'default' }}
                  >
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.width}
                      height={headerH}
                      fill="#F1F5F9"
                      stroke="none"
                    />
                    <line
                      x1={box.x}
                      y1={box.y + headerH}
                      x2={box.x + box.width}
                      y2={box.y + headerH}
                      stroke="#94A3B8"
                      strokeWidth={0.25}
                    />
                    <text
                      x={box.x + 2.0}
                      y={box.y + headerH / 2}
                      fontSize={isCompact ? 1.75 : 1.95}
                      fontFamily='"Inter", sans-serif'
                      fontWeight={600}
                      fill="#0F172A"
                      dominantBaseline="central"
                      alignmentBaseline="central"
                    >
                      {isCompact ? 'Vista 3D' : 'Vista 3D · Assonometria'}
                    </text>

                    {/* Controlli rapidi esclusi dall'esportazione PDF/stampa */}
                    {interactive3D && onUpdateConfig && (
                      <g data-export-hide="true" className="no-export">
                        {isRotatedOrPanned && (
                          <g
                            className="cursor-pointer"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateConfig({ view3DRotation: undefined });
                            }}
                          >
                            <title>Ripristina vista assonometrica</title>
                            <rect
                              x={box.x + box.width - 8.2}
                              y={box.y + 0.35}
                              width={3.6}
                              height={3.1}
                              fill="transparent"
                            />
                            <text
                              x={box.x + box.width - 6.4}
                              y={box.y + headerH / 2}
                              fontSize={2.1}
                              fontFamily='"Inter", sans-serif'
                              fontWeight={600}
                              textAnchor="middle"
                              dominantBaseline="central"
                              alignmentBaseline="central"
                              fill="#0284C7"
                            >
                              ↺
                            </text>
                          </g>
                        )}
                        <g
                          className="cursor-pointer"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateConfig({ show3DView: false });
                          }}
                        >
                          <title>Chiudi finestra 3D (mantiene la posizione)</title>
                          <rect
                            x={box.x + box.width - 4.2}
                            y={box.y + 0.35}
                            width={3.8}
                            height={3.1}
                            fill="transparent"
                          />
                          <text
                            x={box.x + box.width - 2.3}
                            y={box.y + headerH / 2}
                            fontSize={2.3}
                            fontFamily='"Inter", sans-serif'
                            fontWeight={600}
                            textAnchor="middle"
                            dominantBaseline="central"
                            alignmentBaseline="central"
                            fill="#475569"
                          >
                            ×
                          </text>
                        </g>
                      </g>
                    )}
                  </g>

                  {/* Maschera di ritaglio univoca per mantenere il modello 3D dentro la finestra */}
                  <defs>
                    <clipPath id={`exam-3d-clip-${copyIndex}`}>
                      <rect
                        x={box.x}
                        y={box.y + headerH}
                        width={box.width}
                        height={Math.max(0, box.height - headerH)}
                      />
                    </clipPath>
                  </defs>

                  {/* Area interattiva del modello 3D (rotazione con trascinamento, pan con Shift/tasto destro, zoom con rotellina) */}
                  <g
                    className="exam-3d-viewport-body"
                    clipPath={`url(#exam-3d-clip-${copyIndex})`}
                    onPointerDown={(e) => handleStart3DModelInteract(e, box.width, box.height)}
                    onWheel={handle3DModelWheel}
                    onContextMenu={(e) => {
                      if (interactive3D) {
                        e.preventDefault();
                        e.stopPropagation();
                      }
                    }}
                    style={{ cursor: interactive3D ? 'move' : 'default' }}
                  >
                    {/* Rettangolo trasparente per catturare i puntatori sull'intera viewport 3D */}
                    <rect
                      x={box.x}
                      y={box.y + headerH}
                      width={box.width}
                      height={Math.max(0, box.height - headerH)}
                      fill="transparent"
                    />

                    {/* Facce dei solidi piene e ombreggiate + superficie di taglio sezione (N-gon) */}
                    <g className="exam-3d-polygons">
                      {previewData.polygons.map((poly, pIdx) => (
                        <polygon
                          key={`e3d_poly_${copyIndex}_${pIdx}`}
                          points={poly.points
                            .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
                            .join(' ')}
                          fill={poly.fill}
                          stroke={poly.fill}
                          strokeWidth={0.08}
                          strokeLinejoin="round"
                        />
                      ))}
                    </g>

                    {/* Spigoli visibili, contorni della sezione e tratteggio tecnico rosso */}
                    <g className="exam-3d-edges" strokeLinecap="round" strokeLinejoin="round">
                      {previewData.edges.map((edge, eIdx) => (
                        <line
                          key={`e3d_edge_${copyIndex}_${eIdx}`}
                          x1={edge.p0.x.toFixed(2)}
                          y1={edge.p0.y.toFixed(2)}
                          x2={edge.p1.x.toFixed(2)}
                          y2={edge.p1.y.toFixed(2)}
                          stroke={edge.color}
                          strokeWidth={edge.width}
                        />
                      ))}
                    </g>

                    {/* Piano di sezione semitrasparente */}
                    {previewData.sectionPlanes && previewData.sectionPlanes.length > 0 && (
                      <g className="exam-3d-section-planes">
                        {previewData.sectionPlanes.map((plane, pIdx) => (
                          <g key={`e3d_plane_${copyIndex}_${pIdx}`}>
                            <polygon
                              points={plane.points
                                .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
                                .join(' ')}
                              fill={plane.fill}
                              stroke={plane.stroke}
                              strokeWidth={plane.strokeWidth}
                              strokeDasharray={plane.strokeDash}
                            />
                            {plane.label && plane.labelPos && (
                              <text
                                x={plane.labelPos.x.toFixed(2)}
                                y={plane.labelPos.y.toFixed(2)}
                                fontSize={2.0}
                                fontFamily='"Plus Jakarta Sans", sans-serif'
                                fontWeight={700}
                                fill={plane.stroke}
                                textAnchor="middle"
                                dominantBaseline="middle"
                                alignmentBaseline="middle"
                              >
                                {plane.label}
                              </text>
                            )}
                          </g>
                        ))}
                      </g>
                    )}

                    {/* Mini assi cartesiani X, Y, Z orientati con il modello */}
                    <g className="exam-3d-axes">
                      {previewData.axes.map((ax, aIdx) => (
                        <React.Fragment key={`e3d_ax_${copyIndex}_${aIdx}`}>
                          <line
                            x1={ax.x1.toFixed(2)}
                            y1={ax.y1.toFixed(2)}
                            x2={ax.x2.toFixed(2)}
                            y2={ax.y2.toFixed(2)}
                            stroke={ax.color}
                            strokeWidth={0.25}
                            strokeLinecap="round"
                          />
                          <text
                            x={(ax.x2 + (ax.x2 - ax.x1) * 0.35).toFixed(2)}
                            y={(ax.y2 + (ax.y2 - ax.y1) * 0.35).toFixed(2)}
                            fontSize={1.7}
                            fontFamily='"Inter", sans-serif'
                            fontWeight={700}
                            fill={ax.color}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            alignmentBaseline="middle"
                          >
                            {ax.label}
                          </text>
                        </React.Fragment>
                      ))}
                    </g>
                  </g>

                  {/* Maniglia di ridimensionamento proporzionale nell'angolo inferiore destro (esclusa da PDF/stampa) */}
                  {interactive3D && onUpdateConfig && (
                    <g
                      data-export-hide="true"
                      className="no-export"
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={(e) => handleStart3DBoxResize(e, layout)}
                    >
                      <rect
                        x={box.x + box.width - 5.5}
                        y={box.y + box.height - 5.5}
                        width={5.5}
                        height={5.5}
                        fill="transparent"
                      />
                      <line
                        x1={box.x + box.width - 4.4}
                        y1={box.y + box.height - 1.1}
                        x2={box.x + box.width - 1.1}
                        y2={box.y + box.height - 4.4}
                        stroke="#64748B"
                        strokeWidth={0.35}
                        strokeLinecap="round"
                      />
                      <line
                        x1={box.x + box.width - 2.6}
                        y1={box.y + box.height - 1.1}
                        x2={box.x + box.width - 1.1}
                        y2={box.y + box.height - 2.6}
                        stroke="#64748B"
                        strokeWidth={0.35}
                        strokeLinecap="round"
                      />
                    </g>
                  )}
                </g>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
};
