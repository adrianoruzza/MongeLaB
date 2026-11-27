import { SectionPlaneConfig, SolidInstance, Vec3 } from '../types/geometry';
import { buildSolidBRep } from './solidsGeometry';
import {
  chainSegmentsIntoLoops,
  computeSectionPlaneFrame,
  generateTechnicalHatch3D,
} from './sectionEngine';

export interface AxonometricProjectedPolygon {
  points: Array<{ x: number; y: number }>;
  fill: string;
  depth: number;
  isSectionCap?: boolean;
}

export interface AxonometricProjectedTriangle {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  fill: string;
  stroke?: string;
  depth: number;
  isSectionCap?: boolean;
}

export interface AxonometricProjectedEdge {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  color: string;
  width: number;
  depth: number;
  isSectionCut?: boolean;
  isHatch?: boolean;
  isHidden?: boolean;
}

export interface AxonometricProjectedPlane {
  points: Array<{ x: number; y: number }>;
  fill: string;
  stroke: string;
  strokeDash?: string;
  strokeWidth: number;
  label?: string;
  labelPos?: { x: number; y: number };
  depth: number;
}

export interface AxonometricPreviewData {
  box: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  polygons: AxonometricProjectedPolygon[];
  triangles: AxonometricProjectedTriangle[];
  edges: AxonometricProjectedEdge[];
  hiddenEdges?: AxonometricProjectedEdge[];
  sectionPlanes?: AxonometricProjectedPlane[];
  axes: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: string;
    label: string;
  }>;
}

// Direzione della sorgente luminosa per ombreggiatura diffusa tecnica (Lambert)
const LIGHT_DIR: Vec3 = { x: 0.55, y: -0.45, z: 0.7 };
const LIGHT_LEN = Math.hypot(LIGHT_DIR.x, LIGHT_DIR.y, LIGHT_DIR.z);
const NORMALIZED_LIGHT: Vec3 = {
  x: LIGHT_DIR.x / LIGHT_LEN,
  y: LIGHT_DIR.y / LIGHT_LEN,
  z: LIGHT_DIR.z / LIGHT_LEN,
};

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = Math.sin(Math.PI / 6);

export const DEFAULT_AXONOMETRIC_AZIMUTH_DEG = 45;
export const DEFAULT_AXONOMETRIC_ELEVATION_DEG = (Math.atan(1 / Math.SQRT2) * 180) / Math.PI;

export interface AxonometricViewOptions {
  showHiddenLines?: boolean;
  azimuthDeg?: number;
  elevationDeg?: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  /** Ottimizza colori, luminanza, ombreggiatura e contrasto spigoli per la stampa in B/N della modalità Verifica */
  printBwOptimized?: boolean;
}

interface AxonometricCamera {
  obs: Vec3;
  right: Vec3;
  up: Vec3;
}

function buildAxonometricCamera(azimuthDeg: number, elevationDeg: number): AxonometricCamera {
  const az = (azimuthDeg * Math.PI) / 180;
  const clampedEl = Math.max(-85, Math.min(85, elevationDeg));
  const el = (clampedEl * Math.PI) / 180;

  const cosAz = Math.cos(az);
  const sinAz = Math.sin(az);
  const cosEl = Math.cos(el);
  const sinEl = Math.sin(el);

  const obs: Vec3 = {
    x: cosEl * cosAz,
    y: cosEl * sinAz,
    z: sinEl,
  };
  const right: Vec3 = {
    x: sinAz,
    y: -cosAz,
    z: 0,
  };
  const up: Vec3 = {
    x: -sinEl * cosAz,
    y: -sinEl * sinAz,
    z: cosEl,
  };
  return { obs, right, up };
}

function parseHexToRgb01(hex: string): { r: number; g: number; b: number } | null {
  let c = hex.replace('#', '').trim();
  if (c.length === 3) {
    c = c
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (c.length !== 6) return null;
  const num = parseInt(c, 16);
  if (isNaN(num)) return null;
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function rgb01ToHex(r: number, g: number, b: number): string {
  const rr = Math.min(255, Math.max(0, Math.round(r * 255)));
  const gg = Math.min(255, Math.max(0, Math.round(g * 255)));
  const bb = Math.min(255, Math.max(0, Math.round(b * 255)));
  return `#${((1 << 24) + (rr << 16) + (gg << 8) + bb).toString(16).slice(1)}`;
}

function rgb01ToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  h /= 6;
  return { h, s, l };
}

function hslToRgb01(h: number, s: number, l: number): { r: number; g: number; b: number } {
  if (s <= 0) {
    return { r: l, g: l, b: l };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: hue2rgb(p, q, h + 1 / 3),
    g: hue2rgb(p, q, h),
    b: hue2rgb(p, q, h - 1 / 3),
  };
}

/**
 * Luminanza relativa (Rec. 709) in [0, 1] per calibrare la resa in scala di grigi.
 */
function relativeLuminanceRec709(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calibra un colore solido per la resa in stampa B/N della finestra 3D di Verifica:
 * - Riduce la saturazione mantenendo la tinta originale riconoscibile
 * - Impone una luminanza in scala di grigi esatta (targetY in [0.54, 0.87])
 *   così le facce in ombra non diventano mai nere e mantengono stacchi netti tra facce adiacenti.
 */
function calibratePrintBwColor(
  hex: string,
  targetY: number,
  maxChromaSat = 0.32
): string {
  const rgb = parseHexToRgb01(hex);
  if (!rgb) return hex;

  const { h, s } = rgb01ToHsl(rgb.r, rgb.g, rgb.b);
  const clampedY = Math.max(0.05, Math.min(0.95, targetY));

  if (s <= 0.03) {
    return rgb01ToHex(clampedY, clampedY, clampedY);
  }

  const printSat = Math.min(maxChromaSat, Math.max(0.16, s * 0.38));
  const baseRgb = hslToRgb01(h, printSat, 0.56);
  const y0 = relativeLuminanceRec709(baseRgb.r, baseRgb.g, baseRgb.b);

  const dr = baseRgb.r - y0;
  const dg = baseRgb.g - y0;
  const db = baseRgb.b - y0;

  let kMax = 1.0;
  for (const d of [dr, dg, db]) {
    if (d > 1e-5) {
      kMax = Math.min(kMax, (1 - clampedY) / d);
    } else if (d < -1e-5) {
      kMax = Math.min(kMax, -clampedY / d);
    }
  }
  kMax = Math.max(0, kMax);

  return rgb01ToHex(
    clampedY + kMax * dr,
    clampedY + kMax * dg,
    clampedY + kMax * db
  );
}

/**
 * Modula la luminosità di un colore esadecimale (#RRGGBB) in base all'intensità luminosa (0..1)
 */
function shadeColor(hex: string, intensity: number): string {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map((char) => char + char).join('');
  const num = parseInt(c, 16);
  if (isNaN(num)) return hex;

  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;

  const factor = Math.max(0.38, Math.min(1.22, intensity));
  r = Math.min(255, Math.max(0, Math.round(r * factor)));
  g = Math.min(255, Math.max(0, Math.round(g * factor)));
  b = Math.min(255, Math.max(0, Math.round(b * factor)));

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Calcola la proiezione assonometrica rispetto alla camera ortografica corrente.
 */
function projectPointWithCamera(
  p: Vec3,
  cam: AxonometricCamera
): { u: number; v: number; depth: number } {
  const u = p.x * cam.right.x + p.y * cam.right.y + p.z * cam.right.z;
  const v = -(p.x * cam.up.x + p.y * cam.up.y + p.z * cam.up.z);
  const depth = p.x * cam.obs.x + p.y * cam.obs.y + p.z * cam.obs.z;
  return { u, v, depth };
}

/**
 * Calcola l'area orientata 2D del poligono proiettato.
 * Un valore positivo (> 0.05) indica che la faccia è rivolta verso l'osservatore (front-facing).
 */
function polySignedArea(pts: Array<{ u: number; v: number }>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].u * pts[j].v - pts[j].u * pts[i].v;
  }
  return area * 0.5;
}

/**
 * Ritaglio Sutherland-Hodgman di un poligono 3D piano tramite un semispazio (normale del piano).
 * Conserva i vertici dove dot(p - origin, normal) <= 0.
 * Non suddivide il poligono in triangoli, preservandone la planarità e l'integrità del contorno.
 */
function clipPolygon3DByPlane(poly: Vec3[], origin: Vec3, normal: Vec3): Vec3[] {
  const EPS = 1e-4;
  const out: Vec3[] = [];
  const dist = (p: Vec3) =>
    (p.x - origin.x) * normal.x + (p.y - origin.y) * normal.y + (p.z - origin.z) * normal.z;

  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % poly.length];
    const dCur = dist(cur);
    const dNxt = dist(nxt);

    if (dCur <= EPS) {
      out.push(cur);
    }
    if ((dCur <= EPS && dNxt > EPS) || (dCur > EPS && dNxt <= EPS)) {
      const t = -dCur / (dNxt - dCur);
      out.push({
        x: cur.x + t * (nxt.x - cur.x),
        y: cur.y + t * (nxt.y - cur.y),
        z: cur.z + t * (nxt.z - cur.z),
      });
    }
  }
  return out;
}

/**
 * Test punto interno a un poligono 2D in coordinate assonometriche (u, v)
 */
function pointInPoly2D(u: number, v: number, poly: Array<{ u: number; v: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].u;
    const yi = poly[i].v;
    const xj = poly[j].u;
    const yj = poly[j].v;
    const intersect =
      yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Calcola la quota di profondità 3D del piano di una faccia lungo il raggio di vista della camera
 * in corrispondenza del punto di campionamento (u, v).
 */
function getFaceDepthAtSample(
  samplePt: Vec3,
  sampleDepth: number,
  faceP0: Vec3,
  faceNormal: Vec3,
  obs: Vec3
): number {
  const dNorm = faceNormal.x * obs.x + faceNormal.y * obs.y + faceNormal.z * obs.z;
  if (Math.abs(dNorm) < 1e-6) return -Infinity;
  const dotDiff =
    faceNormal.x * (samplePt.x - faceP0.x) +
    faceNormal.y * (samplePt.y - faceP0.y) +
    faceNormal.z * (samplePt.z - faceP0.z);
  const t = -dotDiff / dNorm;
  return sampleDepth + t;
}

/**
 * Calcola l'anteprima assonometrica 3D per la composizione di solidi,
 * garantendo:
 * 1. Facce piane prive di qualsiasi diagonale artificiale di triangolazione (poligoni N-gon reali).
 * 2. Corretto occultamento degli spigoli non visibili coerente con la Vista 3D principale.
 * 3. Solidi e piano di sezione interamente contenuti entro l'area grafica della finestra.
 */
export function computeAxonometricPreviewData(
  solids: SolidInstance[],
  box: { x: number; y: number; width: number; height: number },
  sectionConfig?: SectionPlaneConfig | null,
  options?: AxonometricViewOptions
): AxonometricPreviewData | null {
  const visibleSolids = solids.filter((s) => s.visible);
  if (visibleSolids.length === 0) return null;

  const cam = buildAxonometricCamera(
    options?.azimuthDeg ?? DEFAULT_AXONOMETRIC_AZIMUTH_DEG,
    options?.elevationDeg ?? DEFAULT_AXONOMETRIC_ELEVATION_DEG
  );
  const projectPointToAxonometric = (p: Vec3) => projectPointWithCamera(p, cam);

  const isPrintBw = Boolean(options?.printBwOptimized);
  const isSectionActive = Boolean(sectionConfig && sectionConfig.enabled);

  // Luce tecnica calibrata solidale con l'osservatore (alto-sinistra-fronte) per la stampa B/N:
  // assicura stacchi netti tra facce superiori, laterali illuminate e laterali in ombra a qualsiasi rotazione.
  const printLightRaw: Vec3 = {
    x: -0.52 * cam.right.x + 0.74 * cam.up.x + 0.42 * cam.obs.x,
    y: -0.52 * cam.right.y + 0.74 * cam.up.y + 0.42 * cam.obs.y,
    z: -0.52 * cam.right.z + 0.74 * cam.up.z + 0.42 * cam.obs.z,
  };
  const printLightLen = Math.hypot(printLightRaw.x, printLightRaw.y, printLightRaw.z) || 1;
  const printLightDir: Vec3 = {
    x: printLightRaw.x / printLightLen,
    y: printLightRaw.y / printLightLen,
    z: printLightRaw.z / printLightLen,
  };

  const computeSolidFaceFill = (solidColor: string, norm: Vec3): string => {
    if (isPrintBw) {
      const dot =
        norm.x * printLightDir.x +
        norm.y * printLightDir.y +
        norm.z * printLightDir.z;
      const t = Math.max(0, Math.min(1, (dot + 1) * 0.5));
      // Scala di grigi calibrata in [0.54, 0.87]: facce luminose ~84%, medie ~75%, ombra ~63% (mai nere)
      const targetY = 0.54 + 0.33 * t;
      return calibratePrintBwColor(solidColor, targetY, 0.32);
    }
    const dot =
      norm.x * NORMALIZED_LIGHT.x +
      norm.y * NORMALIZED_LIGHT.y +
      norm.z * NORMALIZED_LIGHT.z;
    const intensity = 0.65 + 0.35 * Math.max(0, dot);
    return shadeColor(solidColor, intensity);
  };

  const computeSectionCapFill = (norm: Vec3, hasHatching: boolean): string => {
    if (isPrintBw) {
      const dot =
        norm.x * printLightDir.x +
        norm.y * printLightDir.y +
        norm.z * printLightDir.z;
      const t = Math.max(0, Math.min(1, (dot + 1) * 0.5));
      // Con tratteggio: rosa chiarissimo (~89% luminanza) per massimo stacco delle linee di sezione;
      // senza tratteggio: rosa medio (~49% luminanza) distinto dalle facce del solido (54-87%).
      const targetY = hasHatching ? 0.87 + 0.04 * t : 0.46 + 0.05 * t;
      return calibratePrintBwColor('#FB7185', targetY, hasHatching ? 0.36 : 0.34);
    }
    const dot =
      norm.x * NORMALIZED_LIGHT.x +
      norm.y * NORMALIZED_LIGHT.y +
      norm.z * NORMALIZED_LIGHT.z;
    const intensity = 0.65 + 0.35 * Math.max(0, dot);
    return shadeColor('#FB7185', intensity);
  };

  const getSolidEdgeStyle = (solidColor: string) =>
    isPrintBw
      ? { color: '#0F172A', width: 0.28 }
      : { color: shadeColor(solidColor, 0.32), width: 0.22 };

  const getCutEdgeStyle = () =>
    isPrintBw
      ? { color: '#881337', width: 0.44 }
      : { color: '#E11D48', width: 0.38 };

  const getHatchEdgeStyle = () =>
    isPrintBw
      ? { color: '#881337', width: 0.19 }
      : { color: '#BE123C', width: 0.16 };

  const getHiddenEdgeColor = () => (isPrintBw ? '#475569' : '#64748B');
  const getHiddenCutColor = () => (isPrintBw ? '#9F1239' : '#E11D48');

  interface RawPolygonData {
    solidId: string;
    faceIdx: number;
    pts3D: Vec3[];
    pts2D: Array<{ u: number; v: number; depth: number }>;
    p0: Vec3;
    normal: Vec3;
    fill: string;
    depth: number;
    isSectionCap: boolean;
  }

  const rawPolygons: RawPolygonData[] = [];
  const candidateEdges: Array<{
    solidId: string;
    p0: Vec3;
    p1: Vec3;
    f0?: number;
    f1?: number;
    isCut: boolean;
    isHatch?: boolean;
    kind: 'sharp' | 'smooth';
    color: string;
    width: number;
  }> = [];

  let minU = Infinity,
    maxU = -Infinity;
  let minV = Infinity,
    maxV = -Infinity;

  let minX = Infinity,
    maxX = -Infinity;
  let minY = Infinity,
    maxY = -Infinity;
  let minZ = Infinity,
    maxZ = -Infinity;

  // 1. Elaborazione geometrica per ciascun solido
  for (let sIdx = 0; sIdx < visibleSolids.length; sIdx++) {
    const solid = visibleSolids[sIdx];
    const mesh = buildSolidBRep(solid, sIdx);
    const solidColor = solid.color || '#0284C7';

    // Raccoglie estensioni 3D per dimensionare il piano di sezione
    for (const v of mesh.vertices) {
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
      minZ = Math.min(minZ, v.z);
      maxZ = Math.max(maxZ, v.z);
    }

    if (isSectionActive && sectionConfig) {
      const origin = sectionConfig.origin;
      const normal = sectionConfig.normal;
      const cutEdgesForLoop: Array<{ p0: Vec3; p1: Vec3 }> = [];

      // 1A. Ritaglio Sutherland-Hodgman per ciascuna faccia del solido
      mesh.faces.forEach((f, fIdx) => {
        const pts3D = f.indices.map((i) => mesh.vertices[i]);
        const clipped = clipPolygon3DByPlane(pts3D, origin, normal);
        if (clipped.length >= 3) {
          const pts2D = clipped.map(projectPointToAxonometric);
          const area = polySignedArea(pts2D);

          const fillColor = computeSolidFaceFill(solidColor, f.normal);

          if (area > 0.05) {
            const avgD = pts2D.reduce((sum, p) => sum + p.depth, 0) / pts2D.length;
            rawPolygons.push({
              solidId: solid.id,
              faceIdx: fIdx,
              pts3D: clipped,
              pts2D,
              p0: clipped[0],
              normal: f.normal,
              fill: fillColor,
              depth: avgD,
              isSectionCap: false,
            });

            for (const p of pts2D) {
              minU = Math.min(minU, p.u);
              maxU = Math.max(maxU, p.u);
              minV = Math.min(minV, p.v);
              maxV = Math.max(maxV, p.v);
            }
          }

          // Traccia segmenti di intersezione che giacciono sul piano di taglio per formare il cappuccio
          for (let i = 0; i < clipped.length; i++) {
            const pA = clipped[i];
            const pB = clipped[(i + 1) % clipped.length];
            const dA =
              (pA.x - origin.x) * normal.x +
              (pA.y - origin.y) * normal.y +
              (pA.z - origin.z) * normal.z;
            const dB =
              (pB.x - origin.x) * normal.x +
              (pB.y - origin.y) * normal.y +
              (pB.z - origin.z) * normal.z;
            if (Math.abs(dA) < 0.15 && Math.abs(dB) < 0.15) {
              cutEdgesForLoop.push({ p0: pA, p1: pB });
            }
          }
        }
      });

      // 1B. Ritaglio diretto degli spigoli geometrici reali (conservando la corretta adiacenza delle facce f0 e f1)
      mesh.edges.forEach((edge) => {
        const p0 = mesh.vertices[edge.v0];
        const p1 = mesh.vertices[edge.v1];
        if (!p0 || !p1) return;

        const d0 =
          (p0.x - origin.x) * normal.x +
          (p0.y - origin.y) * normal.y +
          (p0.z - origin.z) * normal.z;
        const d1 =
          (p1.x - origin.x) * normal.x +
          (p1.y - origin.y) * normal.y +
          (p1.z - origin.z) * normal.z;

        let segP0 = p0;
        let segP1 = p1;

        if (d0 <= 0.05 && d1 <= 0.05) {
          // Entrambi conservati
        } else if (d0 <= 0.05 && d1 > 0.05) {
          const t = -d0 / (d1 - d0);
          segP1 = {
            x: p0.x + t * (p1.x - p0.x),
            y: p0.y + t * (p1.y - p0.y),
            z: p0.z + t * (p1.z - p0.z),
          };
        } else if (d1 <= 0.05 && d0 > 0.05) {
          const t = -d1 / (d0 - d1);
          segP0 = {
            x: p1.x + t * (p0.x - p1.x),
            y: p1.y + t * (p0.y - p1.y),
            z: p1.z + t * (p0.z - p1.z),
          };
        } else {
          return; // Entrambi tagliati via
        }

        const solidEdgeStyle = getSolidEdgeStyle(solidColor);
        candidateEdges.push({
          solidId: solid.id,
          p0: segP0,
          p1: segP1,
          f0: edge.faces[0],
          f1: edge.faces[1],
          isCut: false,
          kind: edge.kind,
          color: solidEdgeStyle.color,
          width: solidEdgeStyle.width,
        });
      });

      // 1C. Superficie di taglio (Cappuccio di sezione) con tratteggio tecnico
      if (cutEdgesForLoop.length >= 3) {
        const loops = chainSegmentsIntoLoops(cutEdgesForLoop);
        const dotEye =
          normal.x * cam.obs.x + normal.y * cam.obs.y + normal.z * cam.obs.z;
        const capFacingObserver = dotEye > 0.001;

        for (const loop of loops) {
          if (loop.length < 3) continue;

          if (capFacingObserver) {
            let pts2D = loop.map(projectPointToAxonometric);
            let area = polySignedArea(pts2D);

            if (area < 0) {
              loop.reverse();
              pts2D = loop.map(projectPointToAxonometric);
              area = polySignedArea(pts2D);
            }

            if (area > 0.05) {
              const avgD = pts2D.reduce((sum, p) => sum + p.depth, 0) / pts2D.length;
              const capFill = computeSectionCapFill(
                normal,
                Boolean(sectionConfig.showHatching)
              );

              rawPolygons.push({
                solidId: solid.id,
                faceIdx: 99999,
                pts3D: loop,
                pts2D,
                p0: loop[0],
                normal,
                fill: capFill,
                depth: avgD,
                isSectionCap: true,
              });

              for (const p of pts2D) {
                minU = Math.min(minU, p.u);
                maxU = Math.max(maxU, p.u);
                minV = Math.min(minV, p.v);
                maxV = Math.max(maxV, p.v);
              }
            }

            // Tratteggio tecnico a 45° visibile sopra la superficie di sezione
            if (sectionConfig.showHatching) {
              const hatchStyle = getHatchEdgeStyle();
              const hatches = generateTechnicalHatch3D(
                loop,
                origin,
                normal,
                sectionConfig.hatchAngleDeg ?? 45,
                sectionConfig.hatchSpacingMm ?? 3.0,
                sectionConfig.rotation,
                sectionConfig.flipCutSide
              );
              for (const h of hatches) {
                candidateEdges.push({
                  solidId: solid.id,
                  p0: h.p0,
                  p1: h.p1,
                  isCut: false,
                  isHatch: true,
                  kind: 'sharp',
                  color: hatchStyle.color,
                  width: hatchStyle.width,
                });
              }
            }
          }

          // Bordo di taglio vivo della sezione
          const cutStyle = getCutEdgeStyle();
          for (let i = 0; i < loop.length; i++) {
            candidateEdges.push({
              solidId: solid.id,
              p0: loop[i],
              p1: loop[(i + 1) % loop.length],
              isCut: true,
              kind: 'sharp',
              color: cutStyle.color,
              width: cutStyle.width,
            });
          }
        }
      }
    } else {
      // 1D. Solido integro (senza taglio)
      mesh.faces.forEach((f, fIdx) => {
        const pts3D = f.indices.map((i) => mesh.vertices[i]);
        const pts2D = pts3D.map(projectPointToAxonometric);
        const area = polySignedArea(pts2D);

        const fillColor = computeSolidFaceFill(solidColor, f.normal);

        if (area > 0.05) {
          const avgD = pts2D.reduce((sum, p) => sum + p.depth, 0) / pts2D.length;
          rawPolygons.push({
            solidId: solid.id,
            faceIdx: fIdx,
            pts3D,
            pts2D,
            p0: pts3D[0],
            normal: f.normal,
            fill: fillColor,
            depth: avgD,
            isSectionCap: false,
          });

          for (const p of pts2D) {
            minU = Math.min(minU, p.u);
            maxU = Math.max(maxU, p.u);
            minV = Math.min(minV, p.v);
            maxV = Math.max(maxV, p.v);
          }
        }
      });

      // Spigoli geometrici reali dell'oggetto BRep (con adiacenza facce f0 e f1)
      const solidEdgeStyle = getSolidEdgeStyle(solidColor);
      mesh.edges.forEach((e) => {
        const p0 = mesh.vertices[e.v0];
        const p1 = mesh.vertices[e.v1];
        if (!p0 || !p1) return;
        candidateEdges.push({
          solidId: solid.id,
          p0,
          p1,
          f0: e.faces[0],
          f1: e.faces[1],
          isCut: false,
          kind: e.kind,
          color: solidEdgeStyle.color,
          width: solidEdgeStyle.width,
        });
      });
    }
  }

  // 2. Calcolo del piano di sezione semitrasparente sezionatore nello spazio 3D
  // CRITICO: Il piano di sezione viene calcolato ORA ed i suoi vertici vengono inclusi
  // nei limiti minU, maxU, minV, maxV in modo che l'intera composizione e il piano
  // siano SEMPRE scalati per rimanere interamente visibili all'interno della finestra.
  const rawPlanes: Array<{
    points: Array<{ u: number; v: number }>;
    fill: string;
    stroke: string;
    strokeDash: string;
    strokeWidth: number;
    label: string;
    labelPos: { u: number; v: number };
    depth: number;
  }> = [];

  if (isSectionActive && sectionConfig) {
    const frame = computeSectionPlaneFrame(
      sectionConfig.rotation,
      sectionConfig.flipCutSide
    );
    const origin = sectionConfig.origin;

    const spanX = Math.max(40, maxX - minX);
    const spanY = Math.max(40, maxY - minY);
    const spanZ = Math.max(40, maxZ - minZ);
    const maxExtent = Math.max(spanX, spanY, spanZ, 55);
    const halfSize = maxExtent * 0.62;

    const u = frame.u;
    const v = frame.v;

    const corners3D: Vec3[] = [
      {
        x: origin.x - u.x * halfSize - v.x * halfSize,
        y: origin.y - u.y * halfSize - v.y * halfSize,
        z: origin.z - u.z * halfSize - v.z * halfSize,
      },
      {
        x: origin.x + u.x * halfSize - v.x * halfSize,
        y: origin.y + u.y * halfSize - v.y * halfSize,
        z: origin.z + u.z * halfSize - v.z * halfSize,
      },
      {
        x: origin.x + u.x * halfSize + v.x * halfSize,
        y: origin.y + u.y * halfSize + v.y * halfSize,
        z: origin.z + u.z * halfSize + v.z * halfSize,
      },
      {
        x: origin.x - u.x * halfSize + v.x * halfSize,
        y: origin.y - u.y * halfSize + v.y * halfSize,
        z: origin.z - u.z * halfSize + v.z * halfSize,
      },
    ];

    const projCorners = corners3D.map(projectPointToAxonometric);
    const avgDepth =
      origin.x * cam.obs.x + origin.y * cam.obs.y + origin.z * cam.obs.z;

    // Includi i vertici del piano di sezione nel bounding box per dimensionare correttamente la vista
    for (const p of projCorners) {
      minU = Math.min(minU, p.u);
      maxU = Math.max(maxU, p.u);
      minV = Math.min(minV, p.v);
      maxV = Math.max(maxV, p.v);
    }

    let topCornerIdx = 0;
    let minCornerV = projCorners[0].v;
    for (let i = 1; i < projCorners.length; i++) {
      if (projCorners[i].v < minCornerV) {
        minCornerV = projCorners[i].v;
        topCornerIdx = i;
      }
    }

    rawPlanes.push({
      points: projCorners.map((p) => ({ u: p.u, v: p.v })),
      fill: isPrintBw ? 'rgba(225, 29, 72, 0.10)' : 'rgba(244, 63, 94, 0.22)',
      stroke: isPrintBw ? '#9F1239' : '#E11D48',
      strokeDash: isPrintBw ? '2.2 1.2' : '2 1.2',
      strokeWidth: isPrintBw ? 0.36 : 0.32,
      label: sectionConfig.label || 'α',
      labelPos: {
        u: projCorners[topCornerIdx].u,
        v: projCorners[topCornerIdx].v - 2.0,
      },
      depth: avgDepth,
    });
  }

  if (rawPolygons.length === 0 || !isFinite(minU)) return null;

  // 3. Eliminazione duplicati tra spigoli candidati non orientati
  const dedupEdges: typeof candidateEdges = [];
  const edgeSeen = new Set<string>();
  const formatPtKey = (p: Vec3) =>
    `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${Math.round(p.z * 10)}`;

  for (const ce of candidateEdges) {
    const kA = formatPtKey(ce.p0);
    const kB = formatPtKey(ce.p1);
    if (kA === kB) continue;
    const key = kA < kB ? `${kA}_${kB}` : `${kB}_${kA}`;
    if (!edgeSeen.has(key)) {
      edgeSeen.add(key);
      dedupEdges.push(ce);
    }
  }

  // 4. Classificazione dinamica di visibilità e occultamento geometrico reale (HLR)
  const rawVisibleEdges: Array<{
    u0: number;
    v0: number;
    u1: number;
    v1: number;
    color: string;
    width: number;
    depth: number;
    isSectionCut: boolean;
    isHatch: boolean;
  }> = [];

  const rawHiddenEdges: Array<{
    u0: number;
    v0: number;
    u1: number;
    v1: number;
    color: string;
    width: number;
    depth: number;
    isSectionCut: boolean;
    isHatch: boolean;
  }> = [];

  for (const edge of dedupEdges) {
    const p0Proj = projectPointToAxonometric(edge.p0);
    const p1Proj = projectPointToAxonometric(edge.p1);

    if (edge.isCut || edge.isHatch) {
      const midPt = {
        x: (edge.p0.x + edge.p1.x) * 0.5,
        y: (edge.p0.y + edge.p1.y) * 0.5,
        z: (edge.p0.z + edge.p1.z) * 0.5,
      };
      const projMid = projectPointToAxonometric(midPt);
      let isOccluded = false;
      for (const poly of rawPolygons) {
        if (poly.solidId === edge.solidId && poly.isSectionCap) {
          continue;
        }
        if (pointInPoly2D(projMid.u, projMid.v, poly.pts2D)) {
          const depthAtPt = getFaceDepthAtSample(
            midPt,
            projMid.depth,
            poly.p0,
            poly.normal,
            cam.obs
          );
          if (depthAtPt > projMid.depth + 0.22) {
            isOccluded = true;
            break;
          }
        }
      }
      if (edge.isHatch) {
        if (!isOccluded) {
          rawVisibleEdges.push({
            u0: p0Proj.u,
            v0: p0Proj.v,
            u1: p1Proj.u,
            v1: p1Proj.v,
            color: edge.color,
            width: edge.width,
            depth: (p0Proj.depth + p1Proj.depth) / 2,
            isSectionCut: false,
            isHatch: true,
          });
        }
      } else {
        if (isOccluded) {
          rawHiddenEdges.push({
            u0: p0Proj.u,
            v0: p0Proj.v,
            u1: p1Proj.u,
            v1: p1Proj.v,
            color: getHiddenCutColor(),
            width: isPrintBw ? 0.24 : 0.22,
            depth: (p0Proj.depth + p1Proj.depth) / 2,
            isSectionCut: true,
            isHatch: false,
          });
        } else {
          rawVisibleEdges.push({
            u0: p0Proj.u,
            v0: p0Proj.v,
            u1: p1Proj.u,
            v1: p1Proj.v,
            color: edge.color,
            width: edge.width,
            depth: (p0Proj.depth + p1Proj.depth) / 2,
            isSectionCut: true,
            isHatch: false,
          });
        }
      }
      continue;
    }

    let front0 = false;
    let front1 = false;
    if (edge.f0 !== undefined) {
      front0 = rawPolygons.some(
        (rp) => rp.solidId === edge.solidId && rp.faceIdx === edge.f0
      );
    }
    if (edge.f1 !== undefined) {
      front1 = rawPolygons.some(
        (rp) => rp.solidId === edge.solidId && rp.faceIdx === edge.f1
      );
    }

    // Gestione superfici curve: solo silhouette
    if (edge.kind === 'smooth') {
      const isSil = (front0 && !front1) || (!front0 && front1);
      if (!isSil) continue;
    }

    // Se entrambe le facce adiacenti sono rivolte all'indietro: spigolo posteriore nascosto
    const isSelfBack = !front0 && !front1;
    if (isSelfBack) {
      rawHiddenEdges.push({
        u0: p0Proj.u,
        v0: p0Proj.v,
        u1: p1Proj.u,
        v1: p1Proj.v,
        color: getHiddenEdgeColor(),
        width: isPrintBw ? 0.18 : 0.16,
        depth: (p0Proj.depth + p1Proj.depth) / 2,
        isSectionCut: false,
        isHatch: false,
      });
      continue;
    }

    // Suddivisione dello spigolo in sub-segmenti per testare l'occlusione da parte di altre facce
    const edgeLen = Math.hypot(
      edge.p1.x - edge.p0.x,
      edge.p1.y - edge.p0.y,
      edge.p1.z - edge.p0.z
    );
    const numSub = edgeLen > 40 ? 4 : edgeLen > 15 ? 2 : 1;

    const subStatuses: boolean[] = [];
    for (let k = 0; k < numSub; k++) {
      const tMid = (k + 0.5) / numSub;
      const subMid = {
        x: edge.p0.x + (edge.p1.x - edge.p0.x) * tMid,
        y: edge.p0.y + (edge.p1.y - edge.p0.y) * tMid,
        z: edge.p0.z + (edge.p1.z - edge.p0.z) * tMid,
      };
      const projMid = projectPointToAxonometric(subMid);

      let isOccluded = false;
      for (const poly of rawPolygons) {
        if (
          poly.solidId === edge.solidId &&
          (poly.faceIdx === edge.f0 || poly.faceIdx === edge.f1)
        ) {
          continue;
        }

        if (pointInPoly2D(projMid.u, projMid.v, poly.pts2D)) {
          const depthAtPt = getFaceDepthAtSample(
            subMid,
            projMid.depth,
            poly.p0,
            poly.normal,
            cam.obs
          );
          if (depthAtPt > projMid.depth + 0.18) {
            isOccluded = true;
            break;
          }
        }
      }
      subStatuses.push(isOccluded);
    }

    // Fonde intervalli consecutivi con il medesimo stato di visibilità
    let intervalStart = 0;
    while (intervalStart < numSub) {
      let intervalEnd = intervalStart + 1;
      const currentOccluded = subStatuses[intervalStart];
      while (
        intervalEnd < numSub &&
        subStatuses[intervalEnd] === currentOccluded
      ) {
        intervalEnd++;
      }

      const tA = intervalStart / numSub;
      const tB = intervalEnd / numSub;
      const ptA = {
        x: edge.p0.x + (edge.p1.x - edge.p0.x) * tA,
        y: edge.p0.y + (edge.p1.y - edge.p0.y) * tA,
        z: edge.p0.z + (edge.p1.z - edge.p0.z) * tA,
      };
      const ptB = {
        x: edge.p0.x + (edge.p1.x - edge.p0.x) * tB,
        y: edge.p0.y + (edge.p1.y - edge.p0.y) * tB,
        z: edge.p0.z + (edge.p1.z - edge.p0.z) * tB,
      };
      const projA = projectPointToAxonometric(ptA);
      const projB = projectPointToAxonometric(ptB);
      const avgD = (projA.depth + projB.depth) / 2;

      if (currentOccluded) {
        rawHiddenEdges.push({
          u0: projA.u,
          v0: projA.v,
          u1: projB.u,
          v1: projB.v,
          color: getHiddenEdgeColor(),
          width: isPrintBw ? 0.18 : 0.16,
          depth: avgD,
          isSectionCut: false,
          isHatch: false,
        });
      } else {
        rawVisibleEdges.push({
          u0: projA.u,
          v0: projA.v,
          u1: projB.u,
          v1: projB.v,
          color: edge.color,
          width: edge.width,
          depth: avgD,
          isSectionCut: false,
          isHatch: false,
        });
      }

      intervalStart = intervalEnd;
    }
  }

  // 5. Ordinamento in profondità (Painter's Algorithm)
  rawPolygons.sort((a, b) => a.depth - b.depth);
  rawVisibleEdges.sort((a, b) => a.depth - b.depth);
  rawHiddenEdges.sort((a, b) => a.depth - b.depth);

  // 6. Calcolo scala e centratura all'interno dell'area grafica della finestra
  // Altezza intestazione ridotta (3.8 mm) per limitare gli spazi verticali superflui
  const headerHeight = 3.8;
  const paddingX = 3.5;
  const paddingY = 3.5;

  const targetW = box.width - paddingX * 2;
  const targetH = box.height - headerHeight - paddingY * 2;

  const geomW = Math.max(1, maxU - minU);
  const geomH = Math.max(1, maxV - minV);

  const modelZoom = Math.max(0.5, Math.min(2.8, options?.zoom ?? 1.0));
  const modelPanX = options?.panX ?? 0;
  const modelPanY = options?.panY ?? 0;

  const scale = Math.min(targetW / geomW, targetH / geomH) * modelZoom;

  const centerTargetX = box.x + paddingX + targetW / 2 + modelPanX;
  const centerTargetY = box.y + headerHeight + paddingY + targetH / 2 + modelPanY;

  const centerGeomU = (minU + maxU) / 2;
  const centerGeomV = (minV + maxV) / 2;

  const mapToBox = (u: number, v: number) => ({
    x: Number((centerTargetX + (u - centerGeomU) * scale).toFixed(2)),
    y: Number((centerTargetY + (v - centerGeomV) * scale).toFixed(2)),
  });

  // Poligoni N-gon reali senza triangolazione interna (elimina qualsiasi diagonale sulle facce)
  const polygons: AxonometricProjectedPolygon[] = rawPolygons.map((poly) => ({
    points: poly.pts2D.map((p) => mapToBox(p.u, p.v)),
    fill: poly.fill,
    depth: poly.depth,
    isSectionCap: poly.isSectionCap,
  }));

  // Generazione compatibile dei triangoli per eventuali chiamate legacy
  const triangles: AxonometricProjectedTriangle[] = [];
  for (const poly of polygons) {
    if (poly.points.length >= 3) {
      for (let i = 1; i < poly.points.length - 1; i++) {
        triangles.push({
          p0: poly.points[0],
          p1: poly.points[i],
          p2: poly.points[i + 1],
          fill: poly.fill,
          stroke: poly.fill,
          depth: poly.depth,
          isSectionCap: poly.isSectionCap,
        });
      }
    }
  }

  const edges: AxonometricProjectedEdge[] = rawVisibleEdges.map((e) => ({
    p0: mapToBox(e.u0, e.v0),
    p1: mapToBox(e.u1, e.v1),
    color: e.color,
    width: e.width,
    depth: e.depth,
    isSectionCut: e.isSectionCut,
    isHatch: e.isHatch,
    isHidden: false,
  }));

  const hiddenEdges: AxonometricProjectedEdge[] = rawHiddenEdges.map((e) => ({
    p0: mapToBox(e.u0, e.v0),
    p1: mapToBox(e.u1, e.v1),
    color: e.color,
    width: e.width,
    depth: e.depth,
    isSectionCut: false,
    isHatch: false,
    isHidden: true,
  }));

  const sectionPlanes: AxonometricProjectedPlane[] = rawPlanes.map((p) => ({
    points: p.points.map((pt) => mapToBox(pt.u, pt.v)),
    fill: p.fill,
    stroke: p.stroke,
    strokeDash: p.strokeDash,
    strokeWidth: p.strokeWidth,
    label: p.label,
    labelPos: p.labelPos ? mapToBox(p.labelPos.u, p.labelPos.v) : undefined,
    depth: p.depth,
  }));

  // Mini assi cartesiani x, y, z in basso a sinistra orientati coerentemente con la camera 3D
  const axisLen = 5.5;
  const axisOrigin = {
    x: box.x + 7.5,
    y: box.y + box.height - 6.5,
  };

  const projAxisX = projectPointToAxonometric({ x: 1, y: 0, z: 0 });
  const projAxisY = projectPointToAxonometric({ x: 0, y: 1, z: 0 });
  const projAxisZ = projectPointToAxonometric({ x: 0, y: 0, z: 1 });

  const axes = [
    {
      x1: axisOrigin.x,
      y1: axisOrigin.y,
      x2: axisOrigin.x + axisLen * projAxisX.u,
      y2: axisOrigin.y + axisLen * projAxisX.v,
      color: isPrintBw ? '#B91C1C' : '#DC2626',
      label: 'x',
    },
    {
      x1: axisOrigin.x,
      y1: axisOrigin.y,
      x2: axisOrigin.x + axisLen * projAxisY.u,
      y2: axisOrigin.y + axisLen * projAxisY.v,
      color: isPrintBw ? '#15803D' : '#16A34A',
      label: 'y',
    },
    {
      x1: axisOrigin.x,
      y1: axisOrigin.y,
      x2: axisOrigin.x + axisLen * projAxisZ.u,
      y2: axisOrigin.y + axisLen * projAxisZ.v,
      color: isPrintBw ? '#1D4ED8' : '#3B82F6',
      label: 'z',
    },
  ];

  return {
    box,
    polygons,
    triangles,
    edges,
    hiddenEdges,
    sectionPlanes,
    axes,
  };
}

/**
 * Renderizza l'anteprima assonometrica 3D sul canvas (per esportazioni PNG, JPEG e PDF)
 * con clipping rigoroso, angoli retti e rendering pulito degli spigoli.
 */
export function renderAxonometricPreviewToCanvas(
  ctx: CanvasRenderingContext2D,
  data: AxonometricPreviewData,
  toCanvasPx: (mmX: number, mmY: number) => { x: number; y: number },
  scale: number,
  paperBg = '#FFFFFF',
  frameStroke = '#94A3B8'
): void {
  const pTopLeft = toCanvasPx(data.box.x, data.box.y);
  const pBottomRight = toCanvasPx(
    data.box.x + data.box.width,
    data.box.y + data.box.height
  );

  const cardX = pTopLeft.x;
  const cardY = pTopLeft.y;
  const cardW = pBottomRight.x - pTopLeft.x;
  const cardH = pBottomRight.y - pTopLeft.y;

  ctx.save();

  // 1. Sfondo e cornice squadrata della card (angoli retti, rx = 0)
  ctx.fillStyle = paperBg;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  ctx.strokeStyle = frameStroke;
  ctx.lineWidth = Math.max(1.0, scale * 0.35);
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  // 2. Intestazione compatta (3.8 mm)
  const headerHPx = (cardH * 3.8) / data.box.height;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.fillRect(cardX, cardY, cardW, headerHPx);

  ctx.strokeStyle = frameStroke;
  ctx.lineWidth = Math.max(0.6, scale * 0.2);
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + headerHPx);
  ctx.lineTo(cardX + cardW, cardY + headerHPx);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.max(9, Math.round(scale * 1.8))}px "Inter", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Composizione 3D',
    cardX + Math.round(scale * 2.2),
    cardY + headerHPx * 0.52
  );

  // 3. Ritaglio (clipping) all'interno dell'area grafica della card
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX + 1, cardY + headerHPx + 1, cardW - 2, cardH - headerHPx - 2);
  ctx.clip();

  // 4A. Render spigoli nascosti (tratteggiati) se richiesto (es. modalità trasparente)
  if (data.hiddenEdges && data.hiddenEdges.length > 0) {
    ctx.save();
    ctx.setLineDash([Math.max(2.5, scale * 1.5), Math.max(1.8, scale * 1.0)]);
    for (const hEdge of data.hiddenEdges) {
      const e0 = toCanvasPx(hEdge.p0.x, hEdge.p0.y);
      const e1 = toCanvasPx(hEdge.p1.x, hEdge.p1.y);
      ctx.beginPath();
      ctx.moveTo(e0.x, e0.y);
      ctx.lineTo(e1.x, e1.y);
      ctx.strokeStyle = hEdge.color;
      ctx.lineWidth = Math.max(0.5, hEdge.width * scale * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4B. Render facce 3D piene e uniformi come POLIGONI N-GON (SENZA DIAGONALI INTERNE)
  const polysToDraw =
    data.polygons && data.polygons.length > 0
      ? data.polygons
      : data.triangles.map((t) => ({
          points: [t.p0, t.p1, t.p2],
          fill: t.fill,
          depth: t.depth,
        }));

  for (const poly of polysToDraw) {
    if (poly.points.length < 3) continue;
    ctx.beginPath();
    const first = toCanvasPx(poly.points[0].x, poly.points[0].y);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < poly.points.length; i++) {
      const pt = toCanvasPx(poly.points[i].x, poly.points[i].y);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fillStyle = poly.fill;
    ctx.fill();
  }

  // 5. Render spigoli geometricamente reali e contorno della sezione
  for (const edge of data.edges) {
    const e0 = toCanvasPx(edge.p0.x, edge.p0.y);
    const e1 = toCanvasPx(edge.p1.x, edge.p1.y);

    ctx.beginPath();
    ctx.moveTo(e0.x, e0.y);
    ctx.lineTo(e1.x, e1.y);
    ctx.strokeStyle = edge.color;
    ctx.lineWidth = Math.max(0.6, edge.width * scale * 1.5);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 6. Render piano di sezione semitrasparente
  if (data.sectionPlanes) {
    for (const plane of data.sectionPlanes) {
      if (plane.points.length < 3) continue;

      ctx.beginPath();
      const first = toCanvasPx(plane.points[0].x, plane.points[0].y);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < plane.points.length; i++) {
        const pt = toCanvasPx(plane.points[i].x, plane.points[i].y);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();

      ctx.fillStyle = plane.fill;
      ctx.fill();

      ctx.strokeStyle = plane.stroke;
      ctx.lineWidth = Math.max(0.8, plane.strokeWidth * scale);
      ctx.setLineDash([Math.max(3, scale * 2), Math.max(2, scale * 1.2)]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (plane.label && plane.labelPos) {
        const lp = toCanvasPx(plane.labelPos.x, plane.labelPos.y);
        ctx.fillStyle = plane.stroke;
        ctx.font = `700 ${Math.max(9, Math.round(scale * 1.8))}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(plane.label, lp.x, lp.y);
      }
    }
  }

  // 7. Mini assi x, y, z
  for (const ax of data.axes) {
    const a1 = toCanvasPx(ax.x1, ax.y1);
    const a2 = toCanvasPx(ax.x2, ax.y2);

    ctx.strokeStyle = ax.color;
    ctx.lineWidth = Math.max(1.0, scale * 0.3);
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.stroke();

    ctx.fillStyle = ax.color;
    ctx.font = `600 ${Math.max(8, Math.round(scale * 1.8))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      ax.label,
      a2.x + (a2.x - a1.x) * 0.4,
      a2.y + (a2.y - a1.y) * 0.4
    );
  }

  ctx.restore();
  ctx.restore();
}
