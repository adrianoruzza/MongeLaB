import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Download,
  FileCode2,
  GraduationCap,
  Grid,
  LayoutTemplate,
  Maximize,
  Maximize2,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Type,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import {
  DrawingViewTransform,
  OrthographicProjectionResult,
  ProjectionRenderSettings,
  SectionPlaneConfig,
  SolidInstance,
  getSheetFormatSpec,
} from '../types/geometry';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import { ExamWorksheetSVG } from './ExamWorksheetSVG';
import {
  computeEssentialTitleBlockLayout,
  exportOrthographicPNG,
  exportOrthographicSVG,
  getSheetPalette,
} from '../engine/exporter';
import { computeAxonometricPreviewData } from '../engine/axonometricPreview';
import { planeUVToSheetXY } from '../engine/triedro';
import {
  HiddenLinesIcon,
  ConstructionLinesIcon,
  CompassArcsIcon,
  Line45Icon,
} from './TechnicalIcons2D';
import {
  computeSquadraturaSectionTrace,
  computeTrueSectionShape,
  computeTrueSectionTriedroBounds,
  type TrueSectionTriedroBounds,
} from '../engine/sectionEngine';
import {
  collectAllPlaneObstacles,
  placeVertexLabelsForPlane,
  estimateTextWidthMm,
  type VertexLabelPlacementItem,
  type LineSegment2D,
} from '../engine/labelPlacement';
import { AuthorSignature } from './AuthorSignature';

interface OrthographicCanvas2DProps {
  projection: OrthographicProjectionResult;
  settings: ProjectionRenderSettings;
  onUpdateSettings: (patch: Partial<ProjectionRenderSettings>) => void;
  selectedSolidId: string | null;
  onSelectSolid: (id: string | null) => void;
  solids: SolidInstance[];
  compactMode?: boolean;
  hideInnerToolbar?: boolean;
  onToggleCustomization?: () => void;
  isCustomizationOpen?: boolean;
  examConfig?: ExamWorksheetConfig;
  onOpenExamModal?: () => void;
  onDeactivateExam?: () => void;
  sectionConfig?: SectionPlaneConfig | null;
  isZoomVistaMode?: boolean;
  onCloseZoomVistaMode?: () => void;
}

export const OrthographicCanvas2D: React.FC<OrthographicCanvas2DProps> = ({
  projection,
  settings,
  onUpdateSettings,
  selectedSolidId,
  onSelectSolid,
  solids,
  compactMode = false,
  hideInnerToolbar = false,
  onToggleCustomization,
  isCustomizationOpen = false,
  examConfig,
  onOpenExamModal,
  onDeactivateExam,
  sectionConfig,
  isZoomVistaMode = false,
  onCloseZoomVistaMode,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
  }>({
    width: 0,
    height: 0,
  });

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef<number>(1);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const isInteractingRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredVertexLabel, setHoveredVertexLabel] = useState<string | null>(
    null
  );

  // Mantieni zoomRef e panRef costantemente sincronizzati con lo stato
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  // Stato temporaneo per la modalità «Zoom vista» (Requisiti 1, 2, 3)
  const [draftTransform, setDraftTransform] = useState<DrawingViewTransform>(() => {
    return settings.drawingViewTransform ?? { zoom: 1.0, panX: 0, panY: 0 };
  });
  const initialTransformRef = useRef<DrawingViewTransform>(
    settings.drawingViewTransform ?? { zoom: 1.0, panX: 0, panY: 0 }
  );
  const isDrawingPanningRef = useRef(false);
  const drawingPanStartRef = useRef<{
    sheetX: number;
    sheetY: number;
    initPanX: number;
    initPanY: number;
  }>({ sheetX: 0, sheetY: 0, initPanX: 0, initPanY: 0 });

  useEffect(() => {
    if (isZoomVistaMode) {
      const cur = settings.drawingViewTransform ?? { zoom: 1.0, panX: 0, panY: 0 };
      setDraftTransform(cur);
      initialTransformRef.current = cur;
    }
  }, [isZoomVistaMode, settings.drawingViewTransform]);

  const handleSaveZoomVista = () => {
    onUpdateSettings({
      drawingViewTransform: { ...draftTransform },
    });
    if (onCloseZoomVistaMode) {
      onCloseZoomVistaMode();
    }
  };

  const handleCancelZoomVista = () => {
    setDraftTransform(initialTransformRef.current);
    if (onCloseZoomVistaMode) {
      onCloseZoomVistaMode();
    }
  };

  const palette = getSheetPalette(settings.visualStyle);
  const S = projection.triedroSize;
  const fs = settings.fontSizeScale ?? 1.0;

  const isExamActive = Boolean(examConfig?.isActive);

  // Real physical ISO 216 paper dimensions in millimeters
  const sheetSpec = useMemo(() => {
    return getSheetFormatSpec(settings.sheetFormat ?? 'A4_landscape');
  }, [settings.sheetFormat]);

  const widthMm = isExamActive ? 210 : sheetSpec.widthMm;
  const heightMm = isExamActive ? 297 : sheetSpec.heightMm;
  const marginMm = isExamActive ? 10 : sheetSpec.marginMm;
  const cartiglioHeightMm = sheetSpec.cartiglioHeightMm;

  // Monitora dinamicamente le dimensioni dell'area disponibile del viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setViewportSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };

    updateSize();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setViewportSize({
            width: Math.round(width),
            height: Math.round(height),
          });
        }
      }
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Calcolo dinamico dello zoom standard per l'intero foglio bianco:
  // adatta con rigore sia la larghezza sia l'altezza all'area visibile del contenitore,
  // garantendo che TUTTI e 4 i bordi esterni del foglio, i margini e l'ombra
  // siano perfettamente visibili e inquadrati con un respiro perimetrale chiaro (Requisito 2).
  const optimalSheetSize = useMemo(() => {
    const vw = viewportSize.width;
    const vh = viewportSize.height;
    const sheetAspect = widthMm / heightMm;

    if (vw <= 0 || vh <= 0) {
      return { width: 840, height: Math.round(840 / sheetAspect) };
    }

    // Margine visivo perimetrale adeguato per rendere sempre riconoscibile il contorno completo
    const padX = vw < 640 ? 20 : 36;
    const padY = vh < 500 ? 16 : 32;
    const availW = Math.max(160, vw - padX * 2);
    const availH = Math.max(160, vh - padY * 2);

    // Scala uniforme rigorosa che garantisce la visibilità simultanea di larghezza e altezza
    const scaleByW = (availW * 0.94) / widthMm;
    const scaleByH = (availH * 0.94) / heightMm;
    const uniformScale = Math.min(scaleByW, scaleByH);

    const sheetW = Math.round(widthMm * uniformScale);
    const sheetH = Math.round(heightMm * uniformScale);

    return {
      width: sheetW,
      height: sheetH,
    };
  }, [viewportSize.width, viewportSize.height, widthMm, heightMm]);

  const frameX = marginMm;
  const frameY = marginMm;
  const frameWidth = widthMm - 2 * marginMm;
  const frameHeight = heightMm - 2 * marginMm;

  // Title Block (Cartiglio essenziale compatto, altezza max 1 cm / 10 mm con a capo automatico del titolo)
  const cartiglioPos = settings.cartiglioPosition ?? 'bottom_right';

  const tbLayout = useMemo(() => {
    return computeEssentialTitleBlockLayout(
      settings.sheetTitle ?? '',
      settings.studentName ?? '',
      frameWidth
    );
  }, [settings.sheetTitle, settings.studentName, frameWidth]);

  const hasCartiglioContent = tbLayout.hasContent;
  const cartiglioHeight =
    settings.showTitleBlock && hasCartiglioContent ? tbLayout.height : 0;
  const cartiglioWidth = tbLayout.width;

  // Posizionamento aderente all'angolo inferiore destro (standard tecnico) o superiore
  let cartiglioX = frameX + frameWidth - cartiglioWidth;
  let cartiglioY = frameY + frameHeight - cartiglioHeight;
  if (cartiglioPos === 'top') {
    cartiglioY = frameY;
  }

  // Calcolo dinamico dell'ingombro reale della composizione dei solidi nel triedro 3D (coordinate non scalate)
  const compositionBounds = useMemo(() => {
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    let count = 0;

    for (const poly of projection.polylines) {
      if (poly.points.length === 0) continue;
      for (const pt of poly.points) {
        const s = planeUVToSheetXY(poly.plane, pt, S);
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minY = Math.min(minY, s.y);
        maxY = Math.max(maxY, s.y);
        count++;
      }
    }

    // Includi i punti e i raggi di ribaltamento (aggetto Y in PO proiettato nel 4° quadrante in basso a destra)
    for (const corr of projection.correspondences) {
      const aggetto = Math.abs(corr.po.y);
      maxX = Math.max(maxX, aggetto);
      minY = Math.min(minY, -aggetto);
      count++;
    }

    // Includi l'ingombro delle quote dimensionali se visualizzate
    if (settings.showDimensions && projection.dimensions) {
      for (const dim of projection.dimensions) {
        const s0 = planeUVToSheetXY(dim.plane, dim.p0, S);
        const s1 = planeUVToSheetXY(dim.plane, dim.p1, S);
        const pad = Math.abs(dim.offsetMm) + 8;
        minX = Math.min(minX, Math.min(s0.x, s1.x) - pad);
        maxX = Math.max(maxX, Math.max(s0.x, s1.x) + pad);
        minY = Math.min(minY, Math.min(s0.y, s1.y) - pad);
        maxY = Math.max(maxY, Math.max(s0.y, s1.y) + pad);
      }
    }

    // Includi dinamicamente l'ingombro completo della Vera Forma della Sezione (Requisiti 1 e 2)
    let trueSectionBounds: TrueSectionTriedroBounds | null = null;
    if (settings.showTrueSectionShape && projection.sectionResult?.hasIntersection) {
      trueSectionBounds = computeTrueSectionTriedroBounds(projection, S);
      if (trueSectionBounds) {
        minX = Math.min(minX, trueSectionBounds.minX);
        maxX = Math.max(maxX, trueSectionBounds.maxX);
        minY = Math.min(minY, trueSectionBounds.minY);
        maxY = Math.max(maxY, trueSectionBounds.maxY);
        count++;
      }
    }

    return {
      hasGeometry: count > 0,
      leftExtent: Math.abs(minX), // estensione massima verso sinistra (PV, PO e Vera Forma)
      rightExtent: maxX,          // estensione massima verso destra (PL, ribaltamento)
      upExtent: maxY,             // estensione massima verso l'alto (PV, PL e Vera Forma)
      downExtent: Math.abs(minY), // estensione massima verso il basso (PO, ribaltamento)
      trueSectionBounds,
    };
  }, [projection, S, settings.showDimensions, settings.showTrueSectionShape]);

  // Calcolo dinamico dell'Origine di Monge e dimensionamento ottimizzato dei solidi sul foglio
  const { originX, originY, quadrantSpanMm, visualQuadrantBoxMm } = useMemo(() => {
    let ox = sheetSpec.originX;
    let oy = sheetSpec.originY;

    // Margine di sicurezza interno dai bordi squadrati del foglio (in millimetri)
    const safetyPadX = 8;
    const safetyPadY = 8;

    let topLimit = marginMm + safetyPadY;
    let bottomLimit = heightMm - marginMm - safetyPadY;

    if (settings.showTitleBlock) {
      if (cartiglioPos === 'top') {
        topLimit = marginMm + cartiglioHeight + safetyPadY;
        bottomLimit = heightMm - marginMm - safetyPadY;
        oy = (topLimit + bottomLimit) / 2;
      } else if (cartiglioPos === 'bottom') {
        topLimit = marginMm + safetyPadY;
        bottomLimit = cartiglioY - safetyPadY;
        oy = (topLimit + bottomLimit) / 2;
      } else if (cartiglioPos === 'bottom_right') {
        topLimit = marginMm + safetyPadY;
        bottomLimit = heightMm - marginMm - safetyPadY;
        oy = (topLimit + bottomLimit) / 2;
      }
    } else {
      topLimit = marginMm + safetyPadY;
      bottomLimit = heightMm - marginMm - safetyPadY;
      oy = heightMm / 2;
    }

    const leftBorder = marginMm + safetyPadX;
    const rightBorder = widthMm - marginMm - safetyPadX;
    const totalAvailW = Math.max(40, rightBorder - leftBorder);

    const isTrueSectionActive = Boolean(
      settings.showTrueSectionShape && projection.sectionResult?.hasIntersection
    );

    // Spostamento dinamico della linea di separazione PV–PL verso destra (Requisito 1):
    // Quando la funzione «Vera forma della sezione» è attiva, calcola lo spostamento
    // in funzione dell'ingombro effettivo della costruzione per garantire spazio sufficiente
    // a sinistra (PV e PO) per figura ribaltata, archi e linee di richiamo.
    if (isTrueSectionActive && compositionBounds.hasGeometry) {
      const { leftExtent, rightExtent } = compositionBounds;
      const padTriedro = 6;
      const effLeft = leftExtent > 0 ? leftExtent + padTriedro : 1;
      const effRight = rightExtent > 0 ? rightExtent + padTriedro : 1;

      // Ripartizione proporzionale dello spazio orizzontale in base agli ingombri effettivi
      if (effLeft > effRight) {
        const ratioLeft = effLeft / (effLeft + effRight);
        const idealOx = leftBorder + ratioLeft * totalAvailW;

        // Rispetto dei limiti: garantisce spazio sufficiente al Piano Laterale a destra
        // e non comprime eccessivamente il PL né interferisce con il cartiglio
        const minRightSpace = Math.max(
          38,
          Math.min(rightBorder - sheetSpec.originX, (effRight / (effLeft + effRight)) * totalAvailW)
        );
        const maxOx = rightBorder - minRightSpace;

        // Sposta verso destra con valore calcolato dinamicamente, sempre >= standard
        ox = Math.min(maxOx, Math.max(sheetSpec.originX, idealOx));
      }
    } else {
      // Reversibilità rigorosa (Requisito 4): se disattivata, torna esattamente alla posizione standard
      ox = sheetSpec.originX;
    }

    // Distanze utili disponibili nei quattro quadranti a partire dall'Origine di Monge
    const availLeft = Math.max(20, ox - leftBorder);
    const availRight = Math.max(20, rightBorder - ox);
    const availUp = Math.max(20, oy - topLimit);
    const availDown = Math.max(20, bottomLimit - oy);

    const maxHalfHeight = Math.min(availUp, availDown);

    // Dimensione base incrementata per sfruttare pienamente il foglio A4
    const baseSpan = Math.min(sheetSpec.quadrantSpanMm, maxHalfHeight * 0.96);

    let calculatedSpan = baseSpan;

    // Calcolo automatico della scala in funzione dell'ingombro reale della composizione:
    // massimizza l'occupazione dell'area utile garantendo che NESSUN solido o annotazione
    // esca dai limiti del foglio o dal cartiglio.
    if (compositionBounds.hasGeometry) {
      const { leftExtent, rightExtent, upExtent, downExtent } = compositionBounds;

      // Margine di respiro per lettere dei vertici, quote e spessore linee
      const padTriedro = 6;
      const effLeft = leftExtent > 0 ? leftExtent + padTriedro : 1;
      const effRight = rightExtent > 0 ? rightExtent + padTriedro : 1;
      const effUp = upExtent > 0 ? upExtent + padTriedro : 1;
      const effDown = downExtent > 0 ? downExtent + padTriedro : 1;

      // Fattore di scala massimo sicuro per ciascuna direzione
      const maxScaleLeft = availLeft / effLeft;
      const maxScaleRight = availRight / effRight;
      const maxScaleUp = availUp / effUp;
      const maxScaleDown = availDown / effDown;

      // Scala uniforme 1:1 rigorosa senza alcuna deformazione geometrica
      const maxSafeScale = Math.min(maxScaleLeft, maxScaleRight, maxScaleUp, maxScaleDown);
      const targetDynamicSpan = maxSafeScale * S * 0.92;

      // Limite superiore rigoroso: garantisce che nessuna linea o arco oltrepassi il bordo squadratura
      const upperLimitSpan = maxSafeScale * S * 0.95;
      calculatedSpan = Math.min(
        upperLimitSpan,
        Math.max(baseSpan * 0.65, Math.min(targetDynamicSpan, baseSpan * 1.30))
      );
    }

    // Il riquadro visivo della griglia del triedro viene adattato all'area utile del foglio
    const visualBox = Math.min(
      Math.max(calculatedSpan, baseSpan),
      Math.min(availLeft, availRight, maxHalfHeight) * 0.98
    );

    return {
      originX: ox,
      originY: oy,
      quadrantSpanMm: calculatedSpan,
      visualQuadrantBoxMm: visualBox,
    };
  }, [
    sheetSpec,
    settings.showTitleBlock,
    settings.showDimensions,
    settings.showTrueSectionShape,
    projection.sectionResult,
    cartiglioPos,
    cartiglioHeight,
    cartiglioY,
    marginMm,
    heightMm,
    widthMm,
    compositionBounds,
    S,
  ]);

  // Inquadratura complessiva della tavola: combina zoom e pan della modalità «Zoom vista» o salvati
  const effectiveTransform = isZoomVistaMode
    ? draftTransform
    : (settings.drawingViewTransform ?? { zoom: 1.0, panX: 0, panY: 0 });
  const effectiveZoom = effectiveTransform.zoom;
  const effectivePanX = effectiveTransform.panX;
  const effectivePanY = effectiveTransform.panY;

  const effectiveOriginX = originX + effectivePanX;
  const effectiveOriginY = originY + effectivePanY;
  const effectiveQuadrantSpanMm = quadrantSpanMm * effectiveZoom;
  const effectiveVisualQuadrantBoxMm = visualQuadrantBoxMm * effectiveZoom;

  // Real millimeter coordinates mapping function
  const toSheetMm = (triedroX: number, triedroY: number) => {
    return {
      x: effectiveOriginX + (triedroX / S) * effectiveQuadrantSpanMm,
      y: effectiveOriginY - (triedroY / S) * effectiveQuadrantSpanMm,
    };
  };

  // Traccia del piano di sezione estesa rigorosamente alla squadratura interna (Requisito 1.1, 1.2, 1.3)
  const squadraturaTrace = useMemo(() => {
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
    return computeSquadraturaSectionTrace(cfg, {
      frameX,
      frameY,
      frameWidth,
      frameHeight,
      originX: effectiveOriginX,
      originY: effectiveOriginY,
      quadrantSpanMm: effectiveQuadrantSpanMm,
      triedroSize: S,
    });
  }, [
    projection.sectionResult,
    frameX,
    frameY,
    frameWidth,
    frameHeight,
    effectiveOriginX,
    effectiveOriginY,
    effectiveQuadrantSpanMm,
    S,
  ]);

  // Vera Forma della Sezione (Ribaltamento geometrico 3D del piano secante in vera grandezza)
  const trueSectionResult = useMemo(() => {
    if (!settings.showTrueSectionShape || !projection.sectionResult?.hasIntersection) {
      return null;
    }
    return computeTrueSectionShape(
      projection,
      {
        frameX,
        frameY,
        frameWidth,
        frameHeight,
        originX: effectiveOriginX,
        originY: effectiveOriginY,
        quadrantSpanMm: effectiveQuadrantSpanMm,
        triedroSize: S,
      },
      settings,
      solids
    );
  }, [
    settings.showTrueSectionShape,
    settings.trueSectionRebateDirection,
    settings.hatchLineWidth,
    settings.showCompassArcs,
    projection,
    frameX,
    frameY,
    frameWidth,
    frameHeight,
    effectiveOriginX,
    effectiveOriginY,
    effectiveQuadrantSpanMm,
    S,
    solids,
  ]);

  // Convert correspondences to real mm construction lines with exact endpoints stopping at vertices
  const constructionElements = useMemo(() => {
    // 1. Raccogli e raggruppa le corrispondenze per calcolo geometrico esatto
    interface VertexPoint {
      solidId: string;
      vertexBase: string;
      pvX: number;
      pvY: number;
      poX: number;
      poY: number;
      plX: number;
      plY: number;
      aggettoMm: number;
      worldZ: number;
      isApex: boolean;
    }

    const points: VertexPoint[] = [];

    for (let cIdx = 0; cIdx < projection.correspondences.length; cIdx++) {
      const corr = projection.correspondences[cIdx];
      const pvPt = planeUVToSheetXY('PV', corr.pv, S);
      const poPt = planeUVToSheetXY('PO', corr.po, S);
      const plPt = planeUVToSheetXY('PL', corr.pl, S);

      const pvMm = toSheetMm(pvPt.x, pvPt.y);
      const poMm = toSheetMm(poPt.x, poPt.y);
      const plMm = toSheetMm(plPt.x, plPt.y);

      const aggettoMm = (Math.abs(corr.po.y) / S) * effectiveQuadrantSpanMm;

      points.push({
        solidId: corr.solidId,
        vertexBase: (corr.vertexLabel || '').replace(/'+/g, ''),
        pvX: pvMm.x,
        pvY: pvMm.y,
        poX: poMm.x,
        poY: poMm.y,
        plX: plMm.x,
        plY: plMm.y,
        aggettoMm,
        worldZ: corr.worldPoint.z,
        isApex: corr.isApex === true,
      });
    }

    // A. Linee verticali tra PV e PO:
    // Per ogni colonna X, parte ESATTAMENTE dal vertice più alto su PV e termina ESATTAMENTE nel vertice più basso su PO
    const colGroups = new Map<string, VertexPoint[]>();
    for (const pt of points) {
      const colKey = pt.pvX.toFixed(1);
      if (!colGroups.has(colKey)) {
        colGroups.set(colKey, []);
      }
      colGroups.get(colKey)!.push(pt);
    }

    const verticalLines: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    colGroups.forEach((pts, colKey) => {
      // In SVG: Y minore = più in alto (su PV)
      const minY = Math.min(...pts.map((p) => p.pvY));
      // In SVG: Y maggiore = più in basso (su PO)
      const maxY = Math.max(...pts.map((p) => p.poY));
      const colX = pts[0].pvX;

      // La linea collega il punto PV più alto al punto PO più profondo
      if (maxY > minY + 0.5) {
        verticalLines.push({
          key: `vert_${colKey}`,
          x1: colX,
          y1: minY,
          x2: colX,
          y2: maxY,
          solidId: pts[0].solidId,
          vertexBases: pts.map((p) => p.vertexBase).filter(Boolean),
          isApex: pts.some((p) => p.isApex),
        });
      }
    });

    // B. Linee orizzontali tra PV e PL:
    // Per ogni quota Z > 0.4 mm sopra la Linea di Terra, collega dal punto più a sinistra in PV fino al punto più a destra in PL
    const rowGroups = new Map<string, VertexPoint[]>();
    for (const pt of points) {
      // Solo per quote visibili sopra la linea di terra (originY)
      if (pt.pvY < originY - 0.4) {
        const rowKey = pt.pvY.toFixed(1);
        if (!rowGroups.has(rowKey)) {
          rowGroups.set(rowKey, []);
        }
        rowGroups.get(rowKey)!.push(pt);
      }
    }

    const horizontalLines: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    rowGroups.forEach((pts, rowKey) => {
      const minX = Math.min(...pts.map((p) => p.pvX));
      const maxX = Math.max(...pts.map((p) => p.plX));
      const rowY = pts[0].pvY;

      if (maxX > minX + 0.5) {
        horizontalLines.push({
          key: `horiz_${rowKey}`,
          x1: minX,
          y1: rowY,
          x2: maxX,
          y2: rowY,
          solidId: pts[0].solidId,
          vertexBases: pts.map((p) => p.vertexBase).filter(Boolean),
          isApex: pts.some((p) => p.isApex),
        });
      }
    });

    // C. Percorsi di ribaltamento (PO -> ribaltamento 4° quadrante -> PL):
    // Per ciascun aggetto R, parte dal vertice più a sinistra in PO, curva col compasso (o 45°)
    // e termina ESATTAMENTE alla quota del vertice corrispondente in PL (o sulla LT se quota=0)
    const depthGroups = new Map<string, VertexPoint[]>();
    for (const pt of points) {
      if (pt.aggettoMm > 0.4) {
        const dKey = pt.aggettoMm.toFixed(1);
        if (!depthGroups.has(dKey)) {
          depthGroups.set(dKey, []);
        }
        depthGroups.get(dKey)!.push(pt);
      }
    }

    const poToAxisLines: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    const axisToPlLines: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    const compassArcs: {
      key: string;
      d: string;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    const mitre45Lines: {
      key: string;
      d: string;
      solidId: string;
      vertexBases: string[];
      isApex: boolean;
    }[] = [];

    depthGroups.forEach((pts, dKey) => {
      const R = pts[0].aggettoMm;
      // Vertice più a sinistra su PO
      const startX = Math.min(...pts.map((p) => p.poX));
      // Quota più alta su PL (minY in coordinate SVG, più in alto)
      const targetPlY = Math.min(...pts.map((p) => p.plY));
      const hasElevationInPL = targetPlY < effectiveOriginY - 0.4;
      const solidId = pts[0].solidId;
      const vertexBases = pts.map((p) => p.vertexBase).filter(Boolean);
      const isApex = pts.some((p) => p.isApex);

      // Linea orizzontale in PO dal vertice all'asse verticale
      poToAxisLines.push({
        key: `po_axis_${dKey}`,
        x1: startX,
        y1: effectiveOriginY + R,
        x2: effectiveOriginX,
        y2: effectiveOriginY + R,
        solidId,
        vertexBases,
        isApex,
      });

      // Linea verticale in PL dall'asse orizzontale alla quota del vertice
      if (hasElevationInPL) {
        axisToPlLines.push({
          key: `axis_pl_${dKey}`,
          x1: effectiveOriginX + R,
          y1: effectiveOriginY,
          x2: effectiveOriginX + R,
          y2: targetPlY,
          solidId,
          vertexBases,
          isApex,
        });
      }

      // Arco circolare nel 4° quadrante (Piano di Ribaltamento)
      compassArcs.push({
        key: `arc_${dKey}`,
        d: `M ${effectiveOriginX.toFixed(2)} ${(effectiveOriginY + R).toFixed(2)} A ${R.toFixed(2)} ${R.toFixed(2)} 0 0 0 ${(effectiveOriginX + R).toFixed(2)} ${effectiveOriginY.toFixed(2)}`,
        solidId,
        vertexBases,
        isApex,
      });

      // Raggi di proiezione a 45° nel 4° quadrante (Piano di Ribaltamento):
      // Direzione calcolata a partire dal versore della retta di separazione verticale tra PO e Piano di Ribaltamento.
      // Versore lungo l'asse di separazione verso l'origine O: v_ref = (0, -1).
      // Vettore direttore ruotato di 45° verso il piano di ribaltamento: d = (√2/2, -√2/2).
      // Angolo rigorosamente costante di 45.0° rispetto sia alla retta di separazione verticale che alla Linea di Terra.
      // La retta si estende direttamente da (effectiveOriginX, effectiveOriginY + R) a (effectiveOriginX + R, effectiveOriginY) senza cambi di direzione.
      mitre45Lines.push({
        key: `mitre_${dKey}`,
        d: `M ${effectiveOriginX.toFixed(2)} ${(effectiveOriginY + R).toFixed(2)} L ${(effectiveOriginX + R).toFixed(2)} ${effectiveOriginY.toFixed(2)}`,
        solidId,
        vertexBases,
        isApex,
      });
    });

    let maxAggettoMm = 0;
    depthGroups.forEach((pts) => {
      maxAggettoMm = Math.max(maxAggettoMm, pts[0].aggettoMm);
    });

    return {
      verticalLines,
      horizontalLines,
      poToAxisLines,
      axisToPlLines,
      compassArcs,
      mitre45Lines,
      maxAggettoMm,
    };
  }, [projection, S, effectiveOriginX, effectiveOriginY, effectiveQuadrantSpanMm]);

  // Linee di proiezione e costruzione geometrica della sezione (Requisito 2)
  const sectionConstructionElements = useMemo(() => {
    const secResult = projection.sectionResult;
    const isSectionConstOn =
      settings.showConstructionLines !== false &&
      settings.showSectionConstructionLines !== false;

    if (
      !isSectionConstOn ||
      !secResult?.hasIntersection ||
      !secResult.sectionCorrespondences ||
      secResult.sectionCorrespondences.length === 0
    ) {
      return null;
    }

    interface SecPoint {
      label: string;
      pvX: number;
      pvY: number;
      poX: number;
      poY: number;
      plX: number;
      plY: number;
      aggettoMm: number;
      worldZ: number;
    }

    const points: SecPoint[] = [];

    for (const corr of secResult.sectionCorrespondences) {
      const pvPt = planeUVToSheetXY('PV', corr.pv, S);
      const poPt = planeUVToSheetXY('PO', corr.po, S);
      const plPt = planeUVToSheetXY('PL', corr.pl, S);

      const pvMm = toSheetMm(pvPt.x, pvPt.y);
      const poMm = toSheetMm(poPt.x, poPt.y);
      const plMm = toSheetMm(plPt.x, plPt.y);
      const aggettoMm = (Math.abs(corr.po.y) / S) * effectiveQuadrantSpanMm;

      points.push({
        label: corr.vertexLabel || '',
        pvX: pvMm.x,
        pvY: pvMm.y,
        poX: poMm.x,
        poY: poMm.y,
        plX: plMm.x,
        plY: plMm.y,
        aggettoMm,
        worldZ: corr.worldPoint.z,
      });
    }

    // A. Linee verticali tra PV e PO per i vertici di sezione
    const colGroups = new Map<string, SecPoint[]>();
    for (const pt of points) {
      const colKey = pt.pvX.toFixed(1);
      if (!colGroups.has(colKey)) colGroups.set(colKey, []);
      colGroups.get(colKey)!.push(pt);
    }

    const verticalLines: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    colGroups.forEach((pts, colKey) => {
      const minY = Math.min(...pts.map((p) => p.pvY));
      const maxY = Math.max(...pts.map((p) => p.poY));
      const colX = pts[0].pvX;
      if (maxY > minY + 0.5) {
        verticalLines.push({
          key: `sec_vl_${colKey}`,
          x1: colX,
          y1: minY,
          x2: colX,
          y2: maxY,
        });
      }
    });

    // B. Linee orizzontali tra PV e PL per i vertici di sezione
    const rowGroups = new Map<string, SecPoint[]>();
    for (const pt of points) {
      if (pt.pvY < effectiveOriginY - 0.4) {
        const rowKey = pt.pvY.toFixed(1);
        if (!rowGroups.has(rowKey)) rowGroups.set(rowKey, []);
        rowGroups.get(rowKey)!.push(pt);
      }
    }

    const horizontalLines: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    rowGroups.forEach((pts, rowKey) => {
      const minX = Math.min(...pts.map((p) => p.pvX));
      const maxX = Math.max(...pts.map((p) => p.plX));
      const rowY = pts[0].pvY;
      if (maxX > minX + 0.5) {
        horizontalLines.push({
          key: `sec_hl_${rowKey}`,
          x1: minX,
          y1: rowY,
          x2: maxX,
          y2: rowY,
        });
      }
    });

    // C. Ribaltamento dei vertici di sezione nel 4° quadrante (PO -> asse -> arco/45° -> PL)
    const depthGroups = new Map<string, SecPoint[]>();
    for (const pt of points) {
      if (pt.aggettoMm > 0.4) {
        const dKey = pt.aggettoMm.toFixed(1);
        if (!depthGroups.has(dKey)) depthGroups.set(dKey, []);
        depthGroups.get(dKey)!.push(pt);
      }
    }

    const poToAxisLines: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    const axisToPlLines: { key: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    const compassArcs: { key: string; d: string }[] = [];
    const mitre45Lines: { key: string; d: string }[] = [];

    depthGroups.forEach((pts, dKey) => {
      const R = pts[0].aggettoMm;
      const startX = Math.min(...pts.map((p) => p.poX));
      const targetPlY = Math.min(...pts.map((p) => p.plY));
      const hasElevationInPL = targetPlY < effectiveOriginY - 0.4;

      poToAxisLines.push({
        key: `sec_po_ax_${dKey}`,
        x1: startX,
        y1: effectiveOriginY + R,
        x2: effectiveOriginX,
        y2: effectiveOriginY + R,
      });

      if (hasElevationInPL) {
        axisToPlLines.push({
          key: `sec_ax_pl_${dKey}`,
          x1: effectiveOriginX + R,
          y1: effectiveOriginY,
          x2: effectiveOriginX + R,
          y2: targetPlY,
        });
      }

      compassArcs.push({
        key: `sec_arc_${dKey}`,
        d: `M ${effectiveOriginX.toFixed(2)} ${(effectiveOriginY + R).toFixed(2)} A ${R.toFixed(2)} ${R.toFixed(2)} 0 0 0 ${(effectiveOriginX + R).toFixed(2)} ${effectiveOriginY.toFixed(2)}`,
      });

      mitre45Lines.push({
        key: `sec_mitre_${dKey}`,
        d: `M ${effectiveOriginX.toFixed(2)} ${(effectiveOriginY + R).toFixed(2)} L ${(effectiveOriginX + R).toFixed(2)} ${effectiveOriginY.toFixed(2)}`,
      });
    });

    return {
      points,
      verticalLines,
      horizontalLines,
      poToAxisLines,
      axisToPlLines,
      compassArcs,
      mitre45Lines,
    };
  }, [
    projection.sectionResult,
    settings.showConstructionLines,
    settings.showSectionConstructionLines,
    S,
    effectiveOriginX,
    effectiveOriginY,
    effectiveQuadrantSpanMm,
  ]);

  // Posizionamento intelligente privo di collisioni per le lettere dei vertici della Vera Forma della Sezione (Requisiti 1, 2, 3)
  const trueSectionLabelsMap = useMemo(() => {
    if (
      !settings.showTrueSectionShape ||
      !trueSectionResult ||
      !trueSectionResult.hasTrueShape ||
      !settings.showVertexLabels
    ) {
      return new Map<string, { x: number; y: number }>();
    }

    const letterHeight = settings.vertexTypography?.fontSizeMm ?? 2.5;
    const letterSize = letterHeight * fs;

    // 1. Elementi di posizionamento per ciascun vertice di ciascun poligono della vera forma
    const placementItems: VertexLabelPlacementItem[] = [];
    for (const poly of trueSectionResult.polygons) {
      for (const v of poly.vertices) {
        placementItems.push({
          key: v.id,
          plane: 'PV',
          anchorMm: { x: v.sheetMm.x, y: v.sheetMm.y },
          compositeText: v.label,
          letterSizeMm: letterSize,
        });
      }
    }

    if (placementItems.length === 0) {
      return new Map<string, { x: number; y: number }>();
    }

    // 2. Raccoglie tutti gli ostacoli geometrici del PV e della tavola
    const obstacles: LineSegment2D[] = collectAllPlaneObstacles({
      plane: 'PV',
      polylines: projection.polylines,
      projection,
      constructionElements,
      sectionConstructionElements,
      squadraturaTrace,
      trueSectionResult,
      originX: effectiveOriginX,
      originY: effectiveOriginY,
      frameX,
      frameY,
      frameWidth,
      frameHeight,
      triedroSize: S,
      toSheetMm,
      planeUVToSheetXY,
      showSectionedPart: settings.showSectionedPart,
      showHiddenLines: settings.showHiddenLines,
      showConstructionLines: settings.showConstructionLines,
      showSectionContours: settings.showSectionContours,
      showTrueSectionShape: settings.showTrueSectionShape,
    });

    // 3. Aggiunge contorno e tratteggio della vera forma come ostacoli espliciti
    for (const poly of trueSectionResult.polygons) {
      const vLen = poly.vertices.length;
      for (let i = 0; i < vLen; i++) {
        const p0 = poly.vertices[i].sheetMm;
        const p1 = poly.vertices[(i + 1) % vLen].sheetMm;
        obstacles.push({ x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y });
      }
      for (const hatch of poly.hatchSegmentsSheetMm) {
        obstacles.push({ x1: hatch.p0.x, y1: hatch.p0.y, x2: hatch.p1.x, y2: hatch.p1.y });
      }
    }

    // Aggiunge linee di richiamo ed estensione della vera forma
    if (trueSectionResult.rebatedExtensionLinesSheetMm) {
      for (const l of trueSectionResult.rebatedExtensionLinesSheetMm) {
        obstacles.push({ x1: l.from.x, y1: l.from.y, x2: l.to.x, y2: l.to.y });
      }
    }
    if (trueSectionResult.pvExtensionLinesSheetMm) {
      for (const l of trueSectionResult.pvExtensionLinesSheetMm) {
        obstacles.push({ x1: l.from.x, y1: l.from.y, x2: l.to.x, y2: l.to.y });
      }
    }
    if (trueSectionResult.poToTraceLinesSheetMm) {
      for (const l of trueSectionResult.poToTraceLinesSheetMm) {
        obstacles.push({ x1: l.from.x, y1: l.from.y, x2: l.to.x, y2: l.to.y });
      }
    }
    if (trueSectionResult.recallLinesSheetMm) {
      for (const l of trueSectionResult.recallLinesSheetMm) {
        obstacles.push({ x1: l.from.x, y1: l.from.y, x2: l.to.x, y2: l.to.y });
      }
    }
    if (trueSectionResult.rebatedTraceLineSheetMm) {
      obstacles.push({
        x1: trueSectionResult.rebatedTraceLineSheetMm.p0.x,
        y1: trueSectionResult.rebatedTraceLineSheetMm.p0.y,
        x2: trueSectionResult.rebatedTraceLineSheetMm.p1.x,
        y2: trueSectionResult.rebatedTraceLineSheetMm.p1.y,
      });
    }
    if (trueSectionResult.axisLineSheetMm) {
      obstacles.push({
        x1: trueSectionResult.axisLineSheetMm.p0.x,
        y1: trueSectionResult.axisLineSheetMm.p0.y,
        x2: trueSectionResult.axisLineSheetMm.p1.x,
        y2: trueSectionResult.axisLineSheetMm.p1.y,
      });
    }

    // 4. Risolve le posizioni con l'algoritmo generale a 24 angoli radiali
    const placed = placeVertexLabelsForPlane(placementItems, obstacles, {
      planeBounds: {
        minX: frameX + 1.5,
        maxX: frameX + frameWidth - 1.5,
        minY: frameY + 1.5,
        maxY: frameY + frameHeight - 1.5,
      },
      safetyMarginMm: 0.65,
      labelGapMm: 0.7,
    });

    const resultMap = new Map<string, { x: number; y: number }>();
    for (const p of placed) {
      resultMap.set(p.key, p.labelPos);
    }

    return resultMap;
  }, [
    settings.showTrueSectionShape,
    trueSectionResult,
    settings.showVertexLabels,
    settings.vertexTypography,
    fs,
    projection,
    constructionElements,
    sectionConstructionElements,
    squadraturaTrace,
    effectiveOriginX,
    effectiveOriginY,
    frameX,
    frameY,
    frameWidth,
    frameHeight,
    S,
    toSheetMm,
    settings.showSectionedPart,
    settings.showHiddenLines,
    settings.showConstructionLines,
    settings.showSectionContours,
  ]);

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

  // Gestione attiva puntatori per il supporto di Pan (1 dito/mouse) e Pinch-to-zoom (2 dita)
  const activePointersRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
  const pinchStateRef = useRef<{
    initialDist: number;
    initialZoom: number;
    initialPan: { x: number; y: number };
    initialCenterClient: { x: number; y: number };
  } | null>(null);

  const rafIdRef = useRef<number | null>(null);
  const pendingTransformRef = useRef<{ zoom: number; pan: { x: number; y: number } } | null>(null);

  const applyPendingTransform = () => {
    rafIdRef.current = null;
    if (pendingTransformRef.current) {
      const { zoom: nextZoom, pan: nextPan } = pendingTransformRef.current;
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    }
  };

  const scheduleTransformUpdate = (nextZoom: number, nextPan: { x: number; y: number }) => {
    pendingTransformRef.current = { zoom: nextZoom, pan: nextPan };
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(applyPendingTransform);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (isZoomVistaMode) {
      const svgPt = getSvgCoordinates(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.08 : 0.925;
      setDraftTransform((prev) => {
        const currentZoom = prev.zoom;
        const nextZoom = Math.max(0.3, Math.min(3.5, Number((currentZoom * factor).toFixed(3))));
        if (nextZoom === currentZoom) return prev;
        const scaleRatio = nextZoom / currentZoom;
        if (svgPt) {
          // Pivot zoom: mantiene rigorosamente immobile il punto sotto il cursore in mm del foglio
          const pivotX = svgPt.x;
          const pivotY = svgPt.y;
          const currentEffectiveOx = originX + prev.panX;
          const currentEffectiveOy = originY + prev.panY;
          const nextPanX = Number((pivotX - originX - (pivotX - currentEffectiveOx) * scaleRatio).toFixed(2));
          const nextPanY = Number((pivotY - originY - (pivotY - currentEffectiveOy) * scaleRatio).toFixed(2));
          return { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
        } else {
          return { ...prev, zoom: nextZoom };
        }
      });
      return;
    }

    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const currentZ = zoomRef.current;
    const currentP = panRef.current;
    const nextZ = Math.max(0.4, Math.min(4.5, Number((currentZ * factor).toFixed(2))));
    if (nextZ === currentZ) return;

    const container = containerRef.current;
    if (container) {
      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const mouseRelX = e.clientX - centerX;
      const mouseRelY = e.clientY - centerY;

      const scaleRatio = nextZ / currentZ;
      const nextPanX = Number((mouseRelX - (mouseRelX - currentP.x) * scaleRatio).toFixed(1));
      const nextPanY = Number((mouseRelY - (mouseRelY - currentP.y) * scaleRatio).toFixed(1));

      zoomRef.current = nextZ;
      panRef.current = { x: nextPanX, y: nextPanY };
      setZoom(nextZ);
      setPan({ x: nextPanX, y: nextPanY });
    } else {
      zoomRef.current = nextZ;
      setZoom(nextZ);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const targetEl = e.currentTarget as HTMLElement;
    if (targetEl && targetEl.setPointerCapture) {
      try {
        targetEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (isZoomVistaMode) {
      const svgPt = getSvgCoordinates(e.clientX, e.clientY);
      if (svgPt) {
        isDrawingPanningRef.current = true;
        drawingPanStartRef.current = {
          sheetX: svgPt.x,
          sheetY: svgPt.y,
          initPanX: draftTransform.panX,
          initPanY: draftTransform.panY,
        };
      }
      return;
    }

    isInteractingRef.current = true;

    // Se sono presenti 2 dita (Pinch-to-zoom)
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const dist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
      const center = {
        x: (p1.clientX + p2.clientX) / 2,
        y: (p1.clientY + p2.clientY) / 2,
      };

      pinchStateRef.current = {
        initialDist: dist > 0 ? dist : 1,
        initialZoom: zoomRef.current,
        initialPan: { ...panRef.current },
        initialCenterClient: center,
      };
      setIsPanning(false);
      return;
    }

    // Singolo tocco / Mouse (Pan tavola)
    if (activePointersRef.current.size === 1) {
      pinchStateRef.current = null;
      setIsPanning(true);
      panStartRef.current = {
        x: e.clientX - panRef.current.x,
        y: e.clientY - panRef.current.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activePointersRef.current.has(e.pointerId)) return;

    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (isZoomVistaMode) {
      if (!isDrawingPanningRef.current) return;
      const svgPt = getSvgCoordinates(e.clientX, e.clientY);
      if (svgPt) {
        const dx = svgPt.x - drawingPanStartRef.current.sheetX;
        const dy = svgPt.y - drawingPanStartRef.current.sheetY;
        setDraftTransform((prev) => ({
          ...prev,
          panX: Number((drawingPanStartRef.current.initPanX + dx).toFixed(2)),
          panY: Number((drawingPanStartRef.current.initPanY + dy).toFixed(2)),
        }));
      }
      return;
    }

    // Gestione Pinch-to-zoom a 2 dita
    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const currentDist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
      const currentCenter = {
        x: (p1.clientX + p2.clientX) / 2,
        y: (p1.clientY + p2.clientY) / 2,
      };

      if (!pinchStateRef.current) {
        pinchStateRef.current = {
          initialDist: currentDist > 0 ? currentDist : 1,
          initialZoom: zoomRef.current,
          initialPan: { ...panRef.current },
          initialCenterClient: currentCenter,
        };
        return;
      }

      const { initialDist, initialZoom, initialPan, initialCenterClient } = pinchStateRef.current;
      const rawScale = currentDist / initialDist;
      const nextZoom = Math.max(0.4, Math.min(4.5, Number((initialZoom * rawScale).toFixed(3))));

      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        const containerCenterX = rect.left + rect.width / 2;
        const containerCenterY = rect.top + rect.height / 2;

        // Vettore dal centro del viewport al punto medio iniziale tra le dita
        const v0x = initialCenterClient.x - containerCenterX;
        const v0y = initialCenterClient.y - containerCenterY;

        // Spostamento del punto medio tra le dita durante il movimento
        const deltaCenterX = currentCenter.x - initialCenterClient.x;
        const deltaCenterY = currentCenter.y - initialCenterClient.y;

        // Ingrandimento centrato sul punto medio con pan coerente
        const scaleFactor = nextZoom / initialZoom;
        const nextPanX = Number((initialPan.x * scaleFactor + v0x * (1 - scaleFactor) + deltaCenterX).toFixed(1));
        const nextPanY = Number((initialPan.y * scaleFactor + v0y * (1 - scaleFactor) + deltaCenterY).toFixed(1));

        scheduleTransformUpdate(nextZoom, { x: nextPanX, y: nextPanY });
      } else {
        scheduleTransformUpdate(nextZoom, initialPan);
      }
      return;
    }

    // Gestione Pan a singolo dito / cursore
    if (activePointersRef.current.size === 1 && isPanning) {
      const nextPanX = Number((e.clientX - panStartRef.current.x).toFixed(1));
      const nextPanY = Number((e.clientY - panStartRef.current.y).toFixed(1));
      scheduleTransformUpdate(zoomRef.current, { x: nextPanX, y: nextPanY });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const targetEl = e.currentTarget as HTMLElement;
    if (targetEl && targetEl.releasePointerCapture) {
      try {
        targetEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    activePointersRef.current.delete(e.pointerId);

    if (isZoomVistaMode) {
      if (activePointersRef.current.size === 0) {
        isDrawingPanningRef.current = false;
      }
      return;
    }

    // Se si passa da 2 dita a 1 dito durante il movimento, reimposta il pan di partenza senza salti
    if (activePointersRef.current.size === 1) {
      pinchStateRef.current = null;
      const remainingPointer = Array.from(activePointersRef.current.values())[0];
      setIsPanning(true);
      panStartRef.current = {
        x: remainingPointer.clientX - panRef.current.x,
        y: remainingPointer.clientY - panRef.current.y,
      };
      return;
    }

    if (activePointersRef.current.size === 0) {
      pinchStateRef.current = null;
      setIsPanning(false);
      isInteractingRef.current = false;

      // Applica immediatamente qualsiasi trasformazione pendente rimasta in coda rAF
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (pendingTransformRef.current) {
        const { zoom: nextZoom, pan: nextPan } = pendingTransformRef.current;
        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
        pendingTransformRef.current = null;
      }
    }
  };

  const handleResetView = () => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const gridTicksMm: number[] = [];
  const gridStep = 10;
  for (let g = -effectiveVisualQuadrantBoxMm; g <= effectiveVisualQuadrantBoxMm; g += gridStep) {
    if (Math.abs(g) > 1) gridTicksMm.push(g);
  }

  // Risoluzione mutualmente esclusiva di arco compasso e retta 45°
  const isLine45On = Boolean(settings.showLine45);
  const isCompassArcsOn = Boolean(settings.showCompassArcs) && !isLine45On;

  // --- ANTEPRIMA 3D INTEGRATA NELLA TAVOLA (Requisito 3) ---
  const defaultCardW = 54;
  const defaultCardH = 42;
  const defaultCardX = Math.max(frameX, frameX + frameWidth - defaultCardW - 6);
  const defaultCardY = Math.max(
    frameY,
    frameY + frameHeight - (settings.showTitleBlock && cartiglioPos !== 'top' ? cartiglioHeight : 0) - defaultCardH - 6
  );

  const previewBox = useMemo(() => {
    if (settings.preview3DBox) {
      const w = Math.min(settings.preview3DBox.width, frameWidth);
      const h = Math.min(settings.preview3DBox.height, frameHeight);
      const x = Math.max(frameX, Math.min(frameX + frameWidth - w, settings.preview3DBox.x));
      const y = Math.max(frameY, Math.min(frameY + frameHeight - h, settings.preview3DBox.y));
      return { x, y, width: w, height: h };
    }
    return {
      x: defaultCardX,
      y: defaultCardY,
      width: defaultCardW,
      height: defaultCardH,
    };
  }, [settings.preview3DBox, defaultCardX, defaultCardY, frameX, frameY, frameWidth, frameHeight]);

  const [localPreviewBox, setLocalPreviewBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const activePreviewBox = localPreviewBox ?? previewBox;

  // Dati assonometrici 3D calcolati nello spazio geometrico della card sulla tavola
  const preview3DData = useMemo(() => {
    if (!settings.show3DCompositionPreview || !solids || solids.length === 0) return null;
    const effectiveSectionConfig = sectionConfig ?? projection.sectionResult?.config;
    return computeAxonometricPreviewData(
      solids,
      activePreviewBox,
      effectiveSectionConfig,
      { showHiddenLines: settings.showHiddenLines }
    );
  }, [
    settings.show3DCompositionPreview,
    settings.showHiddenLines,
    solids,
    activePreviewBox,
    sectionConfig,
    projection.sectionResult,
  ]);

  const handleStartCardDrag = (e: React.PointerEvent) => {
    if (isZoomVistaMode) return;
    e.stopPropagation();
    e.preventDefault();
    const startPt = getSvgCoordinates(e.clientX, e.clientY);
    if (!startPt) return;

    const startX = activePreviewBox.x;
    const startY = activePreviewBox.y;
    const cardW = activePreviewBox.width;
    const cardH = activePreviewBox.height;

    let currentBox = { x: startX, y: startY, width: cardW, height: cardH };

    const onPointerMove = (ev: PointerEvent) => {
      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;

      // Resta interamente entro i bordi del foglio squadrato
      const clampedX = Math.max(frameX, Math.min(frameX + frameWidth - cardW, startX + dx));
      const clampedY = Math.max(frameY, Math.min(frameY + frameHeight - cardH, startY + dy));

      currentBox = {
        x: Number(clampedX.toFixed(2)),
        y: Number(clampedY.toFixed(2)),
        width: cardW,
        height: cardH,
      };
      setLocalPreviewBox(currentBox);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      onUpdateSettings({ preview3DBox: currentBox });
      setLocalPreviewBox(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const handleStartCardResize = (e: React.PointerEvent) => {
    if (isZoomVistaMode) return;
    e.stopPropagation();
    e.preventDefault();
    const startPt = getSvgCoordinates(e.clientX, e.clientY);
    if (!startPt) return;

    const startW = activePreviewBox.width;
    const startH = activePreviewBox.height;
    const startX = activePreviewBox.x;
    const startY = activePreviewBox.y;
    const aspect = startW / startH;

    let currentBox = { ...activePreviewBox };

    const onPointerMove = (ev: PointerEvent) => {
      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;
      const dx = pt.x - startPt.x;

      // Dimensionamento proporzionato entro i limiti utili del foglio
      const maxW = frameX + frameWidth - startX;
      const maxH = frameY + frameHeight - startY;
      const maxAllowedW = Math.min(maxW, maxH * aspect);

      const targetW = Math.max(30, Math.min(maxAllowedW, startW + dx));
      const targetH = targetW / aspect;

      currentBox = {
        x: startX,
        y: startY,
        width: Number(targetW.toFixed(2)),
        height: Number(targetH.toFixed(2)),
      };
      setLocalPreviewBox(currentBox);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      onUpdateSettings({ preview3DBox: currentBox });
      setLocalPreviewBox(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // --- SPOSAMENTO MANUALE ETICHETTE DEI VERTICI CON LONG-PRESS (Requisiti 2, 3, 4) ---
  const [draggedLabel, setDraggedLabel] = useState<{
    key: string;
    plane: string;
    label: string;
    anchorMm: { x: number; y: number };
    currentPos: { x: number; y: number };
    initialOffset: { dx: number; dy: number };
    isDragging: boolean;
  } | null>(null);

  const [hoveredManualKey, setHoveredManualKey] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const handleStartLabelLongPress = (
    e: React.PointerEvent,
    key: string,
    plane: string,
    label: string,
    anchorMm: { x: number; y: number },
    currentPos: { x: number; y: number }
  ) => {
    if (isZoomVistaMode || e.button !== 0) return; // disabilitato durante Zoom vista
    e.stopPropagation(); // evita che parta il pan della tavola

    const startClient = { x: e.clientX, y: e.clientY };
    const startSvg = getSvgCoordinates(e.clientX, e.clientY);
    if (!startSvg) return;

    const grabOffset = {
      dx: startSvg.x - currentPos.x,
      dy: startSvg.y - currentPos.y,
    };

    const initialOffset = {
      dx: currentPos.x - anchorMm.x,
      dy: currentPos.y - anchorMm.y,
    };

    let hasActivatedDrag = false;
    let latestPos = { ...currentPos };

    const letterHeight = settings.vertexTypography?.fontSizeMm ?? 2.5;
    const letterSize = letterHeight * fs;
    const textWidth = estimateTextWidthMm(label, letterSize);

    const activateDrag = () => {
      if (hasActivatedDrag) return;
      hasActivatedDrag = true;
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      setDraggedLabel({
        key,
        plane,
        label,
        anchorMm,
        currentPos: latestPos,
        initialOffset,
        isDragging: true,
      });
    };

    // Attiva lo spostamento su pressione prolungata (200 ms) oppure non appena inizia il trascinamento (dist > 3px)
    longPressTimerRef.current = window.setTimeout(() => {
      activateDrag();
    }, 200);

    const onPointerMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startClient.x, ev.clientY - startClient.y);
      if (!hasActivatedDrag) {
        if (dist > 3) {
          activateDrag();
        } else {
          return;
        }
      }

      const pt = getSvgCoordinates(ev.clientX, ev.clientY);
      if (!pt) return;

      const newX = pt.x - grabOffset.dx;
      const newY = pt.y - grabOffset.dy;

      // Resta rigorosamente entro i margini utili del foglio squadrato:
      // calcola sia il limite destro sottraendo la larghezza totale del gruppo coincidente (es. A≡B≡C),
      // sia il limite superiore considerando l'altezza del font
      const clampedX = Math.max(frameX + 1, Math.min(frameX + frameWidth - textWidth - 1, newX));
      const clampedY = Math.max(frameY + letterSize * 0.85, Math.min(frameY + frameHeight - 1, newY));

      latestPos = {
        x: Number(clampedX.toFixed(2)),
        y: Number(clampedY.toFixed(2)),
      };

      setDraggedLabel((prev) => (prev ? { ...prev, currentPos: latestPos } : null));
    };

    const onPointerUp = () => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      if (hasActivatedDrag) {
        const newDx = Number((latestPos.x - anchorMm.x).toFixed(2));
        const newDy = Number((latestPos.y - anchorMm.y).toFixed(2));

        const updated = {
          ...(settings.manualVertexLabelOffsets || {}),
          [key]: { dx: newDx, dy: newDy },
        };
        onUpdateSettings({ manualVertexLabelOffsets: updated });
      }

      setDraggedLabel(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleResetSingleLabel = (keyToReset: string) => {
    const updated = { ...(settings.manualVertexLabelOffsets || {}) };
    delete updated[keyToReset];
    // Rimuove anche eventuali chiavi legacy collegate a questo gruppo
    Object.keys(updated).forEach((k) => {
      if (k.startsWith(`${keyToReset}_`) || keyToReset.includes(k)) {
        delete updated[k];
      }
    });
    onUpdateSettings({ manualVertexLabelOffsets: updated });
  };

  const handleResetAllManualLabels = () => {
    onUpdateSettings({ manualVertexLabelOffsets: {} });
  };

  return (
    <div className="flex flex-col w-full h-full bg-slate-100 overflow-hidden select-none">
      {/* 2D CANVAS TOP CONTROLS TOOLBAR */}
      {!hideInnerToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-b border-slate-200 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Toggle Customization Panel Command Button */}
          {!compactMode && onToggleCustomization && (
            <button
              type="button"
              onClick={onToggleCustomization}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer shadow-xs ${
                isCustomizationOpen
                  ? 'bg-sky-600 text-white'
                  : 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-800'
              }`}
              title={
                isCustomizationOpen
                  ? 'Chiudi pannello di personalizzazione'
                  : 'Apri pannello di personalizzazione (Titolo, Disegnatore, Cartiglio normato, Formato A4/A3)'
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Personalizza Tavola</span>
              <span className="text-[10px] opacity-85 font-mono">
                ({sheetSpec.name})
              </span>
            </button>
          )}

          {/* Indicatore Stato Sezione 2D */}
          {projection.sectionResult?.hasIntersection && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-pink-50 border border-pink-300 text-pink-700 rounded-md text-xs font-semibold whitespace-nowrap shadow-xs">
              <Scissors className="w-3.5 h-3.5 text-pink-600 shrink-0" />
              <span>
                Sezione A-A ({projection.sectionResult.sections.length}{' '}
                {projection.sectionResult.sections.length === 1 ? 'sezione' : 'sezioni'} ·{' '}
                {projection.sectionResult.totalAreaMm2} mm²)
              </span>
            </div>
          )}

          {/* Interruttore rapido Vera Forma della Sezione */}
          {projection.sectionResult?.hasIntersection && (
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  showTrueSectionShape: !settings.showTrueSectionShape,
                })
              }
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer shadow-xs transition-colors ${
                settings.showTrueSectionShape
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 border border-indigo-300 text-indigo-700 hover:bg-indigo-100'
              }`}
              title="Vera forma della sezione: ribaltamento isometrico 3D in vera grandezza"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Vera Forma</span>
              <span
                className={`text-[10px] font-mono px-1 py-0.2 rounded font-bold ${
                  settings.showTrueSectionShape
                    ? 'bg-white/20 text-white'
                    : 'bg-indigo-200/60 text-indigo-800'
                }`}
              >
                {settings.showTrueSectionShape ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ showHiddenLines: !settings.showHiddenLines })
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              settings.showHiddenLines
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi gli spigoli nascosti a tratto tratteggiato"
          >
            <HiddenLinesIcon className="w-3.5 h-3.5" />
            <span>Linee Nascoste</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                showConstructionLines: !settings.showConstructionLines,
              })
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              settings.showConstructionLines
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi le linee di costruzione e richiamo tra le viste"
          >
            <ConstructionLinesIcon className="w-3.5 h-3.5" />
            <span>Linee di Costruzione</span>
          </button>

          {!compactMode && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const nextCompass = !isCompassArcsOn;
                  onUpdateSettings({
                    showCompassArcs: nextCompass,
                    ...(nextCompass ? { showLine45: false } : {}),
                  });
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isCompassArcsOn
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title="Mostra/Nascondi gli archi di compasso nel piano di ribaltamento"
              >
                <CompassArcsIcon className="w-3.5 h-3.5" />
                <span>Arco Compasso</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextLine45 = !isLine45On;
                  onUpdateSettings({
                    showLine45: nextLine45,
                    ...(nextLine45 ? { showCompassArcs: false } : {}),
                  });
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isLine45On
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title="Mostra/Nascondi la retta a 45° nel piano di ribaltamento"
              >
                <Line45Icon className="w-3.5 h-3.5" />
                <span>Retta a 45°</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ showSymmetryAxes: !settings.showSymmetryAxes })
            }
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              settings.showSymmetryAxes
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi gli assi di simmetria tratto-punto"
          >
            <span className="font-mono text-xs font-semibold px-1">— · —</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                showVertexLabels: !settings.showVertexLabels,
              })
            }
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              settings.showVertexLabels
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi le lettere dei vertici (A', A'', A''')"
          >
            <Type className="w-3.5 h-3.5" />
            <span>Lettere</span>
          </button>

          {settings.manualVertexLabelOffsets && Object.keys(settings.manualVertexLabelOffsets).length > 0 && (
            <button
              type="button"
              onClick={handleResetAllManualLabels}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 transition-colors cursor-pointer shadow-xs"
              title="Ripristina tutte le lettere al loro posizionamento automatico iniziale"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
              <span>Ripristina ({Object.keys(settings.manualVertexLabelOffsets).length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ showDimensions: !settings.showDimensions })
            }
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              settings.showDimensions
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi le quote dimensionali in millimetri"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Quote</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ showGrid2D: !settings.showGrid2D })
            }
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              settings.showGrid2D
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Mostra/Nascondi griglia millimetrica 2D"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  visualStyle: 'technical_section',
                  faceColorsMode: false,
                })
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.visualStyle === 'technical_section' && !settings.faceColorsMode
                  ? 'bg-rose-600 text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Sezione tecnica: parti sezionate a spessore ridotto e contorni ordinari marcati"
            >
              Sezione tecnica
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  visualStyle: 'face_colors',
                  faceColorsMode: true,
                })
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.visualStyle === 'face_colors' || settings.faceColorsMode
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Facce colorate: superfici didattiche piene colorate"
            >
              Facce colorate
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  visualStyle: 'technical_bw',
                  faceColorsMode: false,
                })
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.visualStyle === 'technical_bw' && !settings.faceColorsMode
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Bianco e nero: disegno monocromatico per stampa tecnica"
            >
              Bianco e nero
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  visualStyle: 'standard',
                  faceColorsMode: false,
                })
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                (settings.visualStyle === 'standard' || settings.visualStyle === 'didactic_color') &&
                !settings.faceColorsMode
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Standard: contorni con i colori dei solidi"
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  visualStyle: 'blueprint',
                  faceColorsMode: false,
                })
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                settings.visualStyle === 'blueprint' && !settings.faceColorsMode
                  ? 'bg-sky-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Blue printing: stile cianografia su carta blu"
            >
              Blue printing
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))
              }
              className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
              title="Riduci zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] text-slate-700 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))
              }
              className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
              title="Aumenta zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
              title="Adatta foglio alla finestra"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportOrthographicPNG(projection, settings, solids)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded-md shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            title={`Scarica la Tavola 2D (${sheetSpec.widthMm} × ${sheetSpec.heightMm} mm) in alta risoluzione PNG`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta PNG</span>
          </button>

          {!compactMode && (
            <button
              type="button"
              onClick={() =>
                exportOrthographicSVG(svgRef.current, settings.sheetTitle)
              }
              className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer"
              title="Esporta tracciato vettoriale SVG in millimetri reali"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>SVG</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* SVG INTERACTIVE SHEET VIEWPORT WITH REAL PHYSICAL SHEET DIMENSIONS */}
      <div
        ref={containerRef}
        className="relative flex-1 w-full h-full overflow-hidden flex items-center justify-center p-2 sm:p-3 select-none"
        style={{
          backgroundColor: palette.bg,
          touchAction: 'none',
        }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleResetView}
      >
        {/* ICONA FLOTTANTE: Punto di accesso principale a «Personalizza foglio e cartiglio» nello spazio grigio esterno alla tavola */}
        {!compactMode && onToggleCustomization && (
          <button
            type="button"
            onClick={onToggleCustomization}
            className={`absolute top-3.5 left-3.5 z-30 flex items-center gap-2 px-3 py-2 rounded-lg shadow-md transition-all cursor-pointer select-none group border ${
              isCustomizationOpen
                ? 'bg-sky-600 text-white border-sky-500 ring-2 ring-sky-400/50 shadow-sky-600/30'
                : 'bg-white/95 text-slate-700 hover:text-sky-600 hover:bg-white border-slate-300/80 shadow-slate-900/10'
            }`}
            title="Personalizza foglio e cartiglio"
            aria-label="Personalizza foglio e cartiglio"
            aria-pressed={isCustomizationOpen}
          >
            <LayoutTemplate
              className={`w-4 h-4 shrink-0 transition-transform ${
                isCustomizationOpen
                  ? 'text-white scale-105'
                  : 'text-sky-600 group-hover:scale-105'
              }`}
            />
            <span className="text-xs font-semibold hidden sm:inline">
              Personalizza foglio e cartiglio
            </span>
          </button>
        )}

        {/* SCHEDA MOBILE DI CONFERMA «ZOOM VISTA» (Subito sotto «Personalizza foglio e cartiglio») */}
        {isZoomVistaMode && (
          <div
            className="absolute top-14 left-3.5 z-40 flex items-center gap-1.5 p-1.5 bg-slate-900/95 border border-sky-400 text-white rounded-lg shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-1"
            style={{ filter: 'drop-shadow(0 10px 20px rgba(2, 132, 199, 0.25))' }}
          >
            <div className="flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 text-xs font-semibold text-sky-300 border-r border-slate-700/80">
              <Maximize2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Zoom vista</span>
            </div>
            <button
              type="button"
              onClick={handleSaveZoomVista}
              className="flex items-center gap-1 px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-md shadow-xs transition-colors cursor-pointer"
              title="Salva l'inquadratura del disegno"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Salva</span>
            </button>
            <button
              type="button"
              onClick={handleCancelZoomVista}
              className="p-1 hover:bg-slate-800 text-slate-300 hover:text-white rounded-md transition-colors cursor-pointer"
              title="Annulla modifiche all'inquadratura"
              aria-label="Annulla"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Floating badge quando è attiva la modalità «Verifica» */}
        {isExamActive && (
          <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/95 border border-amber-500/60 text-amber-200 text-xs shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
            <GraduationCap className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-white">Modalità «Verifica» attiva</span>
            <span className="text-slate-500 font-mono">·</span>
            <span className="text-[11px] text-amber-300 font-medium">
              {examConfig?.layoutMode === 'double' ? 'A4 Verticale (2 Tracce con taglio)' : 'A4 Verticale (1 Traccia)'}
            </span>
            <div className="h-3.5 w-px bg-white/20 mx-0.5" />
            <button
              type="button"
              onClick={onOpenExamModal}
              className="px-2.5 py-0.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-medium cursor-pointer transition-colors shadow-xs"
            >
              Apri Verifica
            </button>
            <button
              type="button"
              onClick={onDeactivateExam}
              className="px-2.5 py-0.5 rounded-md bg-rose-600/80 hover:bg-rose-600 text-white font-medium cursor-pointer transition-colors shadow-xs"
              title="Disattiva la modalità verifica e torna alla visualizzazione 2D standard"
            >
              Disattiva
            </button>
          </div>
        )}

        <div
          className="w-full h-full flex items-center justify-center origin-center will-change-transform"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            cursor: isZoomVistaMode ? (isDrawingPanningRef.current ? 'grabbing' : 'grab') : (isPanning ? 'grabbing' : 'grab'),
          }}
        >
          {/* REAL SHEET CONTAINER: Strictly locks physical aspect ratio (e.g. 297/210 for A4) */}
          <div
            className="relative shadow-2xl rounded-xs flex items-center justify-center transition-all bg-white shrink-0"
            style={{
              width: `${optimalSheetSize.width}px`,
              height: `${optimalSheetSize.height}px`,
              aspectRatio: `${widthMm} / ${heightMm}`,
              boxShadow:
                '0 14px 34px -4px rgba(0, 0, 0, 0.18), 0 8px 14px -6px rgba(0, 0, 0, 0.12)',
            }}
          >
            {isExamActive && examConfig ? (
              <ExamWorksheetSVG
                id="monge-orthographic-sheet-svg"
                config={examConfig}
                projection={projection}
                solids={solids}
                settings={settings}
              />
            ) : (
              <svg
                id="monge-orthographic-sheet-svg"
                ref={svgRef}
                viewBox={`0 0 ${widthMm} ${heightMm}`}
                className="w-full h-full block select-none"
                style={{
                  backgroundColor: palette.paperBg,
                  width: '100%',
                  height: '100%',
                  display: 'block',
                }}
              >
              {/* WHITE SHEET BACKGROUND WITH REAL DIMENSIONS */}
              <rect
                x={0}
                y={0}
                width={widthMm}
                height={heightMm}
                fill={palette.paperBg}
                stroke={palette.frameStroke}
                strokeWidth={0.6}
              />

              {/* DEFS: MASCHERA DI RITAGLIO RIGOROSA ENTRO LA SQUADRATURA (Requisito 5) */}
              <defs>
                <clipPath id="squadratura-drawing-clip">
                  <rect
                    x={frameX}
                    y={frameY}
                    width={frameWidth}
                    height={frameHeight}
                  />
                </clipPath>
              </defs>

              {/* SQUADRATURA PERIMETRALE DEL FOGLIO (ISO 5457) */}
              <rect
                x={frameX}
                y={frameY}
                width={frameWidth}
                height={frameHeight}
                fill="none"
                stroke={isZoomVistaMode ? '#0284C7' : palette.frameStroke}
                strokeWidth={isZoomVistaMode ? 1.4 : 0.5}
                className={isZoomVistaMode ? 'transition-all duration-200' : ''}
              />
              {isZoomVistaMode && (
                <rect
                  x={frameX - 0.7}
                  y={frameY - 0.7}
                  width={frameWidth + 1.4}
                  height={frameHeight + 1.4}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={0.35}
                  strokeDasharray="3 1.5"
                  className="animate-pulse"
                />
              )}

              {/* CONTENUTO DEL DISEGNO RITAGLIATO ENTRO LA SQUADRATURA */}
              <g clipPath="url(#squadratura-drawing-clip)">
                {/* Millimetric Technical Grid & Quadrant boundary lines */}
                {settings.showGrid2D && (
                  <g className="millimetric-grid-system">
                    <g stroke={palette.gridStroke} strokeWidth={0.15}>
                      {gridTicksMm.map((g) => (
                        <React.Fragment key={`grid_${g}`}>
                          <line
                            x1={effectiveOriginX + g}
                            y1={effectiveOriginY - effectiveVisualQuadrantBoxMm}
                            x2={effectiveOriginX + g}
                            y2={effectiveOriginY + effectiveVisualQuadrantBoxMm}
                          />
                          <line
                            x1={effectiveOriginX - effectiveVisualQuadrantBoxMm}
                            y1={effectiveOriginY + g}
                            x2={effectiveOriginX + effectiveVisualQuadrantBoxMm}
                            y2={effectiveOriginY + g}
                          />
                        </React.Fragment>
                      ))}
                    </g>
                    {/* Quadrant boundary box in mm (linee di confine della griglia) */}
                    <rect
                      x={effectiveOriginX - effectiveVisualQuadrantBoxMm}
                      y={effectiveOriginY - effectiveVisualQuadrantBoxMm}
                      width={effectiveVisualQuadrantBoxMm * 2}
                      height={effectiveVisualQuadrantBoxMm * 2}
                      fill="none"
                      stroke={palette.gridStroke}
                      strokeWidth={0.25}
                    />
                  </g>
                )}

              {/* 1. Linee di Costruzione & Raggi Proiettanti nei tre piani (PV, PO, PL) */}
              {settings.showConstructionLines && (
                <g
                  stroke={palette.constructionStroke}
                  strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  {/* Verticali tra PV e PO */}
                  {constructionElements.verticalLines.map((vl) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      vl.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <line
                        key={vl.key}
                        x1={vl.x1}
                        y1={vl.y1}
                        x2={vl.x2}
                        y2={vl.y2}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={vl.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}

                  {/* Orizzontali tra PV e PL */}
                  {constructionElements.horizontalLines.map((hl) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      hl.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <line
                        key={hl.key}
                        x1={hl.x1}
                        y1={hl.y1}
                        x2={hl.x2}
                        y2={hl.y2}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={hl.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}

                  {/* Orizzontali in PO verso asse verticale */}
                  {constructionElements.poToAxisLines.map((pl) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      pl.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <line
                        key={pl.key}
                        x1={pl.x1}
                        y1={pl.y1}
                        x2={pl.x2}
                        y2={pl.y2}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={pl.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}

                  {/* Verticali in PL dall'asse orizzontale al vertice */}
                  {constructionElements.axisToPlLines.map((al) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      al.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <line
                        key={al.key}
                        x1={al.x1}
                        y1={al.y1}
                        x2={al.x2}
                        y2={al.y2}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={al.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}
                </g>
              )}

              {/* 2. Archi di Compasso nel Piano di Ribaltamento (4° quadrante) */}
              {isCompassArcsOn && (
                <g
                  stroke={palette.constructionStroke}
                  strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  {constructionElements.compassArcs.map((ca) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      ca.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <path
                        key={ca.key}
                        d={ca.d}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={ca.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}
                </g>
              )}

              {/* 3. Raggi di Proiezione a 45° nel Piano di Ribaltamento */}
              {isLine45On && (
                <g
                  stroke={palette.constructionStroke}
                  strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  {/* Raggi rettilinei di proiezione a 45° con inclinazione costante */}
                  {constructionElements.mitre45Lines.map((ml) => {
                    const isHighlighted =
                      hoveredVertexLabel != null &&
                      ml.vertexBases.includes(hoveredVertexLabel);
                    return (
                      <path
                        key={ml.key}
                        d={ml.d}
                        stroke={
                          isHighlighted ? '#0284C7' : palette.constructionStroke
                        }
                        strokeWidth={
                          isHighlighted
                            ? (settings.lineWeights?.constructionLines ?? 0.25) + 0.25
                            : (settings.lineWeights?.constructionLines ?? 0.25)
                        }
                        strokeDasharray={ml.isApex ? '4.5 1.2 0.8 1.2' : undefined}
                      />
                    );
                  })}
                </g>
              )}

              {/* 4. Linee di Proiezione e Costruzione Geometrica della Sezione (Requisito 2) */}
              {sectionConstructionElements && (
                <g className="section-construction-lines-group">
                  {/* Linee verticali di richiamo sezione tra PV e PO (Rosse, continue, sottili) */}
                  <g
                    stroke="#DC2626"
                    strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                    strokeOpacity={0.85}
                    strokeLinecap="round"
                  >
                    {sectionConstructionElements.verticalLines.map((vl) => (
                      <line
                        key={vl.key}
                        x1={vl.x1}
                        y1={vl.y1}
                        x2={vl.x2}
                        y2={vl.y2}
                      />
                    ))}
                  </g>

                  {/* Linee orizzontali di richiamo sezione tra PV e PL (Rosse, continue, sottili) */}
                  <g
                    stroke="#DC2626"
                    strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                    strokeOpacity={0.85}
                    strokeLinecap="round"
                  >
                    {sectionConstructionElements.horizontalLines.map((hl) => (
                      <line
                        key={hl.key}
                        x1={hl.x1}
                        y1={hl.y1}
                        x2={hl.x2}
                        y2={hl.y2}
                      />
                    ))}
                  </g>

                  {/* Ribaltamento sezione nel 4° quadrante (PO -> asse) (Rosso, continuo, sottile) */}
                  <g
                    stroke="#DC2626"
                    strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                    strokeOpacity={0.85}
                    strokeLinecap="round"
                  >
                    {sectionConstructionElements.poToAxisLines.map((pl) => (
                      <line
                        key={pl.key}
                        x1={pl.x1}
                        y1={pl.y1}
                        x2={pl.x2}
                        y2={pl.y2}
                      />
                    ))}
                  </g>

                  {/* Archi di ribaltamento sezione (col compasso) (Rosso, continuo, sottile) */}
                  {isCompassArcsOn && (
                    <g
                      stroke="#DC2626"
                      strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                      strokeOpacity={0.85}
                      strokeLinecap="round"
                      fill="none"
                    >
                      {sectionConstructionElements.compassArcs.map((ca) => (
                        <path key={ca.key} d={ca.d} />
                      ))}
                    </g>
                  )}

                  {/* Raggi rettilinei di ribaltamento a 45° sezione (Rosso, continuo, sottile) */}
                  {isLine45On && (
                    <g
                      stroke="#DC2626"
                      strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                      strokeOpacity={0.85}
                      strokeLinecap="round"
                      fill="none"
                    >
                      {sectionConstructionElements.mitre45Lines.map((ml) => (
                        <path key={ml.key} d={ml.d} />
                      ))}
                    </g>
                  )}

                  {/* Richiamo verticale da asse a quota PL (Rosso, continuo, sottile) */}
                  <g
                    stroke="#DC2626"
                    strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                    strokeOpacity={0.85}
                    strokeLinecap="round"
                  >
                    {sectionConstructionElements.axisToPlLines.map((al) => (
                      <line
                        key={al.key}
                        x1={al.x1}
                        y1={al.y1}
                        x2={al.x2}
                        y2={al.y2}
                      />
                    ))}
                  </g>

                  {/* Nodi e punti notevoli di taglio della sezione su PO, PV, PL */}
                  <g className="section-construction-nodes">
                    {sectionConstructionElements.points.map((pt, pIdx) => (
                      <g key={`sec_pt_${pIdx}`}>
                        {/* Nodo PO */}
                        <circle
                          cx={pt.poX}
                          cy={pt.poY}
                          r={0.8}
                          fill="#DC2626"
                          stroke="#FFFFFF"
                          strokeWidth={0.3}
                        />
                        {/* Nodo PV */}
                        <circle
                          cx={pt.pvX}
                          cy={pt.pvY}
                          r={0.8}
                          fill="#DC2626"
                          stroke="#FFFFFF"
                          strokeWidth={0.3}
                        />
                        {/* Nodo PL */}
                        <circle
                          cx={pt.plX}
                          cy={pt.plY}
                          r={0.8}
                          fill="#DC2626"
                          stroke="#FFFFFF"
                          strokeWidth={0.3}
                        />
                      </g>
                    ))}
                  </g>
                </g>
              )}

              {/* Monge Principal Coordinate Axes: Linea di Terra (L.T.) and Vertical Axis (separazione piani) */}
              <g stroke={palette.axisStroke}>
                {/* L.T. Horizontal Line */}
                <line
                  x1={frameX}
                  y1={effectiveOriginY}
                  x2={frameX + frameWidth}
                  y2={effectiveOriginY}
                  strokeWidth={settings.lineWeights?.groundLine ?? 0.5}
                />
                <line
                  x1={frameX}
                  y1={effectiveOriginY + 1.2}
                  x2={frameX + 8}
                  y2={effectiveOriginY + 1.2}
                  strokeWidth={(settings.lineWeights?.groundLine ?? 0.5) * 0.7}
                />
                <line
                  x1={frameX + frameWidth - 8}
                  y1={effectiveOriginY + 1.2}
                  x2={frameX + frameWidth}
                  y2={effectiveOriginY + 1.2}
                  strokeWidth={(settings.lineWeights?.groundLine ?? 0.5) * 0.7}
                />
                {/* Vertical Axis (Linee di separazione tra i piani) */}
                <line
                  x1={effectiveOriginX}
                  y1={
                    settings.showTitleBlock && cartiglioPos === 'top'
                      ? cartiglioY + cartiglioHeight
                      : frameY
                  }
                  x2={effectiveOriginX}
                  y2={
                    settings.showTitleBlock && cartiglioPos === 'bottom'
                      ? cartiglioY
                      : frameY + frameHeight
                  }
                  strokeWidth={settings.lineWeights?.planeSeparationLines ?? 0.5}
                />
              </g>

              {/* Symmetry Axes */}
              {settings.showSymmetryAxes && (
                <g
                  stroke={palette.symmetryStroke}
                  strokeWidth={0.25}
                  strokeDasharray="4 1.5 0.8 1.5"
                  fill="none"
                >
                  {projection.polylines
                    .filter((p) => p.visibility === 'axis')
                    .map((poly) => {
                      const pts = poly.points
                        .map((pt) => {
                          const s = planeUVToSheetXY(poly.plane, pt, S);
                          const mm = toSheetMm(s.x, s.y);
                          return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                        })
                        .join(' ');
                      return <polyline key={poly.id} points={pts} />;
                    })}
                </g>
              )}

              {/* MODALITÀ DIDATTICA "FACCE COLORATE" E "FACCE SEMITRASPARENTI" */}
              {((settings.visualStyle === 'face_colors' || settings.faceColorsMode || settings.visualStyle === 'semi_transparent') &&
                settings.visualStyle !== 'wireframe') &&
                projection.projectedFaces &&
                projection.projectedFaces.length > 0 && (
                  <g className="didactic-face-colors-layer">
                    {projection.projectedFaces.map((f) => {
                      if (f.points.length < 3) return null;
                      const isSelected = f.solidId === selectedSolidId;
                      const isSemi = settings.visualStyle === 'semi_transparent';
                      const pts = f.points
                        .map((pt) => {
                          const s = planeUVToSheetXY(f.plane, pt, S);
                          const mm = toSheetMm(s.x, s.y);
                          return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                        })
                        .join(' ');
                      const baseOpacity = isSemi ? 0.38 : (isSelected ? 0.92 : 0.78);
                      const isNoBorder = f.isCurved || f.isSection;
                      return (
                        <polygon
                          key={f.id}
                          points={pts}
                          fill={f.faceColor}
                          fillOpacity={baseOpacity}
                          stroke={isNoBorder ? 'none' : '#000000'}
                          strokeWidth={isNoBorder ? 0 : (isSelected ? 0.45 : 0.25)}
                          strokeLinejoin="round"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isZoomVistaMode) return;
                            onSelectSolid(f.solidId);
                          }}
                          className="cursor-pointer transition-opacity hover:opacity-95"
                        />
                      );
                    })}
                  </g>
                )}

              {/* Hidden lines (Dashed) in real mm */}
              {settings.showHiddenLines && (
                <g
                  strokeWidth={settings.lineWeights?.hiddenLines ?? 0.35}
                  strokeDasharray="2.5 1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  {projection.polylines
                    .filter((p) => p.visibility === 'hidden')
                    .map((poly) => {
                      if (poly.isSectionCut && settings.showSectionContours === false) {
                        return null;
                      }
                      if (poly.isSectionedPortion && (!settings.showSectionedPart || !settings.showHiddenLines)) {
                        return null;
                      }
                      const isSelected = poly.solidId === selectedSolidId;
                      const isSectionedPortion = Boolean(poly.isSectionedPortion);
                      const isFaceColorsMode =
                        settings.visualStyle === 'face_colors' ||
                        settings.faceColorsMode ||
                        settings.visualStyle === 'semi_transparent' ||
                        settings.visualStyle === 'wireframe';
                      const strokeColor = isSectionedPortion
                        ? palette.constructionStroke
                        : isFaceColorsMode
                        ? '#000000'
                        : palette.useSolidColors
                        ? poly.solidColor
                        : palette.hiddenStroke;
                      const pts = poly.points
                        .map((pt) => {
                          const s = planeUVToSheetXY(poly.plane, pt, S);
                          const mm = toSheetMm(s.x, s.y);
                          return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                        })
                        .join(' ');
                      return (
                        <polyline
                          key={poly.id}
                          points={pts}
                          stroke={strokeColor}
                          strokeWidth={
                            isSectionedPortion
                              ? (settings.lineWeights?.constructionLines ?? 0.25)
                              : isSelected
                              ? (settings.lineWeights?.hiddenLines ?? 0.35) + 0.2
                              : settings.lineWeights?.hiddenLines ?? 0.35
                          }
                          strokeDasharray={isSectionedPortion ? '2 1.5' : undefined}
                          strokeOpacity={isSectionedPortion ? 0.75 : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isZoomVistaMode) return;
                            onSelectSolid(poly.solidId);
                          }}
                          className="cursor-pointer"
                        />
                      );
                    })}
                </g>
              )}

              {/* Visible solid outlines in real mm */}
              <g strokeLinecap="round" strokeLinejoin="round" fill="none">
                {projection.polylines
                  .filter((p) => p.visibility === 'visible')
                  .map((poly) => {
                    if (poly.isSectionCut && settings.showSectionContours === false) {
                      return null;
                    }
                    const isSelected = poly.solidId === selectedSolidId;
                    const isSectionedPortion = Boolean(poly.isSectionedPortion);

                    // La parte di solido interessata dal taglio viene mostrata con linee leggere solo se l'interruttore è attivo
                    if (isSectionedPortion && !settings.showSectionedPart) {
                      return null;
                    }

                    const isFaceColorsMode =
                      settings.visualStyle === 'face_colors' ||
                      settings.faceColorsMode ||
                      settings.visualStyle === 'semi_transparent' ||
                      settings.visualStyle === 'wireframe';
                    const strokeColor = isSectionedPortion
                      ? palette.constructionStroke
                      : isFaceColorsMode
                      ? '#000000'
                      : palette.useSolidColors
                      ? poly.solidColor
                      : palette.visibleStroke;
                    const pts = poly.points
                      .map((pt) => {
                        const s = planeUVToSheetXY(poly.plane, pt, S);
                        const mm = toSheetMm(s.x, s.y);
                        return `${mm.x.toFixed(2)},${mm.y.toFixed(2)}`;
                      })
                      .join(' ');

                    // Gestione degli spessori:
                    // - Contorni ordinari del solido: mantengono lo spessore previsto (default 0.60 mm)
                    // - Linee della porzione di solido sezionata: linee leggere, stile e spessore identici alle linee di costruzione (default 0.25 mm)
                    const strokeWidth = isSectionedPortion
                      ? (settings.lineWeights?.constructionLines ?? 0.25)
                      : isSelected
                      ? (settings.lineWeights?.contourLines ?? 0.6) + 0.25
                      : settings.lineWeights?.contourLines ?? 0.6;

                    return (
                      <polyline
                        key={poly.id}
                        points={pts}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeOpacity={isSectionedPortion ? 0.85 : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isZoomVistaMode) return;
                          onSelectSolid(poly.solidId);
                        }}
                        className="cursor-pointer transition-[stroke-width]"
                      />
                    );
                  })}
              </g>

              {/* Contorni della Sezione e Tratteggio Tecnico (Requisiti 11, 12, 13) */}
              {projection.sectionResult?.hasIntersection && settings.showSectionContours !== false && (
                <g className="section-projections-group">
                  {(['PO', 'PV', 'PL'] as const).map((planeId) => (
                    <g key={`sec_${planeId}`}>
                      {projection.sectionResult!.sections.map((sec) => {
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
                          <g key={`sec_geom_${sec.solidId}_${planeId}`}>
                            {/* Campitura trasparente di fondo con contorno continuo di sezione */}
                            <polygon
                              points={pointsStr}
                              fill={
                                settings.visualStyle === 'face_colors' || settings.faceColorsMode
                                  ? 'none'
                                  : palette.sectionFill
                              }
                              stroke={palette.sectionStroke}
                              strokeWidth={settings.lineWeights?.sectionLine ?? 0.75}
                              strokeLinejoin="round"
                            />
                            {/* Linee di tratteggio con spaziatura, inclinazione e spessore regolabili */}
                            {hatchSegs.map((seg, sIdx) => {
                              const s0 = planeUVToSheetXY(planeId, seg.p0, S);
                              const s1 = planeUVToSheetXY(planeId, seg.p1, S);
                              const p0 = toSheetMm(s0.x, s0.y);
                              const p1 = toSheetMm(s1.x, s1.y);
                              return (
                                <line
                                  key={`hatch_${sIdx}`}
                                  x1={p0.x}
                                  y1={p0.y}
                                  x2={p1.x}
                                  y2={p1.y}
                                  stroke={palette.hatchStroke}
                                  strokeWidth={settings.hatchLineWidth ?? 0.25}
                                  strokeLinecap="round"
                                />
                              );
                            })}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </g>
              )}

              {/* Traccia del Piano di Sezione (Requisiti Vista 2D: linea continua fino alla squadratura interna, zero frecce, etichette t'α/t''α/t'''α alle estremità) */}
              {settings.showSectionTraces !== false && squadraturaTrace && (
                <g className="section-traces-group">
                  {/* Linea di sezione continua estesa esattamente fino alla squadratura interna (Requisito 1.1) */}
                  <path
                    d={squadraturaTrace.pathD}
                    stroke="#DC2626"
                    strokeWidth={settings.lineWeights?.sectionTraceLine ?? 0.65}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  {/* Etichette identificative t'α, t''α, t'''α alle estremità in prossimità dei bordi della squadratura (Requisito 1.2 e 1.3) */}
                  {squadraturaTrace.labels.map((lbl, idx) => (
                    <g key={`sec_squadratura_lbl_${idx}`} className="section-trace-label">
                      <rect
                        x={lbl.pt.x - 4.2}
                        y={lbl.pt.y - 3.0}
                        width={8.4}
                        height={6.0}
                        rx={1.2}
                        fill="rgba(255, 255, 255, 0.95)"
                        stroke="#DC2626"
                        strokeWidth={0.25}
                      />
                      <text
                        x={lbl.pt.x}
                        y={lbl.pt.y}
                        fill="#DC2626"
                        fontSize={3.2 * fs}
                        fontWeight={700}
                        fontFamily='"Plus Jakarta Sans", sans-serif'
                        textAnchor="middle"
                        dominantBaseline="central"
                      >
                        {lbl.text}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {/* VERA FORMA DELLA SEZIONE (Ribaltamento del piano secante in vera grandezza nel PV) */}
              {settings.showTrueSectionShape && trueSectionResult && trueSectionResult.hasTrueShape && (
                <g className="true-section-shape-layer">
                  {/* Traccia di ribaltamento t'α in PO e traccia ribaltata (t'α) in PV */}
                  {trueSectionResult.tracePOLineSheetMm && (
                    <g className="true-section-traces-construction">
                      {/* Traccia t'α sul PO */}
                      <line
                        x1={trueSectionResult.tracePOLineSheetMm.p0.x}
                        y1={trueSectionResult.tracePOLineSheetMm.p0.y}
                        x2={trueSectionResult.tracePOLineSheetMm.p1.x}
                        y2={trueSectionResult.tracePOLineSheetMm.p1.y}
                        stroke="#8B5CF6"
                        strokeWidth={0.35}
                        strokeLinecap="round"
                      />
                      <text
                        x={trueSectionResult.tracePOLineSheetMm.p1.x + 2.5}
                        y={trueSectionResult.tracePOLineSheetMm.p1.y - 1}
                        fill="#8B5CF6"
                        fontSize={2.6 * fs}
                        fontWeight={700}
                        fontFamily='"Plus Jakarta Sans", sans-serif'
                      >
                        {trueSectionResult.tracePOLineSheetMm.label}
                      </text>

                      {/* Traccia ribaltata (t'α) sul PV a 90° rispetto a t"α */}
                      {trueSectionResult.rebatedTraceLineSheetMm && (
                        <>
                          <line
                            x1={trueSectionResult.rebatedTraceLineSheetMm.p0.x}
                            y1={trueSectionResult.rebatedTraceLineSheetMm.p0.y}
                            x2={trueSectionResult.rebatedTraceLineSheetMm.p1.x}
                            y2={trueSectionResult.rebatedTraceLineSheetMm.p1.y}
                            stroke="#8B5CF6"
                            strokeWidth={0.35}
                            strokeLinecap="round"
                          />
                          <text
                            x={trueSectionResult.rebatedTraceLineSheetMm.p1.x - 3.5}
                            y={trueSectionResult.rebatedTraceLineSheetMm.p1.y - 2.0}
                            fill="#8B5CF6"
                            fontSize={2.6 * fs}
                            fontWeight={700}
                            fontFamily='"Plus Jakarta Sans", sans-serif'
                          >
                            {trueSectionResult.rebatedTraceLineSheetMm.label}
                          </text>
                        </>
                      )}

                      {/* Centro geometrico Vα sulla Linea di Terra */}
                      {trueSectionResult.centerVAlphaSheetMm && (
                        <g>
                          <circle
                            cx={trueSectionResult.centerVAlphaSheetMm.x}
                            cy={trueSectionResult.centerVAlphaSheetMm.y}
                            r={0.9}
                            fill="#8B5CF6"
                            stroke="#FFFFFF"
                            strokeWidth={0.3}
                          />
                          <text
                            x={trueSectionResult.centerVAlphaSheetMm.x - 2.8}
                            y={trueSectionResult.centerVAlphaSheetMm.y + 3.4}
                            fill="#8B5CF6"
                            fontSize={2.4 * fs}
                            fontWeight={700}
                            fontFamily='"Plus Jakarta Sans", sans-serif'
                            textAnchor="end"
                          >
                            Vα
                          </text>
                        </g>
                      )}
                    </g>
                  )}

                  {/* A & B. Linee rettilinee dai vertici di sezione sul PO alla traccia t'α (sottili, continue, violette) */}
                  {trueSectionResult.poToTraceLinesSheetMm && (
                    <g className="true-section-po-to-trace">
                      {trueSectionResult.poToTraceLinesSheetMm.map((line, pIdx) => (
                        <line
                          key={`po_to_trace_${pIdx}`}
                          x1={line.from.x}
                          y1={line.from.y}
                          x2={line.to.x}
                          y2={line.to.y}
                          stroke="#8B5CF6"
                          strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {/* C. Archi di ribaltamento col compasso: semicirconferenze con centro in Vα sulla LT */}
                  {settings.showCompassArcs !== false &&
                    trueSectionResult.rotationArcsSheetMm && (
                      <g className="true-section-compass-arcs">
                        {trueSectionResult.rotationArcsSheetMm.map((arc, aIdx) => {
                          if (arc.pathD) {
                            return (
                              <path
                                key={`true_rot_arc_${aIdx}`}
                                d={arc.pathD}
                                stroke="#8B5CF6"
                                strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                                fill="none"
                                strokeLinecap="round"
                              />
                            );
                          }
                          const r = arc.radius;
                          if (r < 0.5) return null;
                          const x1 = arc.center.x + r * Math.cos(arc.startAngleRad);
                          const y1 = arc.center.y + r * Math.sin(arc.startAngleRad);
                          const x2 = arc.center.x + r * Math.cos(arc.endAngleRad);
                          const y2 = arc.center.y + r * Math.sin(arc.endAngleRad);
                          const sweep = arc.counterClockwise ? 0 : 1;
                          return (
                            <path
                              key={`true_rot_arc_${aIdx}`}
                              d={`M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`}
                              stroke="#8B5CF6"
                              strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                              fill="none"
                              strokeLinecap="round"
                            />
                          );
                        })}
                      </g>
                    )}

                  {/* D. Prosecuzione delle linee sul PV: rette parallele a t"α e proiezioni perpendicolari */}
                  {trueSectionResult.rebatedExtensionLinesSheetMm && (
                    <g className="true-section-pv-rebated-extensions">
                      {trueSectionResult.rebatedExtensionLinesSheetMm.map((line, rIdx) => (
                        <line
                          key={`reb_ext_${rIdx}`}
                          x1={line.from.x}
                          y1={line.from.y}
                          x2={line.to.x}
                          y2={line.to.y}
                          stroke="#8B5CF6"
                          strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {trueSectionResult.pvExtensionLinesSheetMm && (
                    <g className="true-section-pv-perp-extensions">
                      {trueSectionResult.pvExtensionLinesSheetMm.map((line, pIdx) => (
                        <line
                          key={`pv_ext_${pIdx}`}
                          x1={line.from.x}
                          y1={line.from.y}
                          x2={line.to.x}
                          y2={line.to.y}
                          stroke="#8B5CF6"
                          strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {/* Linee di richiamo generali per proiezione su altri piani (fallback) */}
                  {!trueSectionResult.poToTraceLinesSheetMm && (
                    <g className="true-section-recall-lines">
                      {trueSectionResult.recallLinesSheetMm.map((line, lIdx) => (
                        <line
                          key={`true_recall_${lIdx}`}
                          x1={line.from.x}
                          y1={line.from.y}
                          x2={line.to.x}
                          y2={line.to.y}
                          stroke="#8B5CF6"
                          strokeWidth={settings.lineWeights?.constructionLines ?? 0.25}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {/* 5. Rappresentazione della Vera Forma della Sezione (Contorno e tratteggio identici alle altre sezioni) */}
                  {trueSectionResult.polygons.map((poly) => {
                    const pointsStr = poly.vertices
                      .map((v) => `${v.sheetMm.x.toFixed(2)},${v.sheetMm.y.toFixed(2)}`)
                      .join(' ');

                    return (
                      <g key={`true_poly_${poly.solidId}`}>
                        {/* Campitura identica alle altre sezioni della tavola */}
                        <polygon
                          points={pointsStr}
                          fill={
                            settings.visualStyle === 'face_colors' || settings.faceColorsMode
                              ? 'none'
                              : palette.sectionFill
                          }
                          stroke={palette.sectionStroke}
                          strokeWidth={settings.lineWeights?.sectionLine ?? 0.75}
                          strokeLinejoin="round"
                        />

                        {/* Linee di tratteggio identiche alle altre sezioni per passo, inclinazione, spessore e colore */}
                        {poly.hatchSegmentsSheetMm.map((seg, sIdx) => (
                          <line
                            key={`true_hatch_${poly.solidId}_${sIdx}`}
                            x1={seg.p0.x}
                            y1={seg.p0.y}
                            x2={seg.p1.x}
                            y2={seg.p1.y}
                            stroke={palette.hatchStroke}
                            strokeWidth={settings.hatchLineWidth ?? 0.25}
                            strokeLinecap="round"
                          />
                        ))}

                        {/* Vertici ribaltati con numerazione identificativa didattica (1), (2)... */}
                        {poly.vertices.map((v) => {
                          const placedPos = trueSectionLabelsMap.get(v.id);
                          const letterHeight = settings.vertexTypography?.fontSizeMm ?? 2.5;
                          const letterSize = letterHeight * fs;
                          const fontFam = settings.vertexTypography?.fontFamily || '"Inter", sans-serif';

                          // Posizione libera da collisioni determinata dall'algoritmo di posizionamento della tavola
                          let lblX: number;
                          let lblY: number;

                          if (placedPos) {
                            lblX = placedPos.x;
                            lblY = placedPos.y;
                          } else {
                            const dx = v.sheetMm.x - v.axisProjectionSheetMm.x;
                            const dy = v.sheetMm.y - v.axisProjectionSheetMm.y;
                            const len = Math.hypot(dx, dy) || 1;
                            const baseDist = Math.max(1.4, letterHeight * 0.6);
                            lblX = v.sheetMm.x + (dx / len) * baseDist;
                            lblY = v.sheetMm.y + (dy / len) * baseDist + letterSize * 0.82;
                          }

                          return (
                            <g key={v.id}>
                              <circle
                                cx={v.sheetMm.x}
                                cy={v.sheetMm.y}
                                r={0.8}
                                fill={palette.sectionStroke}
                                stroke="#FFFFFF"
                                strokeWidth={0.3}
                              />
                              {settings.showVertexLabels && (
                                <text
                                  x={lblX}
                                  y={lblY}
                                  fill={palette.textPrimary}
                                  fontSize={letterSize}
                                  fontWeight={600}
                                  fontFamily={fontFam}
                                >
                                  {v.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </g>
              )}
              {settings.showDimensions && (
                <g
                  stroke={palette.textSecondary}
                  strokeWidth={0.2}
                  fill={palette.textPrimary}
                  fontFamily='"IBM Plex Mono", monospace'
                  fontSize={2.4 * fs}
                  fontWeight={500}
                  textAnchor="middle"
                >
                  {projection.dimensions.map((dim) => {
                    const s0 = planeUVToSheetXY(dim.plane, dim.p0, S);
                    const s1 = planeUVToSheetXY(dim.plane, dim.p1, S);
                    const p0Mm = toSheetMm(s0.x, s0.y);
                    const p1Mm = toSheetMm(s1.x, s1.y);
                    const offsetMm = (dim.offsetMm / S) * quadrantSpanMm;

                    if (dim.orientation === 'horizontal') {
                      const yDim =
                        dim.plane === 'PO'
                          ? p0Mm.y + offsetMm
                          : p0Mm.y - offsetMm;
                      return (
                        <g key={dim.id}>
                          <line x1={p0Mm.x} y1={p0Mm.y} x2={p0Mm.x} y2={yDim} />
                          <line x1={p1Mm.x} y1={p1Mm.y} x2={p1Mm.x} y2={yDim} />
                          <line x1={p0Mm.x} y1={yDim} x2={p1Mm.x} y2={yDim} />
                          <circle
                            cx={p0Mm.x}
                            cy={yDim}
                            r={0.5}
                            fill={palette.textPrimary}
                          />
                          <circle
                            cx={p1Mm.x}
                            cy={yDim}
                            r={0.5}
                            fill={palette.textPrimary}
                          />
                          <text
                            x={(p0Mm.x + p1Mm.x) / 2}
                            y={yDim - 1.2}
                            stroke="none"
                          >
                            {dim.label} mm
                          </text>
                        </g>
                      );
                    } else {
                      const xDim = p0Mm.x + offsetMm;
                      const midY = (p0Mm.y + p1Mm.y) / 2;
                      return (
                        <g key={dim.id}>
                          <line x1={p0Mm.x} y1={p0Mm.y} x2={xDim} y2={p0Mm.y} />
                          <line x1={p1Mm.x} y1={p1Mm.y} x2={xDim} y2={p1Mm.y} />
                          <line x1={xDim} y1={p0Mm.y} x2={xDim} y2={p1Mm.y} />
                          <circle
                            cx={xDim}
                            cy={p0Mm.y}
                            r={0.5}
                            fill={palette.textPrimary}
                          />
                          <circle
                            cx={xDim}
                            cy={p1Mm.y}
                            r={0.5}
                            fill={palette.textPrimary}
                          />
                          <text
                            x={xDim - 1.5}
                            y={midY}
                            transform={`rotate(-90, ${xDim - 1.5}, ${midY})`}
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

              {/* Labeled Vertices (scaled in real mm) */}
              {settings.showVertexLabels && (() => {
                const letterHeight = settings.vertexTypography?.fontSizeMm ?? 2.5;
                const letterSize = letterHeight * fs;
                const baseGap = Math.max(1.1, letterHeight * 0.55);
                const baseOffset = Math.max(0.9, letterHeight * 0.48);
                const coincidenceThresholdMm = 0.35; // soglia geometrica per considerare punti proiettati coincidenti
                const hasMultipleSolids = (projection.solidCount ?? 1) > 1;

                // 1. Converti tutti i vertici proiettati in coordinate mm sul foglio
                interface ProjectedLabelItem {
                  id: string;
                  rawLabel: string;
                  plane: string;
                  mm: { x: number; y: number };
                  baseLetter: string;
                  solidId: string;
                  solidColor: string;
                }

                const rawItems: ProjectedLabelItem[] = (projection.vertexLabels || []).map((vl, idx) => {
                  const sPt = planeUVToSheetXY(vl.plane, vl.point, S);
                  const mm = toSheetMm(sPt.x, sPt.y);
                  const baseLetter = vl.label.replace(/['′″‴]+/g, '');
                  return {
                    id: `${vl.plane}_${vl.label}_${idx}`,
                    rawLabel: vl.label,
                    plane: vl.plane,
                    mm,
                    baseLetter,
                    solidId: vl.solidId,
                    solidColor: vl.solidColor,
                  };
                });

                // 2. Raggruppa i vertici coincidenti per ciascun piano di proiezione (PO, PV, PL)
                interface CoincidentGroup {
                  key: string;
                  plane: string;
                  anchorMm: { x: number; y: number };
                  items: ProjectedLabelItem[];
                }

                const groupsByPlane = new Map<string, CoincidentGroup[]>();

                for (const item of rawItems) {
                  let planeGroups = groupsByPlane.get(item.plane);
                  if (!planeGroups) {
                    planeGroups = [];
                    groupsByPlane.set(item.plane, planeGroups);
                  }

                  // Cerca se esiste già un gruppo coincidente entro la soglia
                  const existing = planeGroups.find((g) => {
                    const dx = g.anchorMm.x - item.mm.x;
                    const dy = g.anchorMm.y - item.mm.y;
                    return Math.hypot(dx, dy) <= coincidenceThresholdMm;
                  });

                  if (existing) {
                    // Evita duplicazioni di vertici con la stessa lettera nello stesso punto coincidente
                    const alreadyHas = existing.items.some(
                      (it) => it.rawLabel === item.rawLabel
                    );
                    if (!alreadyHas) {
                      existing.items.push(item);
                    }
                  } else {
                    planeGroups.push({
                      key: `${item.plane}_grp_${planeGroups.length}`,
                      plane: item.plane,
                      anchorMm: { ...item.mm },
                      items: [item],
                    });
                  }
                }

                const manualOffsets = settings.manualVertexLabelOffsets || {};

                interface RenderedLabelGroup {
                  key: string;
                  plane: 'PO' | 'PV' | 'PL';
                  anchorMm: { x: number; y: number };
                  labelPos: { x: number; y: number };
                  items: ProjectedLabelItem[];
                  compositeText: string;
                  isCoincident: boolean;
                  hasMultipleSolidsInGroup: boolean;
                  bbox: { x1: number; y1: number; x2: number; y2: number };
                  isManual?: boolean;
                }

                const renderedGroups: RenderedLabelGroup[] = [];

                (['PO', 'PV', 'PL'] as const).forEach((planeId) => {
                  const planeGroups = groupsByPlane.get(planeId);
                  if (!planeGroups || planeGroups.length === 0) return;

                  // Prepara gli elementi di posizionamento con ordinamento alfabetico stabile dei vertici
                  const placementItems = planeGroups.map((grp) => {
                    const sortedItems = [...grp.items].sort((a, b) => {
                      if (a.solidId !== b.solidId) {
                        return a.solidId.localeCompare(b.solidId);
                      }
                      return a.rawLabel.localeCompare(b.rawLabel, undefined, { numeric: true, sensitivity: 'base' });
                    });

                    const isCoincident = sortedItems.length > 1;
                    const groupSolidIds = new Set(sortedItems.map((it) => it.solidId));
                    const hasMultipleSolidsInGroup = groupSolidIds.size > 1;
                    const compositeText = sortedItems.map((it) => it.rawLabel).join('≡');
                    const stableKey = `${planeId}_grp_${sortedItems.map((it) => `${it.solidId}_${it.rawLabel}`).join('__')}`;

                    return {
                      key: stableKey,
                      plane: planeId,
                      anchorMm: grp.anchorMm,
                      compositeText,
                      letterSizeMm: letterSize,
                      items: sortedItems,
                      isCoincident,
                      hasMultipleSolidsInGroup,
                    };
                  });

                  // Raccoglie tutti gli ostacoli reali (spigoli, tratteggi di sezione, raggi proiettanti, assi, vera forma)
                  const obstacles = collectAllPlaneObstacles({
                    plane: planeId,
                    polylines: projection.polylines,
                    projection,
                    constructionElements,
                    sectionConstructionElements,
                    squadraturaTrace,
                    trueSectionResult,
                    originX: effectiveOriginX,
                    originY: effectiveOriginY,
                    frameX,
                    frameY,
                    frameWidth,
                    frameHeight,
                    triedroSize: S,
                    toSheetMm,
                    planeUVToSheetXY,
                    showSectionedPart: settings.showSectionedPart,
                    showHiddenLines: settings.showHiddenLines,
                    showConstructionLines: settings.showConstructionLines,
                    showSectionContours: settings.showSectionContours,
                    showTrueSectionShape: settings.showTrueSectionShape,
                  });

                  // Limiti di sicurezza del quadrante per evitare scambi di semipiano tra PO, PV e PL
                  const safeOx = Math.max(frameX + 3, Math.min(frameX + frameWidth - 3, effectiveOriginX));
                  const safeOy = Math.max(frameY + 3, Math.min(frameY + frameHeight - 3, effectiveOriginY));
                  const planeBounds =
                    planeId === 'PV'
                      ? { minX: frameX + 1.5, maxX: safeOx - 0.8, minY: frameY + 1.5, maxY: safeOy - 0.8 }
                      : planeId === 'PO'
                      ? { minX: frameX + 1.5, maxX: safeOx - 0.8, minY: safeOy + 0.8, maxY: frameY + frameHeight - 1.5 }
                      : { minX: safeOx + 0.8, maxX: frameX + frameWidth - 1.5, minY: frameY + 1.5, maxY: safeOy - 0.8 };

                  const placedInPlane = placeVertexLabelsForPlane(placementItems, obstacles, {
                    planeBounds,
                    safetyMarginMm: 0.70,
                    labelGapMm: 0.75,
                    manualOffsets,
                  });

                  renderedGroups.push(...(placedInPlane as unknown as RenderedLabelGroup[]));
                });

                return (
                  <g
                    fontFamily='"Inter", sans-serif'
                    fontSize={letterSize}
                    fontWeight={600}
                  >
                    {renderedGroups.map((grp) => {
                      const isGrpManual = Boolean(manualOffsets[grp.key]);
                      const isGrpDragged = draggedLabel?.isDragging && draggedLabel.key === grp.key;
                      const activeGrpPos = isGrpDragged ? draggedLabel.currentPos : grp.labelPos;

                      // Calcolo ingombro e confini dell'etichetta del gruppo (singolo vertice o vertici coincidenti A≡B, A≡B≡C)
                      const groupTextWidth = estimateTextWidthMm(grp.compositeText, letterSize);
                      const boxMinX = activeGrpPos.x - 0.8;
                      const boxMaxX = activeGrpPos.x + groupTextWidth + 0.8;
                      const boxMinY = activeGrpPos.y - letterSize * 0.88;
                      const boxMaxY = activeGrpPos.y + letterSize * 0.22;
                      const boxCenterY = (boxMinY + boxMaxY) / 2;

                      // Punto di attacco ideale della linea di richiamo sul perimetro dell'etichetta
                      let targetX = (boxMinX + boxMaxX) / 2;
                      let targetY = boxCenterY;
                      if (grp.anchorMm.x < boxMinX) {
                        targetX = boxMinX;
                      } else if (grp.anchorMm.x > boxMaxX) {
                        targetX = boxMaxX;
                      } else if (grp.anchorMm.y < boxMinY) {
                        targetY = boxMinY;
                      } else {
                        targetY = boxMaxY;
                      }

                      // Distanza dall'ancora per disegnare eventuale linea di richiamo
                      const grpDistToAnchor = Math.hypot(
                        activeGrpPos.x - grp.anchorMm.x,
                        activeGrpPos.y - grp.anchorMm.y
                      );
                      const showGrpLeader = isGrpDragged || (isGrpManual && grpDistToAnchor > 3.8);

                      const isAnyHovered = grp.items.some(
                        (it) => hoveredVertexLabel === it.baseLetter
                      );
                      const textColor = isAnyHovered ? '#0284C7' : palette.textPrimary;
                      const isGroupHovered = hoveredManualKey === grp.key;

                      return (
                        <g
                          key={grp.key}
                          className="select-none cursor-grab active:cursor-grabbing"
                          onPointerEnter={() => setHoveredManualKey(grp.key)}
                          onPointerLeave={() => setHoveredManualKey(null)}
                        >
                          {/* 1. Linea di richiamo dal vertice anchorMm all'etichetta del gruppo (quando spostata o trascinata) */}
                          {showGrpLeader && (
                            <line
                              x1={grp.anchorMm.x}
                              y1={grp.anchorMm.y}
                              x2={targetX}
                              y2={targetY}
                              stroke={isGrpDragged ? '#0284C7' : (palette.textSecondary || '#64748B')}
                              strokeWidth={isGrpDragged ? 0.32 : 0.22}
                              strokeDasharray={isGrpDragged ? '1.2 0.8' : '0.8 0.8'}
                              opacity={isGrpDragged ? 1 : 0.65}
                            />
                          )}

                          {/* 2. Evidenziazione visiva discreta durante il trascinamento dell'intero gruppo composto */}
                          {isGrpDragged && (
                            <rect
                              x={boxMinX}
                              y={boxMinY}
                              width={groupTextWidth + 1.6}
                              height={letterSize * 1.15}
                              rx={0.8}
                              fill="rgba(2, 132, 199, 0.16)"
                              stroke="#0284C7"
                              strokeWidth={0.25}
                            />
                          )}

                          {/* 3. Testo dell'etichetta: per vertici coincidenti (A≡B, A≡B≡C) le lettere formano un unico elemento composto dotato di posizione comune */}
                          <text
                            x={activeGrpPos.x}
                            y={activeGrpPos.y}
                            fill={isGrpDragged ? '#0284C7' : textColor}
                            className="cursor-grab active:cursor-grabbing select-none"
                            onPointerDown={(e) =>
                              handleStartLabelLongPress(
                                e,
                                grp.key,
                                grp.plane,
                                grp.compositeText,
                                grp.anchorMm,
                                activeGrpPos
                              )
                            }
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              handleResetSingleLabel(grp.key);
                            }}
                          >
                            <title>
                              {grp.isCoincident
                                ? `Tieni premuto e trascina per spostare il gruppo coincidente (${grp.compositeText}) • Doppio clic per ripristinare`
                                : `Tieni premuto e trascina per spostare l'etichetta (${grp.compositeText}) • Doppio clic per ripristinare`}
                            </title>
                            {grp.items.map((it, itemIdx) => {
                              const isItemHovered = hoveredVertexLabel === it.baseLetter;
                              const itemColor = isGrpDragged
                                ? '#0284C7'
                                : isItemHovered
                                ? '#0284C7'
                                : (grp.hasMultipleSolidsInGroup ||
                                   (hasMultipleSolids && settings.visualStyle !== 'technical_bw') ||
                                   settings.visualStyle === 'face_colors' ||
                                   settings.visualStyle === 'didactic_color')
                                ? (it.solidColor || textColor)
                                : textColor;

                              return (
                                <React.Fragment key={it.id}>
                                  {itemIdx > 0 && (
                                    <tspan
                                      fill={isGrpDragged ? '#0284C7' : (palette.textSecondary || textColor)}
                                      fontWeight={500}
                                      className="cursor-grab active:cursor-grabbing"
                                      onPointerDown={(e) =>
                                        handleStartLabelLongPress(
                                          e,
                                          grp.key,
                                          grp.plane,
                                          grp.compositeText,
                                          grp.anchorMm,
                                          activeGrpPos
                                        )
                                      }
                                    >
                                      ≡
                                    </tspan>
                                  )}
                                  <tspan
                                    fill={itemColor}
                                    fontWeight={isItemHovered ? 700 : 600}
                                    onPointerEnter={() => setHoveredVertexLabel(it.baseLetter)}
                                    onPointerLeave={() => setHoveredVertexLabel(null)}
                                    onPointerDown={(e) =>
                                      handleStartLabelLongPress(
                                        e,
                                        grp.key,
                                        grp.plane,
                                        grp.compositeText,
                                        grp.anchorMm,
                                        activeGrpPos
                                      )
                                    }
                                    className="cursor-grab active:cursor-grabbing hover:underline"
                                  >
                                    {it.rawLabel}
                                  </tspan>
                                </React.Fragment>
                              );
                            })}
                          </text>

                          {/* 4. Pulsante chip discreto di ripristino posizione (↺) su hover quando la posizione è personalizzata */}
                          {isGrpManual && !isGrpDragged && isGroupHovered && (
                            <g
                              transform={`translate(${boxMaxX + 2.2}, ${boxCenterY})`}
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleResetSingleLabel(grp.key);
                              }}
                            >
                              <circle r={letterSize * 0.42} fill="#EF4444" />
                              <text
                                fontSize={letterSize * 0.52}
                                fill="#FFFFFF"
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontWeight={700}
                              >
                                ↺
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

              {/* INDICAZIONE DEI PIANI DI PROIEZIONE NEGLI ANGOLI DEI RISPETTIVI QUADRANTI (Requisito 10) */}
              <g
                fontFamily='"Plus Jakarta Sans", sans-serif'
                fill={palette.textPrimary}
              >
                {/* P.V. — Angolo superiore sinistro del quadrante Piano Verticale */}
                <text
                  x={frameX + 3.5}
                  y={frameY + 5.2 * fs}
                  fontSize={3.4 * fs}
                  fontWeight={700}
                >
                  P.V.
                </text>

                {/* P.L. — Angolo superiore destro del quadrante Piano Laterale */}
                <text
                  x={frameX + frameWidth - 3.5}
                  y={frameY + 5.2 * fs}
                  fontSize={3.4 * fs}
                  fontWeight={700}
                  textAnchor="end"
                >
                  P.L.
                </text>

                {/* P.O. — Angolo inferiore sinistro del quadrante Piano Orizzontale */}
                <text
                  x={frameX + 3.5}
                  y={
                    settings.showTitleBlock && cartiglioPos === 'bottom'
                      ? cartiglioY - 2.5
                      : frameY + frameHeight - 3.5
                  }
                  fontSize={3.4 * fs}
                  fontWeight={700}
                >
                  P.O.
                </text>

                {/* Quadrante di Ribaltamento — Angolo inferiore destro */}
                <text
                  x={frameX + frameWidth - 3.5}
                  y={
                    settings.showTitleBlock && cartiglioPos === 'bottom'
                      ? cartiglioY - 2.5
                      : frameY + frameHeight - 3.5
                  }
                  fontSize={1.9 * fs}
                  fontWeight={500}
                  textAnchor="end"
                  fill={palette.textSecondary}
                >
                  {isCompassArcsOn && isLine45On
                    ? 'Ribaltamento (Compasso / 45°)'
                    : isCompassArcsOn
                    ? 'Ribaltamento (Compasso)'
                    : isLine45On
                    ? 'Ribaltamento (45°)'
                    : 'Piano di Ribaltamento'}
                </text>

                {/* Axis Labels: L.T. and Origin O */}
                <text
                  x={frameX + 4}
                  y={effectiveOriginY - 1.2}
                  fontFamily='"IBM Plex Mono", monospace'
                  fontSize={2.6 * fs}
                  fontWeight={700}
                >
                  L.T.
                </text>
                <text
                  x={frameX + frameWidth - 10}
                  y={effectiveOriginY - 1.2}
                  fontFamily='"IBM Plex Mono", monospace'
                  fontSize={2.6 * fs}
                  fontWeight={700}
                >
                  L.T.
                </text>
                <text
                  x={effectiveOriginX + 1.2}
                  y={effectiveOriginY + 3.0 * fs}
                  fontFamily='"IBM Plex Mono", monospace'
                  fontSize={2.6 * fs}
                  fontWeight={700}
                >
                  O
                </text>
              </g>

              {/* FINE CONTENUTO DEL DISEGNO RITAGLIATO ENTRO LA SQUADRATURA */}
              </g>

              {/* CARTIGLIO ESSENZIALE (Altezza max 1 cm / 10 mm, cornice aderente al testo, esclusivamente Titolo e Disegnatore) */}
              {settings.showTitleBlock && hasCartiglioContent && (
                <g
                  transform={`translate(${cartiglioX}, ${cartiglioY})`}
                  className="essential-title-block"
                >
                  {/* Cornice aderente al testo */}
                  <rect
                    x={0}
                    y={0}
                    width={cartiglioWidth}
                    height={cartiglioHeight}
                    fill={palette.paperBg}
                    stroke={palette.frameStroke}
                    strokeWidth={0.5}
                  />

                  <g fontFamily='"Inter", sans-serif'>
                    {tbLayout.titleLines.map((tl, idx) => (
                      <text
                        key={idx}
                        x={tbLayout.padX}
                        y={tl.y}
                        fontSize={tl.fontSize}
                        fontWeight={600}
                        fill={palette.textPrimary}
                      >
                        {tl.text}
                      </text>
                    ))}
                    {tbLayout.authorLine && (
                      <text
                        x={tbLayout.padX}
                        y={tbLayout.authorLine.y}
                        fontSize={tbLayout.authorLine.fontSize}
                        fontWeight={500}
                        fill={palette.textPrimary}
                      >
                        {tbLayout.authorLine.text}
                      </text>
                    )}
                  </g>
                </g>
              )}

              {/* ANTEPRIMA 3D INTEGRATA NELLA TAVOLA (Requisito 3): parte integrante del foglio SVG */}
              {/* ANTEPRIMA 3D INTEGRATA NELLA TAVOLA (Requisito 3): parte integrante del foglio SVG */}
              {settings.show3DCompositionPreview && preview3DData && (
                <g
                  id="sheet-axonometric-preview-card"
                  className="axonometric-preview-card select-none"
                >
                  {/* Sfondo e cornice squadrata della card sulla tavola (angoli retti, rx = 0) */}
                  <rect
                    x={activePreviewBox.x}
                    y={activePreviewBox.y}
                    width={activePreviewBox.width}
                    height={activePreviewBox.height}
                    fill={palette.paperBg}
                    stroke={palette.frameStroke}
                    strokeWidth={0.35}
                  />

                  {/* Barra di intestazione compatta (3.8 mm) e squadrata */}
                  <g
                    onPointerDown={handleStartCardDrag}
                    style={{ cursor: 'grab' }}
                  >
                    <rect
                      x={activePreviewBox.x}
                      y={activePreviewBox.y}
                      width={activePreviewBox.width}
                      height={3.8}
                      fill={palette.quadrantBadgeBg}
                      stroke="none"
                    />
                    <line
                      x1={activePreviewBox.x}
                      y1={activePreviewBox.y + 3.8}
                      x2={activePreviewBox.x + activePreviewBox.width}
                      y2={activePreviewBox.y + 3.8}
                      stroke={palette.frameStroke}
                      strokeWidth={0.25}
                    />
                    <text
                      x={activePreviewBox.x + 2.5}
                      y={activePreviewBox.y + 2.5}
                      fontSize={1.9}
                      fontFamily='"Inter", sans-serif'
                      fontWeight={600}
                      fill={palette.textPrimary}
                    >
                      Composizione 3D
                    </text>

                    {/* Pulsante chiusura squadrato (escluso da esportazioni vettoriali e raster) */}
                    <g
                      data-export-hide="true"
                      className="no-export cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateSettings({ show3DCompositionPreview: false });
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <rect
                        x={activePreviewBox.x + activePreviewBox.width - 4.2}
                        y={activePreviewBox.y + 0.4}
                        width={3.6}
                        height={3.0}
                        fill="transparent"
                      />
                      <text
                        x={activePreviewBox.x + activePreviewBox.width - 2.4}
                        y={activePreviewBox.y + 2.4}
                        fontSize={2.3}
                        fontFamily='"Inter", sans-serif'
                        fontWeight={600}
                        textAnchor="middle"
                        fill={palette.textSecondary}
                      >
                        ×
                      </text>
                    </g>
                  </g>

                  {/* Maschera di ritaglio (clipPath) che impedisce a qualsiasi elemento (solidi, piano di sezione, assi) di fuoriuscire dall'area grafica */}
                  <defs>
                    <clipPath id="axonometric-preview-viewport-clip">
                      <rect
                        x={activePreviewBox.x}
                        y={activePreviewBox.y + 3.8}
                        width={activePreviewBox.width}
                        height={Math.max(0, activePreviewBox.height - 3.8)}
                      />
                    </clipPath>
                  </defs>

                  {/* Viewport 3D rigorosamente ritagliato all'interno dei limiti della finestra */}
                  <g clipPath="url(#axonometric-preview-viewport-clip)">
                    {/* Spigoli nascosti (tratteggiati) solo se attivamente richiesti dalla modalità di visualizzazione */}
                    {(settings.visualStyle === 'wireframe' || settings.visualStyle === 'semi_transparent') &&
                      preview3DData.hiddenEdges &&
                      preview3DData.hiddenEdges.length > 0 && (
                        <g className="axonometric-hidden-edges">
                          {preview3DData.hiddenEdges.map((edge, hIdx) => (
                            <line
                              key={`prev_h_edge_${hIdx}`}
                              x1={edge.p0.x.toFixed(2)}
                              y1={edge.p0.y.toFixed(2)}
                              x2={edge.p1.x.toFixed(2)}
                              y2={edge.p1.y.toFixed(2)}
                              stroke={edge.color}
                              strokeWidth={edge.width}
                              strokeDasharray="1.2 0.8"
                              strokeLinecap="round"
                            />
                          ))}
                        </g>
                      )}

                    {/* Facce dei solidi piene e uniformi (POLIGONI N-GON: ZERO DIAGONALI INTERNE) */}
                    <g className="axonometric-polygons">
                      {(preview3DData.polygons || []).map((poly, pIdx) => (
                        <polygon
                          key={`prev_poly_${pIdx}`}
                          points={poly.points.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ')}
                          fill={poly.fill}
                        />
                      ))}
                    </g>

                    {/* Spigoli geometricamente reali visibili e contorni del taglio di sezione */}
                    <g className="axonometric-edges">
                      {preview3DData.edges.map((edge, eIdx) => (
                        <line
                          key={`prev_edge_${eIdx}`}
                          x1={edge.p0.x.toFixed(2)}
                          y1={edge.p0.y.toFixed(2)}
                          x2={edge.p1.x.toFixed(2)}
                          y2={edge.p1.y.toFixed(2)}
                          stroke={edge.color}
                          strokeWidth={edge.width}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>

                    {/* Piano di sezione semitrasparente perfettamente contenuto nella finestra */}
                    {preview3DData.sectionPlanes && preview3DData.sectionPlanes.length > 0 && (
                      <g className="axonometric-section-planes">
                        {preview3DData.sectionPlanes.map((plane, pIdx) => (
                          <g key={`prev_plane_${pIdx}`} className="axonometric-plane-group">
                            <polygon
                              points={plane.points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
                              fill={plane.fill}
                              stroke={plane.stroke}
                              strokeWidth={plane.strokeWidth}
                              strokeDasharray={plane.strokeDash}
                            />
                            {plane.label && plane.labelPos && (
                              <text
                                x={plane.labelPos.x.toFixed(2)}
                                y={plane.labelPos.y.toFixed(2)}
                                fontSize={2.1}
                                fontFamily='"IBM Plex Mono", monospace'
                                fontWeight={700}
                                fill={plane.stroke}
                                textAnchor="middle"
                                dominantBaseline="middle"
                              >
                                {plane.label}
                              </text>
                            )}
                          </g>
                        ))}
                      </g>
                    )}

                    {/* Mini assi cartesiani del triedro (X, Y, Z) */}
                    <g className="axonometric-axes">
                      {preview3DData.axes.map((ax, aIdx) => (
                        <React.Fragment key={`prev_ax_${aIdx}`}>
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
                          >
                            {ax.label}
                          </text>
                        </React.Fragment>
                      ))}
                    </g>
                  </g>

                  {/* Maniglia di ridimensionamento proporzionale (esclusa da export) */}
                  <g
                    data-export-hide="true"
                    className="no-export"
                    style={{ cursor: 'nwse-resize' }}
                    onPointerDown={handleStartCardResize}
                  >
                    <rect
                      x={activePreviewBox.x + activePreviewBox.width - 6}
                      y={activePreviewBox.y + activePreviewBox.height - 6}
                      width={6}
                      height={6}
                      fill="transparent"
                    />
                    <line
                      x1={activePreviewBox.x + activePreviewBox.width - 4.8}
                      y1={activePreviewBox.y + activePreviewBox.height - 1.2}
                      x2={activePreviewBox.x + activePreviewBox.width - 1.2}
                      y2={activePreviewBox.y + activePreviewBox.height - 4.8}
                      stroke={palette.frameStroke}
                      strokeWidth={0.35}
                      strokeLinecap="round"
                    />
                    <line
                      x1={activePreviewBox.x + activePreviewBox.width - 2.8}
                      y1={activePreviewBox.y + activePreviewBox.height - 1.2}
                      x2={activePreviewBox.x + activePreviewBox.width - 1.2}
                      y2={activePreviewBox.y + activePreviewBox.height - 2.8}
                      stroke={palette.frameStroke}
                      strokeWidth={0.35}
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              )}
            </svg>
          )}
          </div>
        </div>

        {/* Hovered Vertex correspondence toast */}
        {hoveredVertexLabel && (
          <div className="absolute bottom-3 left-3 px-3 py-1.5 bg-slate-900/90 text-white text-xs font-mono rounded-md shadow-sm pointer-events-none">
            Corrispondenza proiettiva attiva sul vertice{' '}
            <span className="text-sky-400 font-bold">
              {hoveredVertexLabel}&apos; / {hoveredVertexLabel}&apos;&apos; /{' '}
              {hoveredVertexLabel}&apos;&apos;&apos;
            </span>
          </div>
        )}

        {/* Firma identificativa dell'autore nello spazio grigio attorno alla tavola (Vista 2D) */}
        {!compactMode && (
          <AuthorSignature isDark={settings.visualStyle === 'blueprint'} />
        )}
      </div>
    </div>
  );
};
