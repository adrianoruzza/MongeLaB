/**
 * Engine per il posizionamento intelligente e dinamico delle etichette dei vertici (A', B', A''...)
 * nella Vista 2D e negli export CAD/PDF/SVG di MongeLab.
 *
 * Requisiti didattici e geometrici:
 * 1. Mantenere ogni lettera nelle immediate vicinanze del vertice a cui si riferisce.
 * 2. Evitare sovrapposizioni e collisioni con:
 *    - spigoli dei solidi (linee visibili, nascoste tratteggiate, assi di simmetria);
 *    - linee di proiezione e richiamo (tra PV, PO e PL);
 *    - linee di costruzione e ribaltamento (4° quadrante, archi di compasso, rette a 45°);
 *    - linee e contorni di sezione, tratteggi tecnici e tracce del piano di sezione;
 *    - altre etichette di vertici già posizionate.
 * 3. Provare automaticamente posizioni candidate radiali intorno al vertice (diagonali e cardinali),
 *    privilegiando sempre la posizione più vicina libera da interferenze con margine di sicurezza.
 * 4. Ricalcolo dinamico continuo su cambio solido, trasformazioni o zoom.
 */

export interface LineSegment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface VertexLabelPlacementItem<T = any> {
  key: string;
  plane: 'PO' | 'PV' | 'PL';
  anchorMm: { x: number; y: number };
  compositeText: string;
  letterSizeMm: number;
  items?: T[];
  isCoincident?: boolean;
  solidColor?: string;
  hasMultipleSolidsInGroup?: boolean;
}

export interface PlacedLabelGroup<T = any> {
  key: string;
  plane: 'PO' | 'PV' | 'PL';
  anchorMm: { x: number; y: number };
  labelPos: { x: number; y: number };
  bbox: { x1: number; y1: number; x2: number; y2: number };
  compositeText: string;
  isCoincident: boolean;
  hasMultipleSolidsInGroup: boolean;
  items: T[];
  offset: { dx: number; dy: number };
  isManual?: boolean;
}

export interface PlaneBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LabelPlacementOptions {
  planeBounds?: PlaneBounds;
  safetyMarginMm?: number; // Distanza minima libera di sicurezza tra etichetta e linee (default 0.70 mm)
  labelGapMm?: number;     // Distanza minima tra etichette adiacenti (default 0.75 mm)
  manualOffsets?: Record<string, { dx: number; dy: number }>;
}

/**
 * Calcola la larghezza approssimata del testo in millimetri reali sul foglio
 * tenendo conto delle proporzioni dei caratteri tipografici.
 */
export function estimateTextWidthMm(text: string, letterSizeMm: number): number {
  if (!text) return letterSizeMm * 0.6;
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/[ijlI1\.,;:'′″‴]/.test(ch)) {
      totalW += 0.28 * letterSizeMm;
    } else if (/[mwMW@#&≡]/.test(ch)) {
      totalW += 0.88 * letterSizeMm;
    } else if (/[ABCDEFGHJKLMNOPQRSTUVXYZ]/.test(ch)) {
      totalW += 0.68 * letterSizeMm;
    } else if (/[0-9]/.test(ch)) {
      totalW += 0.58 * letterSizeMm;
    } else {
      totalW += 0.54 * letterSizeMm;
    }
  }
  return Math.max(letterSizeMm * 0.7, totalW);
}

/**
 * Algoritmo Liang-Barsky per verificare se un segmento [p1 -> p2] interseca
 * un rettangolo ad assi allineati [bMinX, bMinY, bMaxX, bMaxY].
 */
export function segmentIntersectsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bMinX: number,
  bMinY: number,
  bMaxX: number,
  bMaxY: number
): boolean {
  // 1. Verifica immediata se almeno uno dei vertici è dentro il box
  if (x1 >= bMinX && x1 <= bMaxX && y1 >= bMinY && y1 <= bMaxY) return true;
  if (x2 >= bMinX && x2 <= bMaxX && y2 >= bMinY && y2 <= bMaxY) return true;

  // 2. Verifica se il segmento è completamente esterno a uno dei semipiani
  if (Math.max(x1, x2) < bMinX || Math.min(x1, x2) > bMaxX) return false;
  if (Math.max(y1, y2) < bMinY || Math.min(y1, y2) > bMaxY) return false;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let u1 = 0;
  let u2 = 1;

  // Bordo sinistro
  let p = -dx;
  let q = x1 - bMinX;
  if (p === 0) {
    if (q < 0) return false;
  } else {
    const t = q / p;
    if (p < 0) {
      if (t > u2) return false;
      if (t > u1) u1 = t;
    } else {
      if (t < u1) return false;
      if (t < u2) u2 = t;
    }
  }

  // Bordo destro
  p = dx;
  q = bMaxX - x1;
  if (p === 0) {
    if (q < 0) return false;
  } else {
    const t = q / p;
    if (p < 0) {
      if (t > u2) return false;
      if (t > u1) u1 = t;
    } else {
      if (t < u1) return false;
      if (t < u2) u2 = t;
    }
  }

  // Bordo inferiore (bMinY)
  p = -dy;
  q = y1 - bMinY;
  if (p === 0) {
    if (q < 0) return false;
  } else {
    const t = q / p;
    if (p < 0) {
      if (t > u2) return false;
      if (t > u1) u1 = t;
    } else {
      if (t < u1) return false;
      if (t < u2) u2 = t;
    }
  }

  // Bordo superiore (bMaxY)
  p = dy;
  q = bMaxY - y1;
  if (p === 0) {
    if (q < 0) return false;
  } else {
    const t = q / p;
    if (p < 0) {
      if (t > u2) return false;
      if (t > u1) u1 = t;
    } else {
      if (t < u1) return false;
      if (t < u2) u2 = t;
    }
  }

  return u1 <= u2;
}

/**
 * Distanza minima da un punto P a un segmento AB.
 */
function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(px - ax, py - ay);

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

// Direzioni radiali candidate ordinate per preferenza nel disegno tecnico descrittivo
// Nota sulle coordinate SVG: Y cresce verso il basso!
// Un angolo geometrico standard θ (con 0 = destra, 90° = alto) si traduce in:
// dx = cos(θ), dy = -sin(θ)
const CANDIDATE_ANGLES_RAD = [
  // 1. Alto a destra (quadrante I - posizione standard canonica nel disegno tecnico)
  (45 * Math.PI) / 180,
  (35 * Math.PI) / 180,
  (55 * Math.PI) / 180,
  (25 * Math.PI) / 180,
  (65 * Math.PI) / 180,

  // 2. Alto a sinistra (quadrante II)
  (135 * Math.PI) / 180,
  (125 * Math.PI) / 180,
  (145 * Math.PI) / 180,
  (115 * Math.PI) / 180,
  (155 * Math.PI) / 180,

  // 3. Basso a destra (quadrante IV)
  (315 * Math.PI) / 180,
  (305 * Math.PI) / 180,
  (325 * Math.PI) / 180,
  (295 * Math.PI) / 180,
  (335 * Math.PI) / 180,

  // 4. Basso a sinistra (quadrante III)
  (225 * Math.PI) / 180,
  (215 * Math.PI) / 180,
  (235 * Math.PI) / 180,
  (205 * Math.PI) / 180,
  (245 * Math.PI) / 180,

  // 5. Direzioni cardinali
  (90 * Math.PI) / 180,   // Alto puro
  (0 * Math.PI) / 180,    // Destra pura
  (270 * Math.PI) / 180,  // Basso puro
  (180 * Math.PI) / 180,  // Sinistra pura

  // 6. Angoli intermedi di scorrimento fine
  (15 * Math.PI) / 180,
  (75 * Math.PI) / 180,
  (105 * Math.PI) / 180,
  (165 * Math.PI) / 180,
  (195 * Math.PI) / 180,
  (255 * Math.PI) / 180,
  (285 * Math.PI) / 180,
  (345 * Math.PI) / 180,
];

/**
 * Posiziona un insieme di gruppi di etichette per un dato piano di proiezione (PO, PV o PL),
 * verificando collisioni e interferenze contro tutti i segmenti della scena e contro
 * le altre etichette già posizionate. Supporta offset manuali preservati dall'utente.
 */
export function placeVertexLabelsForPlane<T = any>(
  groups: VertexLabelPlacementItem<T>[],
  obstacles: LineSegment2D[],
  options?: LabelPlacementOptions
): PlacedLabelGroup<T>[] {
  const safetyMargin = options?.safetyMarginMm ?? 0.70;
  const labelGap = options?.labelGapMm ?? 0.75;
  const bounds = options?.planeBounds;
  const manualOffsets = options?.manualOffsets;

  // Ordina i gruppi in modo stabile (dall'alto in basso, da sinistra a destra)
  const sortedGroups = [...groups].sort(
    (a, b) => a.anchorMm.y - b.anchorMm.y || a.anchorMm.x - b.anchorMm.x
  );

  const placed: PlacedLabelGroup<T>[] = [];

  for (const grp of sortedGroups) {
    const letterHeight = grp.letterSizeMm;
    const textWidth = estimateTextWidthMm(grp.compositeText, letterHeight);
    const textHeight = letterHeight;

    // Se l'utente ha posizionato manualmente questa etichetta, applica direttamente l'offset memorizzato
    const manualOffset =
      manualOffsets?.[grp.key] ??
      (grp.items && grp.items.length === 1
        ? manualOffsets?.[`${grp.plane}_item_${(grp.items[0] as any).solidId}_${(grp.items[0] as any).rawLabel}`]
        : undefined);
    if (manualOffset) {
      let labelPosX = grp.anchorMm.x + manualOffset.dx;
      let labelPosY = grp.anchorMm.y + manualOffset.dy;
      if (bounds) {
        labelPosX = Math.max(bounds.minX, Math.min(bounds.maxX - textWidth, labelPosX));
        labelPosY = Math.max(bounds.minY + textHeight * 0.82, Math.min(bounds.maxY, labelPosY));
      }
      const labelPos = {
        x: labelPosX,
        y: labelPosY,
      };
      const bbox = {
        x1: labelPos.x,
        y1: labelPos.y - textHeight * 0.82,
        x2: labelPos.x + textWidth,
        y2: labelPos.y + textHeight * 0.18,
      };
      placed.push({
        key: grp.key,
        plane: grp.plane,
        anchorMm: grp.anchorMm,
        labelPos,
        bbox,
        compositeText: grp.compositeText,
        isCoincident: Boolean(grp.isCoincident),
        hasMultipleSolidsInGroup: Boolean(grp.hasMultipleSolidsInGroup),
        items: grp.items ?? [],
        offset: manualOffset,
        isManual: true,
      });
      continue;
    }

    // Raccoglie gli angoli delle linee incidenti/uscenti da questo vertice (spigoli o linee di richiamo)
    const outgoingAngles: number[] = [];
    for (const seg of obstacles) {
      const d1 = Math.hypot(seg.x1 - grp.anchorMm.x, seg.y1 - grp.anchorMm.y);
      const d2 = Math.hypot(seg.x2 - grp.anchorMm.x, seg.y2 - grp.anchorMm.y);
      if (d1 < 0.6) {
        outgoingAngles.push(Math.atan2(-(seg.y2 - grp.anchorMm.y), seg.x2 - grp.anchorMm.x));
      } else if (d2 < 0.6) {
        outgoingAngles.push(Math.atan2(-(seg.y1 - grp.anchorMm.y), seg.x1 - grp.anchorMm.x));
      }
    }

    // Distanze radiali candidate scalari: vicinissimo (Tier 1), scostamento fine (Tier 2/3), decongestione (Tier 4)
    const baseDist = Math.max(1.3, letterHeight * 0.55);
    const distanceTiers = [
      baseDist,             // Tier 1: vicinissimo al vertice (preferito, ~1.4 mm)
      baseDist + 1.2,       // Tier 2: lieve scostamento di sicurezza (~2.6 mm)
      baseDist + 2.5,       // Tier 3: allontanamento per nodi densi (~3.9 mm)
      baseDist + 4.0,       // Tier 4: allontanamento controllato per forte congestione (~5.4 mm)
    ];

    interface CandidateEvaluation {
      offset: { dx: number; dy: number };
      labelPos: { x: number; y: number };
      bbox: { x1: number; y1: number; x2: number; y2: number };
      tierIndex: number;
      angleIndex: number;
      isCollisionFree: boolean;
      minClearanceMm: number;
      intersectCount: number;
      score: number;
    }

    let bestCandidate: CandidateEvaluation | null = null;

    for (let tierIdx = 0; tierIdx < distanceTiers.length; tierIdx++) {
      const dist = distanceTiers[tierIdx];
      let tierFoundFree = false;

      for (let angleIdx = 0; angleIdx < CANDIDATE_ANGLES_RAD.length; angleIdx++) {
        const theta = CANDIDATE_ANGLES_RAD[angleIdx];
        const ux = Math.cos(theta);
        const uy = -Math.sin(theta); // coordinata Y di SVG verso il basso

        // Posizionamento del centro della scatola di testo
        const cx = grp.anchorMm.x + ux * (textWidth * 0.5 + dist);
        const cy = grp.anchorMm.y + uy * (textHeight * 0.5 + dist);

        const x1 = cx - textWidth * 0.5;
        const x2 = cx + textWidth * 0.5;
        const y1 = cy - textHeight * 0.5;
        const y2 = cy + textHeight * 0.5;

        const candidateBbox = { x1, y1, x2, y2 };

        // Test confini del piano: evita che un'etichetta esca dal proprio quadrante
        if (bounds) {
          if (
            candidateBbox.x1 < bounds.minX ||
            candidateBbox.x2 > bounds.maxX ||
            candidateBbox.y1 < bounds.minY ||
            candidateBbox.y2 > bounds.maxY
          ) {
            continue;
          }
        }

        // Test collisione con altre etichette già posizionate (incluse quelle manuali)
        let overlapsOtherLabel = false;
        for (const other of placed) {
          const ox = Math.max(
            0,
            Math.min(candidateBbox.x2 + labelGap, other.bbox.x2 + labelGap) -
              Math.max(candidateBbox.x1 - labelGap, other.bbox.x1 - labelGap)
          );
          const oy = Math.max(
            0,
            Math.min(candidateBbox.y2 + labelGap, other.bbox.y2 + labelGap) -
              Math.max(candidateBbox.y1 - labelGap, other.bbox.y1 - labelGap)
          );
          if (ox > 0 && oy > 0) {
            overlapsOtherLabel = true;
            break;
          }
        }
        if (overlapsOtherLabel) {
          continue;
        }

        // Test se la direzione candidata corre parallelamente sopra una linea uscente dal vertice
        let isDirectlyAlongOutgoingLine = false;
        let minAngleToOutgoing = Infinity;
        for (const outA of outgoingAngles) {
          let diff = Math.abs(theta - outA);
          while (diff > Math.PI) diff = Math.abs(diff - 2 * Math.PI);
          if (diff < minAngleToOutgoing) minAngleToOutgoing = diff;
          if (diff < 0.28) { // meno di ~16°: la linea passa dritto sotto l'etichetta
            isDirectlyAlongOutgoingLine = true;
          }
        }

        // Test collisione con ostacoli (linee geometriche, assi, sezioni, tratteggi, proiezioni)
        const expandedBbox = {
          minX: candidateBbox.x1 - safetyMargin,
          maxX: candidateBbox.x2 + safetyMargin,
          minY: candidateBbox.y1 - safetyMargin,
          maxY: candidateBbox.y2 + safetyMargin,
        };

        let hasSegmentCollision = isDirectlyAlongOutgoingLine;
        let intersectCount = isDirectlyAlongOutgoingLine ? 1 : 0;
        let minClearance = Infinity;

        for (const seg of obstacles) {
          let sx1 = seg.x1;
          let sy1 = seg.y1;
          let sx2 = seg.x2;
          let sy2 = seg.y2;

          const d1 = Math.hypot(sx1 - grp.anchorMm.x, sy1 - grp.anchorMm.y);
          const d2 = Math.hypot(sx2 - grp.anchorMm.x, sy2 - grp.anchorMm.y);
          const segLen = Math.hypot(sx2 - sx1, sy2 - sy1);

          if (segLen > 0.05) {
            // Trimma la parte iniziale della linea uscente dall'ancora per non creare falsi positivi
            // nel punto esatto di confluenza, controllando però se continua dentro il box
            if (d1 < 0.6) {
              const trim = Math.min(dist * 0.75, segLen * 0.6);
              sx1 += ((sx2 - sx1) / segLen) * trim;
              sy1 += ((sy2 - sy1) / segLen) * trim;
            } else if (d2 < 0.6) {
              const trim = Math.min(dist * 0.75, segLen * 0.6);
              sx2 -= ((sx2 - sx1) / segLen) * trim;
              sy2 -= ((sy2 - sy1) / segLen) * trim;
            }
          }

          if (
            segmentIntersectsBox(
              sx1,
              sy1,
              sx2,
              sy2,
              expandedBbox.minX,
              expandedBbox.minY,
              expandedBbox.maxX,
              expandedBbox.maxY
            )
          ) {
            hasSegmentCollision = true;
            intersectCount++;
          }

          const dToSeg = distancePointToSegment(cx, cy, sx1, sy1, sx2, sy2);
          if (dToSeg < minClearance) {
            minClearance = dToSeg;
          }
        }

        // Posizione di baseline per il testo SVG (ancoraggio a sinistra)
        const labelPos = {
          x: candidateBbox.x1,
          y: candidateBbox.y1 + textHeight * 0.82,
        };

        const offset = {
          dx: labelPos.x - grp.anchorMm.x,
          dy: labelPos.y - grp.anchorMm.y,
        };

        const isCollisionFree = !hasSegmentCollision && !overlapsOtherLabel;

        // Punteggio didattico: favorisce la vicinanza (Tier 1), assenza di collisioni,
        // orientamento convenzionale e massima clearance dalle linee
        let score = 0;
        if (isCollisionFree) {
          score += 3000;
          score -= tierIdx * 350; // Forte preferenza per essere vicino al vertice
          score -= angleIdx * 6;  // Preferenza per posizioni canoniche (in alto a destra, poi in alto a sinistra)
          score += Math.min(30, minClearance * 8); // Bonus clearance
          if (minAngleToOutgoing > 0.6) {
            score += 150; // Bonus aria aperta
          }
        } else {
          score -= 1000 + intersectCount * 500 + tierIdx * 150 + angleIdx * 5;
          score += minClearance * 10;
        }

        const candidateEval: CandidateEvaluation = {
          offset,
          labelPos,
          bbox: candidateBbox,
          tierIndex: tierIdx,
          angleIndex: angleIdx,
          isCollisionFree,
          minClearanceMm: minClearance,
          intersectCount,
          score,
        };

        if (bestCandidate === null || candidateEval.score > bestCandidate.score) {
          bestCandidate = candidateEval;
        }

        if (isCollisionFree) {
          tierFoundFree = true;
        }
      }

      if (tierFoundFree) {
        break;
      }
    }

    let chosen = bestCandidate;
    if (!chosen) {
      const fallbackX = bounds
        ? Math.max(bounds.minX, Math.min(bounds.maxX - textWidth, grp.anchorMm.x + baseDist))
        : grp.anchorMm.x + baseDist;
      const fallbackY = bounds
        ? Math.max(bounds.minY, Math.min(bounds.maxY - textHeight, grp.anchorMm.y - baseDist))
        : grp.anchorMm.y - baseDist;

      chosen = {
        offset: { dx: fallbackX - grp.anchorMm.x, dy: fallbackY + textHeight * 0.82 - grp.anchorMm.y },
        labelPos: {
          x: fallbackX,
          y: fallbackY + textHeight * 0.82,
        },
        bbox: {
          x1: fallbackX,
          y1: fallbackY,
          x2: fallbackX + textWidth,
          y2: fallbackY + textHeight,
        },
        tierIndex: 0,
        angleIndex: 0,
        isCollisionFree: false,
        minClearanceMm: 0,
        intersectCount: 0,
        score: 0,
      };
    } else if (bounds) {
      // Garanzia finale: il riquadro dell'etichetta rispetta rigorosamente i limiti del foglio e della squadratura
      const clampedX1 = Math.max(bounds.minX, Math.min(bounds.maxX - textWidth, chosen.bbox.x1));
      const clampedY1 = Math.max(bounds.minY, Math.min(bounds.maxY - textHeight, chosen.bbox.y1));
      chosen.bbox.x1 = clampedX1;
      chosen.bbox.x2 = clampedX1 + textWidth;
      chosen.bbox.y1 = clampedY1;
      chosen.bbox.y2 = clampedY1 + textHeight;
      chosen.labelPos.x = clampedX1;
      chosen.labelPos.y = clampedY1 + textHeight * 0.82;
    }

    const placedGrp: PlacedLabelGroup<T> = {
      key: grp.key,
      plane: grp.plane,
      anchorMm: grp.anchorMm,
      labelPos: chosen.labelPos,
      bbox: chosen.bbox,
      compositeText: grp.compositeText,
      isCoincident: Boolean(grp.isCoincident),
      hasMultipleSolidsInGroup: Boolean(grp.hasMultipleSolidsInGroup),
      items: grp.items ?? [],
      offset: chosen.offset,
      isManual: false,
    };

    placed.push(placedGrp);
  }

  return placed;
}

export interface CollectAllObstaclesArgs {
  plane: 'PO' | 'PV' | 'PL';
  polylines: {
    plane: string;
    points: { x: number; y: number }[];
    visibility?: string;
    isSectionedPortion?: boolean;
  }[];
  projection: {
    sectionResult?: {
      hasIntersection?: boolean;
      sections?: {
        solidId: string;
        projectedPO: { x: number; y: number }[];
        projectedPV: { x: number; y: number }[];
        projectedPL: { x: number; y: number }[];
        projectedHatchPO: { p0: { x: number; y: number }; p1: { x: number; y: number } }[];
        projectedHatchPV: { p0: { x: number; y: number }; p1: { x: number; y: number } }[];
        projectedHatchPL: { p0: { x: number; y: number }; p1: { x: number; y: number } }[];
      }[];
    } | null;
  };
  constructionElements?: {
    verticalLines?: { x1: number; y1: number; x2: number; y2: number }[];
    horizontalLines?: { x1: number; y1: number; x2: number; y2: number }[];
    poToAxisLines?: { x1: number; y1: number; x2: number; y2: number }[];
    axisToPlLines?: { x1: number; y1: number; x2: number; y2: number }[];
  } | null;
  sectionConstructionElements?: {
    verticalLines?: { x1: number; y1: number; x2: number; y2: number }[];
    horizontalLines?: { x1: number; y1: number; x2: number; y2: number }[];
    poToAxisLines?: { x1: number; y1: number; x2: number; y2: number }[];
    axisToPlLines?: { x1: number; y1: number; x2: number; y2: number }[];
  } | null;
  squadraturaTrace?: {
    pointsMm?: { x: number; y: number }[];
  } | null;
  trueSectionResult?: {
    hasTrueShape?: boolean;
    tracePOLineSheetMm?: { p0: { x: number; y: number }; p1: { x: number; y: number } } | null;
    rebatedTraceLineSheetMm?: { p0: { x: number; y: number }; p1: { x: number; y: number } } | null;
    poToTraceLinesSheetMm?: { from: { x: number; y: number }; to: { x: number; y: number } }[] | null;
    rebatedExtensionLinesSheetMm?: { from: { x: number; y: number }; to: { x: number; y: number } }[] | null;
    pvExtensionLinesSheetMm?: { from: { x: number; y: number }; to: { x: number; y: number } }[] | null;
    polygons?: {
      vertices: { sheetMm: { x: number; y: number } }[];
      hatchSegmentsSheetMm: { p0: { x: number; y: number }; p1: { x: number; y: number } }[];
    }[];
  } | null;
  originX: number;
  originY: number;
  frameX: number;
  frameY: number;
  frameWidth: number;
  frameHeight: number;
  triedroSize: number;
  toSheetMm: (tx: number, ty: number) => { x: number; y: number };
  planeUVToSheetXY: (planeId: 'PO' | 'PV' | 'PL', pt: { x: number; y: number }, s: number) => { x: number; y: number };
  showSectionedPart?: boolean;
  showHiddenLines?: boolean;
  showConstructionLines?: boolean;
  showSectionContours?: boolean;
  showTrueSectionShape?: boolean;
}

/**
 * Raccoglie tutti i segmenti d'ostacolo presenti in un dato piano di proiezione:
 * - Spigoli delle figure (visibili, nascosti, assi di simmetria);
 * - Linee di proiezione e costruzione (verticali, orizzontali, richiami);
 * - Sezioni (contorni marcati e tratteggi tecnici);
 * - Traccia del piano secante;
 * - Costruzioni della vera forma della sezione;
 * - Assi cartesiani principali (Linea di Terra e asse verticale).
 */
export function collectAllPlaneObstacles(args: CollectAllObstaclesArgs): LineSegment2D[] {
  const {
    plane,
    polylines,
    projection,
    constructionElements,
    sectionConstructionElements,
    squadraturaTrace,
    trueSectionResult,
    originX,
    originY,
    frameX,
    frameY,
    frameWidth,
    frameHeight,
    triedroSize,
    toSheetMm,
    planeUVToSheetXY,
    showSectionedPart = true,
    showHiddenLines = true,
    showConstructionLines = true,
    showSectionContours = true,
    showTrueSectionShape = false,
  } = args;

  const obstacles: LineSegment2D[] = [];

  // 1. Spigoli del solido nel piano specificato
  for (const poly of polylines) {
    if (poly.plane !== plane || poly.points.length < 2) continue;
    if (poly.isSectionedPortion && !showSectionedPart) continue;
    if (poly.visibility === 'hidden' && !showHiddenLines) continue;

    for (let i = 0; i < poly.points.length - 1; i++) {
      const s0 = planeUVToSheetXY(plane, poly.points[i], triedroSize);
      const s1 = planeUVToSheetXY(plane, poly.points[i + 1], triedroSize);
      const m0 = toSheetMm(s0.x, s0.y);
      const m1 = toSheetMm(s1.x, s1.y);
      obstacles.push({ x1: m0.x, y1: m0.y, x2: m1.x, y2: m1.y });
    }
  }

  // 2. Linee e tratteggi della sezione
  if (showSectionContours && projection.sectionResult?.hasIntersection && projection.sectionResult.sections) {
    for (const sec of projection.sectionResult.sections) {
      const rawPts =
        plane === 'PO'
          ? sec.projectedPO
          : plane === 'PV'
          ? sec.projectedPV
          : sec.projectedPL;
      if (rawPts && rawPts.length >= 3) {
        for (let i = 0; i < rawPts.length; i++) {
          const j = (i + 1) % rawPts.length;
          const s0 = planeUVToSheetXY(plane, rawPts[i], triedroSize);
          const s1 = planeUVToSheetXY(plane, rawPts[j], triedroSize);
          const m0 = toSheetMm(s0.x, s0.y);
          const m1 = toSheetMm(s1.x, s1.y);
          obstacles.push({ x1: m0.x, y1: m0.y, x2: m1.x, y2: m1.y });
        }
      }

      const hatchSegs =
        plane === 'PO'
          ? sec.projectedHatchPO
          : plane === 'PV'
          ? sec.projectedHatchPV
          : sec.projectedHatchPL;
      if (hatchSegs) {
        for (const seg of hatchSegs) {
          const s0 = planeUVToSheetXY(plane, seg.p0, triedroSize);
          const s1 = planeUVToSheetXY(plane, seg.p1, triedroSize);
          const m0 = toSheetMm(s0.x, s0.y);
          const m1 = toSheetMm(s1.x, s1.y);
          obstacles.push({ x1: m0.x, y1: m0.y, x2: m1.x, y2: m1.y });
        }
      }
    }
  }

  // 3. Linee di costruzione e raggi proiettanti
  if (showConstructionLines) {
    const constrList = [constructionElements, sectionConstructionElements];
    for (const ce of constrList) {
      if (!ce) continue;

      if (ce.verticalLines) {
        for (const vl of ce.verticalLines) {
          if (plane === 'PV') {
            const yTop = Math.min(vl.y1, vl.y2);
            const yBot = Math.min(originY, Math.max(vl.y1, vl.y2));
            if (yBot > yTop + 0.1) obstacles.push({ x1: vl.x1, y1: yTop, x2: vl.x2, y2: yBot });
          } else if (plane === 'PO') {
            const yTop = Math.max(originY, Math.min(vl.y1, vl.y2));
            const yBot = Math.max(vl.y1, vl.y2);
            if (yBot > yTop + 0.1) obstacles.push({ x1: vl.x1, y1: yTop, x2: vl.x2, y2: yBot });
          }
        }
      }

      if (ce.horizontalLines) {
        for (const hl of ce.horizontalLines) {
          if (plane === 'PV') {
            const xLeft = Math.min(hl.x1, hl.x2);
            const xRight = Math.min(originX, Math.max(hl.x1, hl.x2));
            if (xRight > xLeft + 0.1) obstacles.push({ x1: xLeft, y1: hl.y1, x2: xRight, y2: hl.y2 });
          } else if (plane === 'PL') {
            const xLeft = Math.max(originX, Math.min(hl.x1, hl.x2));
            const xRight = Math.max(hl.x1, hl.x2);
            if (xRight > xLeft + 0.1) obstacles.push({ x1: xLeft, y1: hl.y1, x2: xRight, y2: hl.y2 });
          }
        }
      }

      if (plane === 'PO' && ce.poToAxisLines) {
        for (const pl of ce.poToAxisLines) {
          obstacles.push({ x1: pl.x1, y1: pl.y1, x2: pl.x2, y2: pl.y2 });
        }
      }

      if (plane === 'PL' && ce.axisToPlLines) {
        for (const al of ce.axisToPlLines) {
          obstacles.push({ x1: al.x1, y1: al.y1, x2: al.x2, y2: al.y2 });
        }
      }
    }
  }

  // 4. Assi di riferimento principali del triedro di Monge
  // Linea di Terra
  if (plane === 'PV' || plane === 'PO') {
    obstacles.push({ x1: frameX, y1: originY, x2: originX, y2: originY });
  } else if (plane === 'PL') {
    obstacles.push({ x1: originX, y1: originY, x2: frameX + frameWidth, y2: originY });
  }

  // Asse verticale di separazione piani
  if (plane === 'PV' || plane === 'PL') {
    obstacles.push({ x1: originX, y1: frameY, x2: originX, y2: originY });
  } else if (plane === 'PO') {
    obstacles.push({ x1: originX, y1: originY, x2: originX, y2: frameY + frameHeight });
  }

  // 5. Traccia del piano secante
  if (squadraturaTrace?.pointsMm && squadraturaTrace.pointsMm.length >= 2) {
    const pts = squadraturaTrace.pointsMm;
    for (let i = 0; i < pts.length - 1; i++) {
      obstacles.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y });
    }
  }

  // 6. Costruzioni della Vera Forma della Sezione
  if (showTrueSectionShape && trueSectionResult?.hasTrueShape) {
    if (plane === 'PO') {
      if (trueSectionResult.tracePOLineSheetMm) {
        obstacles.push({
          x1: trueSectionResult.tracePOLineSheetMm.p0.x,
          y1: trueSectionResult.tracePOLineSheetMm.p0.y,
          x2: trueSectionResult.tracePOLineSheetMm.p1.x,
          y2: trueSectionResult.tracePOLineSheetMm.p1.y,
        });
      }
      if (trueSectionResult.poToTraceLinesSheetMm) {
        for (const line of trueSectionResult.poToTraceLinesSheetMm) {
          obstacles.push({ x1: line.from.x, y1: line.from.y, x2: line.to.x, y2: line.to.y });
        }
      }
    } else if (plane === 'PV') {
      if (trueSectionResult.rebatedTraceLineSheetMm) {
        obstacles.push({
          x1: trueSectionResult.rebatedTraceLineSheetMm.p0.x,
          y1: trueSectionResult.rebatedTraceLineSheetMm.p0.y,
          x2: trueSectionResult.rebatedTraceLineSheetMm.p1.x,
          y2: trueSectionResult.rebatedTraceLineSheetMm.p1.y,
        });
      }
      if (trueSectionResult.rebatedExtensionLinesSheetMm) {
        for (const line of trueSectionResult.rebatedExtensionLinesSheetMm) {
          obstacles.push({ x1: line.from.x, y1: line.from.y, x2: line.to.x, y2: line.to.y });
        }
      }
      if (trueSectionResult.pvExtensionLinesSheetMm) {
        for (const line of trueSectionResult.pvExtensionLinesSheetMm) {
          obstacles.push({ x1: line.from.x, y1: line.from.y, x2: line.to.x, y2: line.to.y });
        }
      }
      if (trueSectionResult.polygons) {
        for (const poly of trueSectionResult.polygons) {
          for (let i = 0; i < poly.vertices.length; i++) {
            const j = (i + 1) % poly.vertices.length;
            obstacles.push({
              x1: poly.vertices[i].sheetMm.x,
              y1: poly.vertices[i].sheetMm.y,
              x2: poly.vertices[j].sheetMm.x,
              y2: poly.vertices[j].sheetMm.y,
            });
          }
          for (const seg of poly.hatchSegmentsSheetMm) {
            obstacles.push({ x1: seg.p0.x, y1: seg.p0.y, x2: seg.p1.x, y2: seg.p1.y });
          }
        }
      }
    }
  }

  return obstacles;
}
