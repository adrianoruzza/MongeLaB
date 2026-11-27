import {
  OrthographicProjectionResult,
  ProjectionPlaneId,
  ProjectionRenderSettings,
  SectionIntersectionPolygon,
  SectionResult,
  SolidInstance,
  TrueSectionPolygon,
  TrueSectionResult,
  TrueSectionVertex,
  Vec2,
  Vec3,
} from '../types/geometry';
import {
  vec3Add,
  vec3Cross,
  vec3Dot,
  vec3Length,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
} from './transforms3d';
import { TRIEDRO_PLANES, planeUVToSheetXY } from './triedro';

export interface SquadraturaSheetBounds {
  frameX: number;
  frameY: number;
  frameWidth: number;
  frameHeight: number;
  originX: number;
  originY: number;
  quadrantSpanMm: number;
  triedroSize: number;
}

/**
 * Calcola l'area tridimensionale esatta di un poligono planare 3D nello spazio (Formula di Newell).
 */
export function computePolygon3DArea(vertices: Vec3[]): number {
  const n = vertices.length;
  if (n < 3) return 0;
  let ax = 0;
  let ay = 0;
  let az = 0;
  for (let i = 0; i < n; i++) {
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    ax += curr.y * next.z - curr.z * next.y;
    ay += curr.z * next.x - curr.x * next.z;
    az += curr.x * next.y - curr.y * next.x;
  }
  return 0.5 * Math.hypot(ax, ay, az);
}

/**
 * Calcola l'area 2D esatta di un poligono (Shoelace formula).
 */
export function computePolygon2DArea(vertices: Vec2[]): number {
  const n = vertices.length;
  if (n < 3) return 0;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    area += curr.x * next.y - curr.y * next.x;
  }
  return Math.abs(area) * 0.5;
}

/**
 * Calcola la lunghezza euclidea di tutti i lati di un poligono 3D.
 */
export function computePolygon3DEdgeLengths(vertices: Vec3[]): number[] {
  const n = vertices.length;
  if (n < 2) return [];
  const lengths: number[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = vertices[i];
    const p1 = vertices[(i + 1) % n];
    lengths.push(vec3Length(vec3Sub(p1, p0)));
  }
  return lengths;
}

/**
 * Calcola la lunghezza di tutti i lati di un poligono 2D.
 */
export function computePolygon2DEdgeLengths(vertices: Vec2[]): number[] {
  const n = vertices.length;
  if (n < 2) return [];
  const lengths: number[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = vertices[i];
    const p1 = vertices[(i + 1) % n];
    lengths.push(Math.hypot(p1.x - p0.x, p1.y - p0.y));
  }
  return lengths;
}

/**
 * Calcola gli angoli interni (in gradi) tra lati consecutivi di un poligono 3D.
 */
export function computePolygon3DAnglesDeg(vertices: Vec3[]): number[] {
  const n = vertices.length;
  if (n < 3) return [];
  const angles: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const v1 = vec3Normalize(vec3Sub(prev, curr));
    const v2 = vec3Normalize(vec3Sub(next, curr));
    const dot = Math.max(-1, Math.min(1, vec3Dot(v1, v2)));
    angles.push((Math.acos(dot) * 180) / Math.PI);
  }
  return angles;
}

/**
 * Calcola gli angoli interni (in gradi) tra lati consecutivi di un poligono 2D.
 */
export function computePolygon2DAnglesDeg(vertices: Vec2[]): number[] {
  const n = vertices.length;
  if (n < 3) return [];
  const angles: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const dx1 = prev.x - curr.x;
    const dy1 = prev.y - curr.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const l1 = Math.hypot(dx1, dy1) || 1;
    const l2 = Math.hypot(dx2, dy2) || 1;
    const dot = Math.max(-1, Math.min(1, (dx1 * dx2 + dy1 * dy2) / (l1 * l2)));
    angles.push((Math.acos(dot) * 180) / Math.PI);
  }
  return angles;
}

/**
 * Genera segmenti di tratteggio tecnico a 45° contenuti all'interno di un poligono 2D (in mm del foglio).
 */
export function generate2DHatchingInPolygon(
  polygon: Vec2[],
  spacingMm = 3,
  angleDeg = 45
): { p0: Vec2; p1: Vec2 }[] {
  const n = polygon.length;
  if (n < 3) return [];

  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const perpX = -sinA;
  const perpY = cosA;

  let minProj = Infinity;
  let maxProj = -Infinity;
  for (const pt of polygon) {
    const proj = pt.x * perpX + pt.y * perpY;
    if (proj < minProj) minProj = proj;
    if (proj > maxProj) maxProj = proj;
  }

  const hatchSegments: { p0: Vec2; p1: Vec2 }[] = [];
  const startP = Math.floor(minProj / spacingMm) * spacingMm;

  for (let pVal = startP; pVal <= maxProj; pVal += spacingMm) {
    const intersections: { t: number; pt: Vec2 }[] = [];

    for (let i = 0; i < n; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % n];
      const valA = a.x * perpX + a.y * perpY;
      const valB = b.x * perpX + b.y * perpY;

      if ((valA <= pVal && valB >= pVal) || (valB <= pVal && valA >= pVal)) {
        const denom = valB - valA;
        if (Math.abs(denom) > 1e-6) {
          const u = (pVal - valA) / denom;
          const ix = a.x + u * (b.x - a.x);
          const iy = a.y + u * (b.y - a.y);
          const t = ix * cosA + iy * sinA;
          intersections.push({ t, pt: { x: ix, y: iy } });
        }
      }
    }

    if (intersections.length >= 2) {
      intersections.sort((a, b) => a.t - b.t);
      for (let j = 0; j + 1 < intersections.length; j += 2) {
        const p0 = intersections[j].pt;
        const p1 = intersections[j + 1].pt;
        if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.4) {
          hatchSegments.push({ p0, p1 });
        }
      }
    }
  }

  return hatchSegments;
}

/**
 * Calcola rigorosamente la Vera Forma della Sezione (True Shape of the Cross-Section)
 * eseguendo il ribaltamento geometrico del piano secante sul Piano Verticale (PV)
 * secondo le regole e i procedimenti della Geometria Descrittiva (Metodo di Monge):
 *
 * 1. Individuazione dei vertici di partenza su PO:
 *    Da ciascun vertice della sezione su PO parte una linea di costruzione rettilinea,
 *    continua, sottile e di colore violetto, diretta verso la traccia del piano sul PO (t'α).
 * 2. Primo tratto rettilineo:
 *    Le linee incontrano la traccia t'α nel punto T_PO, riferimento per il ribaltamento.
 * 3. Ribaltamento mediante semicirconferenze col compasso:
 *    Il punto di intersezione Vα tra la traccia t'α e la Linea di Terra (LT) è il centro geometrico
 *    degli archi di ribaltamento. Da tale centro partono gli archi di cerchio con raggio pari
 *    all'aggetto del punto fino a incontrare la traccia ribaltata del piano sul PV (t'α),
 *    che risulta perpendicolare (angolo di 90°) alla traccia t"α nel PV.
 * 4. Prosecuzione delle linee sul PV:
 *    Dalla traccia ribaltata partono linee parallele a t"α che incontrano le proiezioni
 *    perpendicolari provenienti dai corrispondenti vertici sul PV, determinando con precisione
 *    i vertici della vera forma della sezione.
 * 5. Campitura e contorno:
 *    I vertici ribaltati vengono uniti e la figura è campita con lo stesso tratteggio tecnico
 *    delle altre sezioni della tavola.
 */
export interface TrueSectionTriedroBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  leftExtent: number;
  rightExtent: number;
  upExtent: number;
  downExtent: number;
}

/**
 * Calcola l'ingombro geometrico effettivo della Vera Forma della Sezione e delle relative
 * costruzioni (archi di ribaltamento, linee di richiamo, traccia ribaltata ed etichette)
 * nello spazio del triedro 3D non scalato (coordinate centrate sull'Origine Monge).
 */
export function computeTrueSectionTriedroBounds(
  projection: OrthographicProjectionResult,
  S: number
): TrueSectionTriedroBounds | null {
  const sectionResult = projection.sectionResult;
  if (
    !sectionResult ||
    !sectionResult.hasIntersection ||
    !sectionResult.sections ||
    sectionResult.sections.length === 0
  ) {
    return null;
  }

  const P0 = sectionResult.planeOrigin;
  const normal = vec3Normalize(sectionResult.planeNormal);

  const absX = Math.abs(normal.x);
  const absY = Math.abs(normal.y);
  const absZ = Math.abs(normal.z);

  let targetPlane: ProjectionPlaneId = 'PV';
  if (absY <= 0.05 || (absY <= absX + 1e-4 && absY <= absZ + 1e-4)) {
    targetPlane = 'PV';
  } else if (absX <= absY + 1e-4 && absX <= absZ + 1e-4) {
    targetPlane = 'PL';
  } else {
    targetPlane = 'PO';
  }

  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;

  if (targetPlane === 'PV') {
    let X_LT = P0.x;
    if (Math.abs(normal.x) > 1e-5) {
      X_LT = P0.x + (normal.y * P0.y + normal.z * P0.z) / normal.x;
    }

    const vAlphaX = X_LT - S;
    const vAlphaY = 0;

    let dTracePV = { x: normal.z, y: normal.x };
    if (dTracePV.y > 0) {
      dTracePV = { x: -dTracePV.x, y: -dTracePV.y };
    } else if (dTracePV.y === 0) {
      dTracePV = { x: 1, y: 0 };
    }
    const lenPV = Math.hypot(dTracePV.x, dTracePV.y) || 1;
    const u_t2 = { x: dTracePV.x / lenPV, y: dTracePV.y / lenPV };

    let u_reb = u_t2.x >= 0 ? { x: u_t2.y, y: -u_t2.x } : { x: -u_t2.y, y: u_t2.x };
    if (u_reb.y > 0) {
      u_reb = { x: -u_reb.x, y: -u_reb.y };
    }
    const lenReb = Math.hypot(u_reb.x, u_reb.y) || 1;
    u_reb = { x: u_reb.x / lenReb, y: u_reb.y / lenReb };

    // In coordinate triedro (Y rivolto verso l'alto nel PV):
    const uRebTriedro = { x: u_reb.x, y: -u_reb.y };

    let maxRadius = 0;

    for (const sec of sectionResult.sections) {
      for (const v3D of sec.vertices3D) {
        const radius = Math.abs(v3D.y);
        if (radius > maxRadius) maxRadius = radius;

        const pPV = { x: v3D.x - S, y: v3D.z };
        const pTrue = {
          x: pPV.x + radius * uRebTriedro.x,
          y: pPV.y + radius * uRebTriedro.y,
        };
        const pK = {
          x: vAlphaX + radius * uRebTriedro.x,
          y: vAlphaY + radius * uRebTriedro.y,
        };

        // Margine di respiro per etichette vertici (1), (2)...
        const labelMargin = 8;
        minX = Math.min(minX, pTrue.x - labelMargin, pK.x, vAlphaX - radius);
        maxX = Math.max(maxX, pTrue.x + labelMargin, pK.x);
        minY = Math.min(minY, -radius, pTrue.y - labelMargin);
        maxY = Math.max(maxY, pTrue.y + labelMargin, pK.y);
      }
    }

    // Estensione della traccia ribaltata (t'α) e della traccia sul PO
    const ext = Math.max(25, maxRadius + 15);
    const traceRebEnd = {
      x: vAlphaX + ext * uRebTriedro.x,
      y: vAlphaY + ext * uRebTriedro.y,
    };
    minX = Math.min(minX, traceRebEnd.x - 6);
    maxX = Math.max(maxX, traceRebEnd.x + 6);
    minY = Math.min(minY, -ext, traceRebEnd.y - 6);
    maxY = Math.max(maxY, traceRebEnd.y + 6);
  } else {
    const C = normal.x * P0.x + normal.y * P0.y + normal.z * P0.z;
    let uAxis3D: Vec3;
    let Q0: Vec3;
    let normProjPlane: Vec3;

    if (targetPlane === 'PL') {
      normProjPlane = { x: 1, y: 0, z: 0 };
      uAxis3D = vec3Normalize(vec3Cross(normal, normProjPlane));
      if (vec3Length(uAxis3D) < 1e-5) uAxis3D = { x: 0, y: 1, z: 0 };
      if (uAxis3D.y < 0) uAxis3D = vec3Scale(uAxis3D, -1);

      const cPL = C - normal.x * S;
      if (Math.abs(normal.z) >= Math.abs(normal.y)) {
        const zVal = (cPL - normal.y * (S * 0.5)) / (normal.z || 1);
        Q0 = { x: S, y: S * 0.5, z: zVal };
      } else {
        const yVal = (cPL - normal.z * (S * 0.5)) / (normal.y || 1);
        Q0 = { x: S, y: yVal, z: S * 0.5 };
      }
    } else {
      normProjPlane = { x: 0, y: 0, z: 1 };
      uAxis3D = vec3Normalize(vec3Cross(normal, normProjPlane));
      if (vec3Length(uAxis3D) < 1e-5) uAxis3D = { x: 1, y: 0, z: 0 };
      if (uAxis3D.x < 0) uAxis3D = vec3Scale(uAxis3D, -1);

      if (Math.abs(normal.y) >= Math.abs(normal.x)) {
        const yVal = (C - normal.x * (S * 0.5)) / (normal.y || 1);
        Q0 = { x: S * 0.5, y: yVal, z: 0 };
      } else {
        const xVal = (C - normal.y * (S * 0.5)) / (normal.x || 1);
        Q0 = { x: xVal, y: S * 0.5, z: 0 };
      }
    }

    const vAlpha = vec3Normalize(vec3Cross(normal, uAxis3D));
    const vProjPlane = vec3Normalize(vec3Cross(normProjPlane, uAxis3D));

    for (const sec of sectionResult.sections) {
      for (const v3D of sec.vertices3D) {
        const rel = vec3Sub(v3D, Q0);
        const sCoord = vec3Dot(rel, uAxis3D);
        const hCoord = vec3Dot(rel, vAlpha);
        const H_3D = vec3Add(Q0, vec3Scale(uAxis3D, sCoord));
        const P_reb_3D = vec3Add(H_3D, vec3Scale(vProjPlane, hCoord));
        const proj = TRIEDRO_PLANES[targetPlane].projectPoint(P_reb_3D);
        const sPt = planeUVToSheetXY(targetPlane, { x: proj.u, y: proj.v }, S);
        minX = Math.min(minX, sPt.x - 8);
        maxX = Math.max(maxX, sPt.x + 8);
        minY = Math.min(minY, sPt.y - 8);
        maxY = Math.max(maxY, sPt.y + 8);
      }
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    leftExtent: Math.abs(Math.min(0, minX)),
    rightExtent: Math.max(0, maxX),
    upExtent: Math.max(0, maxY),
    downExtent: Math.abs(Math.min(0, minY)),
  };
}

export function computeTrueSectionShape(
  projection: OrthographicProjectionResult,
  bounds: SquadraturaSheetBounds,
  settings: ProjectionRenderSettings,
  solids: SolidInstance[]
): TrueSectionResult | null {
  const sectionResult = projection.sectionResult;
  if (
    !sectionResult ||
    !sectionResult.hasIntersection ||
    !sectionResult.sections ||
    sectionResult.sections.length === 0
  ) {
    return null;
  }

  const S = bounds.triedroSize || 200;
  const k = bounds.quadrantSpanMm / S;
  const originX = bounds.originX;
  const originY = bounds.originY;

  const P0 = sectionResult.planeOrigin;
  const normal = vec3Normalize(sectionResult.planeNormal);

  // Calcolo del piano di ribaltamento:
  // Se il piano secante è perpendicolare a PV (ny ≈ 0) o vicino all'ortogonalità con PV,
  // il ribaltamento viene eseguito sul Piano Verticale (PV) come prescritto.
  const absX = Math.abs(normal.x);
  const absY = Math.abs(normal.y);
  const absZ = Math.abs(normal.z);

  let targetPlane: ProjectionPlaneId = 'PV';
  if (absY <= 0.05 || (absY <= absX + 1e-4 && absY <= absZ + 1e-4)) {
    targetPlane = 'PV';
  } else if (absX <= absY + 1e-4 && absX <= absZ + 1e-4) {
    targetPlane = 'PL';
  } else {
    targetPlane = 'PO';
  }

  // Se targetPlane è PV, applichiamo la costruzione completa sul PV
  if (targetPlane === 'PV') {
    return computeTrueSectionOnPV(sectionResult, bounds, settings, S, k, originX, originY, P0, normal);
  } else {
    return computeTrueSectionGeneral(sectionResult, bounds, settings, S, k, originX, originY, P0, normal, targetPlane);
  }
}

/**
 * Costruzione geometrica rigorosa della Vera Forma nel PV (Requisito 3 A, B, C, D).
 */
function computeTrueSectionOnPV(
  sectionResult: SectionResult,
  bounds: SquadraturaSheetBounds,
  settings: ProjectionRenderSettings,
  S: number,
  k: number,
  originX: number,
  originY: number,
  P0: Vec3,
  normal: Vec3
): TrueSectionResult | null {
  // Equazione piano: nx*(X - x0) + ny*(Y - y0) + nz*(Z - z0) = 0
  // Intersezione con la Linea di Terra LT (Y = 0, Z = 0):
  // nx*(X_LT - x0) - ny*y0 - nz*z0 = 0
  let X_LT = P0.x;
  if (Math.abs(normal.x) > 1e-5) {
    X_LT = P0.x + (normal.y * P0.y + normal.z * P0.z) / normal.x;
  }

  // Punto Vα sull'asse LT (in mm del foglio, y = originY)
  const vAlphaSheet: Vec2 = {
    x: originX + (X_LT - S) * k,
    y: originY,
  };

  // Versore direzione della traccia seconda t"α in coordinate foglio mm nel PV:
  // In PV: x_sheet = originX + (X - S)*k, y_sheet = originY - Z*k.
  // Δx_sheet = ΔX * k, Δy_sheet = -ΔZ * k.
  // Dalla normale nel piano XZ: nx*ΔX + nz*ΔZ = 0 => ΔZ = -(nx/nz)*ΔX.
  // Quindi Δy_sheet = (nx/nz)*Δx_sheet.
  // Vettore direzione in foglio: d = (nz, nx).
  let dTracePV = { x: normal.z, y: normal.x };
  // Vogliamo che t"α punti verso l'alto nel PV (quota crescente Z > 0, cioè y_sheet < originY)
  if (dTracePV.y > 0) {
    dTracePV = { x: -dTracePV.x, y: -dTracePV.y };
  } else if (dTracePV.y === 0) {
    dTracePV = { x: 1, y: 0 };
  }
  const lenPV = Math.hypot(dTracePV.x, dTracePV.y) || 1;
  const u_t2: Vec2 = { x: dTracePV.x / lenPV, y: dTracePV.y / lenPV };

  // Versore della traccia prima t'α in PO:
  // In PO: Z = 0, nx*(X - X_LT) = 0 => X = X_LT per tutti gli Y >= 0.
  // In coordinate foglio mm: x_sheet = vAlphaSheet.x, y_sheet = originY + Y*k (verso il basso).
  const u_t1: Vec2 = { x: 0, y: 1 };

  // Versore della TRACCIA RIBALTATA del piano di sezione sul PV (t'α ribaltata o t0α):
  // "La traccia ribaltata deve essere correttamente rappresentata nel PV e deve risultare
  // perpendicolare alla traccia della sezione nel PV, formando quindi un angolo di 90° con essa."
  // Due direzioni ortogonali a u_t2 = (ux, uy): (-uy, ux) oppure (uy, -ux).
  // Scegliamo quella che punta verso l'alto nel PV (y_sheet < 0) e verso l'esterno:
  let u_reb: Vec2 = u_t2.x >= 0 ? { x: u_t2.y, y: -u_t2.x } : { x: -u_t2.y, y: u_t2.x };
  if (u_reb.y > 0) {
    u_reb = { x: -u_reb.x, y: -u_reb.y };
  }
  const lenReb = Math.hypot(u_reb.x, u_reb.y) || 1;
  u_reb = { x: u_reb.x / lenReb, y: u_reb.y / lenReb };

  const poToTraceLinesSheetMm: { from: Vec2; to: Vec2; vertexLabel: string }[] = [];
  const rotationArcsSheetMm: {
    center: Vec2;
    radius: number;
    startAngleRad: number;
    endAngleRad: number;
    counterClockwise?: boolean;
    pathD?: string;
  }[] = [];
  const rebatedExtensionLinesSheetMm: { from: Vec2; to: Vec2; vertexLabel: string }[] = [];
  const pvExtensionLinesSheetMm: { from: Vec2; to: Vec2; vertexLabel: string }[] = [];
  const recallLinesSheetMm: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
    distanceMm: number;
  }[] = [];

  const truePolygons: TrueSectionPolygon[] = [];
  let globalVertexIdx = 1;
  let totalArea = 0;
  let maxEdgeError = 0;
  let maxAngleError = 0;

  let overallMinX = Infinity;
  let overallMaxX = -Infinity;
  let overallMinY = Infinity;
  let overallMaxY = -Infinity;

  let maxRadiusMm = 0;
  let maxDistAlongTraceMm = 0;

  for (const sec of sectionResult.sections) {
    const loop3D = sec.vertices3D;
    const n = loop3D.length;
    if (n < 3) continue;

    const originalArea3D = computePolygon3DArea(loop3D);
    const originalEdgeLengths3D = computePolygon3DEdgeLengths(loop3D);
    const originalAngles3D = computePolygon3DAnglesDeg(loop3D);

    const trueVertices: TrueSectionVertex[] = [];

    for (let i = 0; i < n; i++) {
      const v3D = loop3D[i];
      const label = `(${globalVertexIdx++})`;

      // Coordinate foglio in PO (Pianta)
      const pPO: Vec2 = {
        x: originX + (v3D.x - S) * k,
        y: originY + v3D.y * k,
      };

      // Coordinate foglio in PV (Prospetto)
      const pPV: Vec2 = {
        x: originX + (v3D.x - S) * k,
        y: originY - v3D.z * k,
      };

      // A & B: Punto d'incontro con la traccia t'α sul PO
      const tPO: Vec2 = {
        x: vAlphaSheet.x,
        y: pPO.y,
      };

      poToTraceLinesSheetMm.push({
        from: pPO,
        to: tPO,
        vertexLabel: label,
      });

      // C: Ribaltamento col compasso
      const radiusMm = Math.abs(tPO.y - vAlphaSheet.y);
      if (radiusMm > maxRadiusMm) maxRadiusMm = radiusMm;

      // Punto K sulla traccia ribaltata nel PV
      const pK: Vec2 = {
        x: vAlphaSheet.x + radiusMm * u_reb.x,
        y: vAlphaSheet.y + radiusMm * u_reb.y,
      };

      // Arco di compasso da tPO a pK con centro vAlphaSheet
      // tPO ha angolo +90° (Math.PI / 2) rispetto a vAlphaSheet
      const startAng = Math.PI / 2;
      const endAng = Math.atan2(u_reb.y, u_reb.x);

      // Determinazione orientamento sweep
      const sweepFlag = u_reb.x <= 0 ? 1 : 0;
      const arcPathD = `M ${tPO.x.toFixed(2)} ${tPO.y.toFixed(2)} A ${radiusMm.toFixed(2)} ${radiusMm.toFixed(2)} 0 0 ${sweepFlag} ${pK.x.toFixed(2)} ${pK.y.toFixed(2)}`;

      rotationArcsSheetMm.push({
        center: vAlphaSheet,
        radius: radiusMm,
        startAngleRad: startAng,
        endAngleRad: endAng,
        counterClockwise: sweepFlag === 0,
        pathD: arcPathD,
      });

      // D: Intersezione sul PV
      // Distanza lungo t"α da Vα al punto pPV
      const distAlongTrace = (pPV.x - vAlphaSheet.x) * u_t2.x + (pPV.y - vAlphaSheet.y) * u_t2.y;
      if (Math.abs(distAlongTrace) > maxDistAlongTraceMm) {
        maxDistAlongTraceMm = Math.abs(distAlongTrace);
      }

      // Il vertice ribaltato P* è dato dall'intersezione tra la retta da pK parallela a t"α
      // e la retta da pPV perpendicolare a t"α (lungo u_reb):
      const pTrue: Vec2 = {
        x: pPV.x + radiusMm * u_reb.x,
        y: pPV.y + radiusMm * u_reb.y,
      };

      rebatedExtensionLinesSheetMm.push({
        from: pK,
        to: pTrue,
        vertexLabel: label,
      });

      pvExtensionLinesSheetMm.push({
        from: pPV,
        to: pTrue,
        vertexLabel: label,
      });

      recallLinesSheetMm.push({
        from: pPV,
        to: pTrue,
        vertexLabel: label,
        distanceMm: Math.round((radiusMm / k) * 10) / 10,
      });

      trueVertices.push({
        id: `true_v_${sec.solidId}_${i}`,
        label,
        point3D: v3D,
        sheetMm: pTrue,
        triedroSheet: { x: (pTrue.x - originX) / k, y: (originY - pTrue.y) / k },
        axisProjectionSheetMm: pPV,
        originalProjectionSheetMm: pPV,
        distanceFromAxisMm: Math.round((radiusMm / k) * 10) / 10,
      });

      overallMinX = Math.min(overallMinX, pTrue.x);
      overallMaxX = Math.max(overallMaxX, pTrue.x);
      overallMinY = Math.min(overallMinY, pTrue.y);
      overallMaxY = Math.max(overallMaxY, pTrue.y);
    }

    const pts2DMm = trueVertices.map((v) => v.sheetMm);
    const pts2DReal = trueVertices.map((v) => ({
      x: (v.sheetMm.x - bounds.originX) / k,
      y: (bounds.originY - v.sheetMm.y) / k,
    }));

    const edgeLengths2D = computePolygon2DEdgeLengths(pts2DReal);
    const angles2D = computePolygon2DAnglesDeg(pts2DReal);
    const area2DReal = computePolygon2DArea(pts2DReal);
    const perimeterReal = edgeLengths2D.reduce((acc, l) => acc + l, 0);

    for (let i = 0; i < n; i++) {
      const err = Math.abs(originalEdgeLengths3D[i] - edgeLengths2D[i]);
      if (err > maxEdgeError) maxEdgeError = err;
    }

    for (let i = 0; i < angles2D.length; i++) {
      const err = Math.abs(originalAngles3D[i] - angles2D[i]);
      if (err > maxAngleError) maxAngleError = err;
    }

    const areaErr = Math.abs(originalArea3D - area2DReal);
    const isCongruent = maxEdgeError < 0.05 && areaErr < 0.1;

    // Tratteggio tecnico coerente con lo stile della sezione originale
    const hatchSpacing = sectionResult.config?.hatchSpacingMm ?? 3.0;
    const hatchAngle = sectionResult.config?.hatchAngleDeg ?? 45;
    const hatchSegmentsSheetMm = generate2DHatchingInPolygon(pts2DMm, hatchSpacing, hatchAngle);

    totalArea += area2DReal;

    truePolygons.push({
      solidId: sec.solidId,
      solidName: sec.solidName,
      solidColor: sec.solidColor,
      vertices: trueVertices,
      hatchSegmentsSheetMm,
      areaMm2: Math.round(area2DReal * 10) / 10,
      perimeterMm: Math.round(perimeterReal * 10) / 10,
      originalArea3DMm2: Math.round(originalArea3D * 10) / 10,
      isCongruent,
      edgeLengthsMm: edgeLengths2D.map((l) => Math.round(l * 10) / 10),
      originalEdgeLengths3DMm: originalEdgeLengths3D.map((l) => Math.round(l * 10) / 10),
      anglesDeg: angles2D.map((a) => Math.round(a * 10) / 10),
      originalAngles3DDeg: originalAngles3D.map((a) => Math.round(a * 10) / 10),
    });
  }

  if (truePolygons.length === 0) return null;

  // Segmenti grafici delle tracce di ribaltamento
  const tracePOExtensionMm = Math.max(25, maxRadiusMm + 15);
  const tracePOLineSheetMm = {
    p0: vAlphaSheet,
    p1: { x: vAlphaSheet.x + tracePOExtensionMm * u_t1.x, y: vAlphaSheet.y + tracePOExtensionMm * u_t1.y },
    label: "t'α",
  };

  const rebatedTraceExtensionMm = Math.max(25, maxRadiusMm + 15);
  const rebatedTraceLineSheetMm = {
    p0: vAlphaSheet,
    p1: { x: vAlphaSheet.x + rebatedTraceExtensionMm * u_reb.x, y: vAlphaSheet.y + rebatedTraceExtensionMm * u_reb.y },
    label: "(t'α)",
  };

  const axisTraceExtensionMm = Math.max(35, maxDistAlongTraceMm + 20);
  const axisLineSheetMm = {
    p0: vAlphaSheet,
    p1: { x: vAlphaSheet.x + axisTraceExtensionMm * u_t2.x, y: vAlphaSheet.y + axisTraceExtensionMm * u_t2.y },
  };

  const width = Math.max(10, overallMaxX - overallMinX);
  const height = Math.max(10, overallMaxY - overallMinY);

  return {
    hasTrueShape: true,
    polygons: truePolygons,
    totalAreaMm2: Math.round(totalArea * 10) / 10,
    rebatedPlane: 'PV',
    axisLabel: 't″α',
    axisLineSheetMm,
    centerVAlphaSheetMm: vAlphaSheet,
    rebatedTraceLineSheetMm,
    tracePOLineSheetMm,
    poToTraceLinesSheetMm,
    rebatedExtensionLinesSheetMm,
    pvExtensionLinesSheetMm,
    recallLinesSheetMm,
    rotationArcsSheetMm,
    boundsSheetMm: {
      minX: overallMinX,
      maxX: overallMaxX,
      minY: overallMinY,
      maxY: overallMaxY,
      centerX: (overallMinX + overallMaxX) / 2,
      centerY: (overallMinY + overallMaxY) / 2,
      width,
      height,
    },
    rebatedSideSign: 1,
    maxEdgeError: Math.round(maxEdgeError * 1000) / 1000,
    maxAngleError: Math.round(maxAngleError * 100) / 100,
  };
}

/**
 * Costruzione generale per ribaltamento su altri piani (es. PL o PO).
 */
function computeTrueSectionGeneral(
  sectionResult: SectionResult,
  bounds: SquadraturaSheetBounds,
  settings: ProjectionRenderSettings,
  S: number,
  k: number,
  originX: number,
  originY: number,
  P0: Vec3,
  normal: Vec3,
  targetPlane: ProjectionPlaneId
): TrueSectionResult | null {
  const toSheetMm = (triedroX: number, triedroY: number): Vec2 => ({
    x: originX + (triedroX / S) * bounds.quadrantSpanMm,
    y: originY - (triedroY / S) * bounds.quadrantSpanMm,
  });

  const C = normal.x * P0.x + normal.y * P0.y + normal.z * P0.z;
  let uAxis3D: Vec3;
  let Q0: Vec3;
  let normProjPlane: Vec3;
  let axisLabel = 't″α';

  if (targetPlane === 'PL') {
    normProjPlane = { x: 1, y: 0, z: 0 };
    axisLabel = 't‴α';
    uAxis3D = vec3Normalize(vec3Cross(normal, normProjPlane));
    if (vec3Length(uAxis3D) < 1e-5) uAxis3D = { x: 0, y: 1, z: 0 };
    if (uAxis3D.y < 0) uAxis3D = vec3Scale(uAxis3D, -1);

    const cPL = C - normal.x * S;
    if (Math.abs(normal.z) >= Math.abs(normal.y)) {
      const zVal = (cPL - normal.y * (S * 0.5)) / (normal.z || 1);
      Q0 = { x: S, y: S * 0.5, z: zVal };
    } else {
      const yVal = (cPL - normal.z * (S * 0.5)) / (normal.y || 1);
      Q0 = { x: S, y: yVal, z: S * 0.5 };
    }
  } else {
    normProjPlane = { x: 0, y: 0, z: 1 };
    axisLabel = 't′α';
    uAxis3D = vec3Normalize(vec3Cross(normal, normProjPlane));
    if (vec3Length(uAxis3D) < 1e-5) uAxis3D = { x: 1, y: 0, z: 0 };
    if (uAxis3D.x < 0) uAxis3D = vec3Scale(uAxis3D, -1);

    if (Math.abs(normal.y) >= Math.abs(normal.x)) {
      const yVal = (C - normal.x * (S * 0.5)) / (normal.y || 1);
      Q0 = { x: S * 0.5, y: yVal, z: 0 };
    } else {
      const xVal = (C - normal.y * (S * 0.5)) / (normal.x || 1);
      Q0 = { x: xVal, y: S * 0.5, z: 0 };
    }
  }

  const vAlpha = vec3Normalize(vec3Cross(normal, uAxis3D));
  const vProjPlane = vec3Normalize(vec3Cross(normProjPlane, uAxis3D));

  const point3DToSheetMm = (pt: Vec3): Vec2 => {
    const proj = TRIEDRO_PLANES[targetPlane].projectPoint(pt);
    const sPt = planeUVToSheetXY(targetPlane, { x: proj.u, y: proj.v }, S);
    return toSheetMm(sPt.x, sPt.y);
  };

  const truePolygons: TrueSectionPolygon[] = [];
  const recallLinesSheetMm: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
    distanceMm: number;
  }[] = [];
  const rotationArcsSheetMm: {
    center: Vec2;
    radius: number;
    startAngleRad: number;
    endAngleRad: number;
    counterClockwise?: boolean;
    pathD?: string;
  }[] = [];

  let globalVertexIdx = 1;
  let totalArea = 0;
  let maxEdgeError = 0;
  let maxAngleError = 0;

  let overallMinX = Infinity;
  let overallMaxX = -Infinity;
  let overallMinY = Infinity;
  let overallMaxY = -Infinity;

  for (const sec of sectionResult.sections) {
    const loop3D = sec.vertices3D;
    const n = loop3D.length;
    if (n < 3) continue;

    const originalArea3D = computePolygon3DArea(loop3D);
    const originalEdgeLengths3D = computePolygon3DEdgeLengths(loop3D);
    const originalAngles3D = computePolygon3DAnglesDeg(loop3D);

    const trueVertices: TrueSectionVertex[] = [];

    for (let i = 0; i < n; i++) {
      const v3D = loop3D[i];
      const rel = vec3Sub(v3D, Q0);
      const sCoord = vec3Dot(rel, uAxis3D);
      const hCoord = vec3Dot(rel, vAlpha);
      const H_3D = vec3Add(Q0, vec3Scale(uAxis3D, sCoord));
      const vRib3D = vec3Add(H_3D, vec3Scale(vProjPlane, hCoord));

      const sheetMm = point3DToSheetMm(vRib3D);
      const axisProjectionSheetMm = point3DToSheetMm(H_3D);
      const origProj3D = TRIEDRO_PLANES[targetPlane].projectTo3DWall(v3D, S);
      const originalProjectionSheetMm = point3DToSheetMm(origProj3D);

      const triedroUV = TRIEDRO_PLANES[targetPlane].projectPoint(vRib3D);
      const triedroSheet = planeUVToSheetXY(targetPlane, { x: triedroUV.u, y: triedroUV.v }, S);
      const label = `(${globalVertexIdx++})`;

      trueVertices.push({
        id: `true_v_${sec.solidId}_${i}`,
        label,
        point3D: v3D,
        sheetMm,
        triedroSheet,
        axisProjectionSheetMm,
        originalProjectionSheetMm,
        distanceFromAxisMm: Math.round(Math.abs(hCoord) * 10) / 10,
      });

      overallMinX = Math.min(overallMinX, sheetMm.x);
      overallMaxX = Math.max(overallMaxX, sheetMm.x);
      overallMinY = Math.min(overallMinY, sheetMm.y);
      overallMaxY = Math.max(overallMaxY, sheetMm.y);

      const dRecall = Math.hypot(
        sheetMm.x - axisProjectionSheetMm.x,
        sheetMm.y - axisProjectionSheetMm.y
      );

      if (dRecall > 0.5) {
        recallLinesSheetMm.push({
          from: axisProjectionSheetMm,
          to: sheetMm,
          vertexLabel: label,
          distanceMm: Math.round(dRecall * 10) / 10,
        });

        const dxR = sheetMm.x - axisProjectionSheetMm.x;
        const dyR = sheetMm.y - axisProjectionSheetMm.y;
        const endAng = Math.atan2(dyR, dxR);
        const startAng = endAng - (Math.PI / 2) * 0.45;
        rotationArcsSheetMm.push({
          center: axisProjectionSheetMm,
          radius: dRecall,
          startAngleRad: startAng,
          endAngleRad: endAng,
          counterClockwise: false,
        });
      }
    }

    const pts2DMm = trueVertices.map((v) => v.sheetMm);
    const pts2DReal = trueVertices.map((v) => ({
      x: (v.sheetMm.x - bounds.originX) / k,
      y: (bounds.originY - v.sheetMm.y) / k,
    }));

    const edgeLengths2D = computePolygon2DEdgeLengths(pts2DReal);
    const angles2D = computePolygon2DAnglesDeg(pts2DReal);
    const area2DReal = computePolygon2DArea(pts2DReal);
    const perimeterReal = edgeLengths2D.reduce((acc, l) => acc + l, 0);

    for (let i = 0; i < n; i++) {
      const err = Math.abs(originalEdgeLengths3D[i] - edgeLengths2D[i]);
      if (err > maxEdgeError) maxEdgeError = err;
    }

    for (let i = 0; i < angles2D.length; i++) {
      const err = Math.abs(originalAngles3D[i] - angles2D[i]);
      if (err > maxAngleError) maxAngleError = err;
    }

    const areaErr = Math.abs(originalArea3D - area2DReal);
    const isCongruent = maxEdgeError < 0.05 && areaErr < 0.1;

    const hatchSpacing = sectionResult.config?.hatchSpacingMm ?? 3.0;
    const hatchAngle = sectionResult.config?.hatchAngleDeg ?? 45;
    const hatchSegmentsSheetMm = generate2DHatchingInPolygon(pts2DMm, hatchSpacing, hatchAngle);
    totalArea += area2DReal;

    truePolygons.push({
      solidId: sec.solidId,
      solidName: sec.solidName,
      solidColor: sec.solidColor,
      vertices: trueVertices,
      hatchSegmentsSheetMm,
      areaMm2: Math.round(area2DReal * 10) / 10,
      perimeterMm: Math.round(perimeterReal * 10) / 10,
      originalArea3DMm2: Math.round(originalArea3D * 10) / 10,
      isCongruent,
      edgeLengthsMm: edgeLengths2D.map((l) => Math.round(l * 10) / 10),
      originalEdgeLengths3DMm: originalEdgeLengths3D.map((l) => Math.round(l * 10) / 10),
      anglesDeg: angles2D.map((a) => Math.round(a * 10) / 10),
      originalAngles3DDeg: originalAngles3D.map((a) => Math.round(a * 10) / 10),
    });
  }

  if (truePolygons.length === 0) return null;

  const axisP0 = point3DToSheetMm(vec3Add(Q0, vec3Scale(uAxis3D, -S * 0.8)));
  const axisP1 = point3DToSheetMm(vec3Add(Q0, vec3Scale(uAxis3D, S * 0.8)));

  const width = Math.max(10, overallMaxX - overallMinX);
  const height = Math.max(10, overallMaxY - overallMinY);

  return {
    hasTrueShape: true,
    polygons: truePolygons,
    totalAreaMm2: Math.round(totalArea * 10) / 10,
    rebatedPlane: targetPlane,
    axisLabel,
    axisLineSheetMm: { p0: axisP0, p1: axisP1 },
    recallLinesSheetMm,
    rotationArcsSheetMm,
    boundsSheetMm: {
      minX: overallMinX,
      maxX: overallMaxX,
      minY: overallMinY,
      maxY: overallMaxY,
      centerX: (overallMinX + overallMaxX) / 2,
      centerY: (overallMinY + overallMaxY) / 2,
      width,
      height,
    },
    rebatedSideSign: 1,
    maxEdgeError: Math.round(maxEdgeError * 1000) / 1000,
    maxAngleError: Math.round(maxAngleError * 100) / 100,
  };
}
