import {
  BRepEdge,
  BRepFace,
  BRepMesh,
  BRepTriangle,
  ConstructionCorrespondence,
  ContinuousSectionTrace2D,
  ProjectionPlaneId,
  SectionIntersectionPolygon,
  SectionPlane3DIntersectionLine,
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SectionPlaneTrace2D,
  SectionResult,
  SolidInstance,
  Vec2,
  Vec3,
} from '../types/geometry';
import { buildSolidBRep } from './solidsGeometry';
import {
  composeSolidMatrix,
  transformPoint,
  vec3Add,
  vec3Cross,
  vec3Dot,
  vec3Length,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
} from './transforms3d';
import { TRIEDRO_PLANES } from './triedro';
import {
  generate2DHatchingInPolygon,
  computeTrueSectionShape,
  computeTrueSectionTriedroBounds,
  type TrueSectionTriedroBounds,
  computePolygon3DArea,
  computePolygon2DArea,
  computePolygon3DEdgeLengths,
  computePolygon2DEdgeLengths,
  computePolygon3DAnglesDeg,
  computePolygon2DAnglesDeg,
} from './trueSectionEngine';

export {
  computeTrueSectionShape,
  computeTrueSectionTriedroBounds,
  type TrueSectionTriedroBounds,
  computePolygon3DArea,
  computePolygon2DArea,
  computePolygon3DEdgeLengths,
  computePolygon2DEdgeLengths,
  computePolygon3DAnglesDeg,
  computePolygon2DAnglesDeg,
  generate2DHatchingInPolygon,
};

const EPSILON = 1e-4;

/**
 * Terna ortonormale solidale al piano di sezione:
 * - u: Asse X locale (primo asse contenuto nel piano)
 * - v: Asse Y locale (secondo asse contenuto nel piano, perpendicolare a u)
 * - normal: Asse Z locale (normale al piano di taglio)
 */
export interface SectionPlaneFrame {
  u: Vec3;
  v: Vec3;
  normal: Vec3;
}

/**
 * Calcola la terna ortonormale solidale al piano di sezione in base agli angoli di rotazione.
 * Riferimento neutro a 0° (rx=0, ry=0, rz=0):
 * - Il piano è orizzontale e parallelo al piano globale XY (PO).
 * - u_local coincide con l'asse X globale (1, 0, 0).
 * - v_local coincide con l'asse Y globale (0, 1, 0).
 * - normal coincide con la verticale Z globale (0, 0, 1).
 *
 * Rotazioni intrinseche composte: R = Rx(rx) * Ry(ry) * Rz(rz)
 * - rx inclina il piano attorno al suo asse X locale.
 * - ry inclina il piano attorno al suo asse Y locale (solidale al piano inclinato).
 * - rz ruota il piano nel piano stesso attorno alla sua normale (senza alterare la direzione della normale).
 */
export function computeSectionPlaneFrame(
  rotationDeg: Vec3 = { x: 0, y: 0, z: 0 },
  flipCutSide = false
): SectionPlaneFrame {
  const rx = (rotationDeg.x * Math.PI) / 180;
  const ry = (rotationDeg.y * Math.PI) / 180;
  const rz = (rotationDeg.z * Math.PI) / 180;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Colonna 0: Asse X locale u
  let u: Vec3 = {
    x: cy * cz,
    y: sx * sy * cz + cx * sz,
    z: -cx * sy * cz + sx * sz,
  };

  // Colonna 1: Asse Y locale v
  let v: Vec3 = {
    x: -cy * sz,
    y: -sx * sy * sz + cx * cz,
    z: cx * sy * sz + sx * cz,
  };

  // Colonna 2: Asse Z locale normal (normale al piano)
  // Dipende esclusivamente dalle inclinazioni X e Y; la rotazione pura Z non modifica la normale!
  let normal: Vec3 = {
    x: sy,
    y: -sx * cy,
    z: cx * cy,
  };

  if (flipCutSide) {
    normal = vec3Scale(normal, -1);
    u = vec3Scale(u, -1);
  }

  return {
    u: vec3Normalize(u),
    v: vec3Normalize(v),
    normal: vec3Normalize(normal),
  };
}

/**
 * Calcola il vettore normale unitario del piano di sezione in base
 * agli angoli di rotazione in gradi e all'eventuale inversione del verso.
 * A 0° (X=0, Y=0, Z=0) il piano è sempre orizzontale, parallelo a XY (PO).
 */
export function computeSectionPlaneNormal(
  _preset?: SectionPlaneOrientation,
  rotationDeg: Vec3 = { x: 0, y: 0, z: 0 },
  flipCutSide = false
): Vec3 {
  return computeSectionPlaneFrame(rotationDeg, flipCutSide).normal;
}

/**
 * Trova l'intersezione tra un triangolo e un piano definito da (origin, normal).
 * Restituisce il segmento di intersezione orientato (p0, p1) se esiste.
 */
function intersectTriangleWithPlane(
  tri: BRepTriangle,
  origin: Vec3,
  normal: Vec3
): { p0: Vec3; p1: Vec3 } | null {
  const d0 = vec3Dot(vec3Sub(tri.v0, origin), normal);
  const d1 = vec3Dot(vec3Sub(tri.v1, origin), normal);
  const d2 = vec3Dot(vec3Sub(tri.v2, origin), normal);

  // Se tutti i vertici sono dallo stesso lato, nessun taglio
  if ((d0 > EPSILON && d1 > EPSILON && d2 > EPSILON) ||
      (d0 < -EPSILON && d1 < -EPSILON && d2 < -EPSILON)) {
    return null;
  }

  const pts: Vec3[] = [];
  const edges: [Vec3, Vec3, number, number][] = [
    [tri.v0, tri.v1, d0, d1],
    [tri.v1, tri.v2, d1, d2],
    [tri.v2, tri.v0, d2, d0],
  ];

  for (const [va, vb, da, db] of edges) {
    if (Math.abs(da) < EPSILON && Math.abs(db) < EPSILON) {
      // Bordo coplanare
      continue;
    }
    if ((da > 0 && db <= 0) || (da <= 0 && db > 0)) {
      const denom = db - da;
      if (Math.abs(denom) > 1e-7) {
        const t = -da / denom;
        const pt = vec3Add(va, vec3Scale(vec3Sub(vb, va), t));
        pts.push(pt);
      }
    }
  }

  if (pts.length < 2) return null;

  // Rimuovi punti duplicati troppo vicini
  const p0 = pts[0];
  let p1 = pts[1];
  for (let i = 1; i < pts.length; i++) {
    if (vec3Length(vec3Sub(pts[i], p0)) > 0.01) {
      p1 = pts[i];
      break;
    }
  }

  if (vec3Length(vec3Sub(p1, p0)) < 0.05) return null;

  // Orienta coerentemente il segmento secondo il prodotto normale
  const triNorm = tri.normal;
  const cutDir = vec3Cross(triNorm, normal);
  const segDir = vec3Sub(p1, p0);
  if (vec3Dot(segDir, cutDir) < 0) {
    return { p0: p1, p1: p0 };
  }
  return { p0, p1 };
}

/**
 * Pulisce un anello poligonale di intersezione 3D:
 * 1. Elimina punti duplicati o quasi coincidenti entro la tolleranza (distanza < tol).
 * 2. Elimina i vertici intermedi collineari generati artificialmente dall'intersezione
 *    con facce piane del solido suddivise in triangoli multipli.
 * Garantisce che vengano conservati esclusivamente i vertici effettivi e reali della sezione.
 */
export function cleanSectionPolygonVertices(
  loop: Vec3[],
  tol = 0.25,
  collinearityDeg = 3.0
): Vec3[] {
  if (!loop || loop.length < 3) return loop || [];

  // 1. Rimozione rigorosa di duplicati (sia consecutivi che globali) mantenendo l'ordine perimetrale
  let pts: Vec3[] = [];
  for (let i = 0; i < loop.length; i++) {
    const curr = loop[i];
    const isDup = pts.some((p) => vec3Length(vec3Sub(curr, p)) <= tol);
    if (!isDup) {
      pts.push(curr);
    }
  }

  if (pts.length < 3) return pts;

  // 2. Rimozione vertici intermedi collineari (prodotti da facce piane triangolate o campionamento)
  const radTol = (collinearityDeg * Math.PI) / 180;
  let changed = true;
  let iterations = 0;

  while (changed && pts.length > 3 && iterations < 15) {
    changed = false;
    iterations++;
    const filtered: Vec3[] = [];
    const n = pts.length;

    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];

      const v1 = vec3Sub(curr, prev);
      const v2 = vec3Sub(next, curr);
      const len1 = vec3Length(v1);
      const len2 = vec3Length(v2);

      if (len1 <= tol || len2 <= tol) {
        changed = true;
        continue;
      }

      const u1 = vec3Scale(v1, 1 / len1);
      const u2 = vec3Scale(v2, 1 / len2);

      const cross = vec3Cross(u1, u2);
      const sinTheta = vec3Length(cross);
      const dot = vec3Dot(u1, u2);

      // Se i due vettori sono allineati nello stesso verso (angolo < radTol e dot > 0.95),
      // il vertice curr è un punto intermedio collineare lungo lo spigolo di taglio e va eliminato.
      if (sinTheta < Math.sin(radTol) && dot > 0.95) {
        changed = true;
        continue;
      }

      filtered.push(curr);
    }

    pts = filtered;
  }

  return pts;
}

/**
 * Collega i segmenti di taglio non ordinati per formare anelli poligonali chiusi.
 */
export function chainSegmentsIntoLoops(
  segments: { p0: Vec3; p1: Vec3 }[]
): Vec3[][] {
  if (segments.length === 0) return [];

  const remaining = segments.map((s) => ({ ...s, used: false }));
  const loops: Vec3[][] = [];
  const TOL = 0.5; // tolleranza distanza in mm

  for (let startIdx = 0; startIdx < remaining.length; startIdx++) {
    if (remaining[startIdx].used) continue;

    remaining[startIdx].used = true;
    const loop: Vec3[] = [remaining[startIdx].p0, remaining[startIdx].p1];
    let currentEnd = remaining[startIdx].p1;

    let expanded = true;
    while (expanded) {
      expanded = false;
      let bestDist = Infinity;
      let bestIdx = -1;
      let bestFlip = false;

      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i].used) continue;
        const dForward = vec3Length(vec3Sub(remaining[i].p0, currentEnd));
        const dBackward = vec3Length(vec3Sub(remaining[i].p1, currentEnd));

        if (dForward < TOL && dForward < bestDist) {
          bestDist = dForward;
          bestIdx = i;
          bestFlip = false;
        } else if (dBackward < TOL && dBackward < bestDist) {
          bestDist = dBackward;
          bestIdx = i;
          bestFlip = true;
        }
      }

      if (bestIdx !== -1) {
        remaining[bestIdx].used = true;
        const nextPt = bestFlip ? remaining[bestIdx].p0 : remaining[bestIdx].p1;
        loop.push(nextPt);
        currentEnd = nextPt;
        expanded = true;

        // Se l'anello si è chiuso con il punto iniziale, stop loop
        if (vec3Length(vec3Sub(currentEnd, loop[0])) < TOL) {
          break;
        }
      }
    }

    if (loop.length >= 3) {
      // Rimuovi eventuale punto finale duplicato con il vertice 0
      if (vec3Length(vec3Sub(loop[loop.length - 1], loop[0])) < TOL) {
        loop.pop();
      }
      if (loop.length >= 3) {
        const cleaned = cleanSectionPolygonVertices(loop);
        if (cleaned.length >= 3) {
          loops.push(cleaned);
        } else {
          loops.push(loop);
        }
      }
    }
  }

  return loops;
}

/**
 * Calcola una base ortonormale 2D (uAxis, vAxis) sul piano della normale.
 */
function getPlaneBasis(normal: Vec3): { uAxis: Vec3; vAxis: Vec3 } {
  let arb = Math.abs(normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const uAxis = vec3Normalize(vec3Cross(arb, normal));
  const vAxis = vec3Normalize(vec3Cross(normal, uAxis));
  return { uAxis, vAxis };
}

/**
 * Triangola un poligono planare 3D (Ear Clipping / Fan per rendering cap e calcolo area).
 */
function triangulatePlanarPolygon3D(
  vertices3D: Vec3[],
  origin: Vec3,
  normal: Vec3
): {
  triangles: { v0: Vec3; v1: Vec3; v2: Vec3; normal: Vec3 }[];
  areaMm2: number;
} {
  const n = vertices3D.length;
  if (n < 3) return { triangles: [], areaMm2: 0 };

  const { uAxis, vAxis } = getPlaneBasis(normal);

  // Proietta i vertici 3D nella base 2D del piano
  const pts2D: Vec2[] = vertices3D.map((p) => {
    const rel = vec3Sub(p, origin);
    return {
      x: vec3Dot(rel, uAxis),
      y: vec3Dot(rel, vAxis),
    };
  });

  // Calcola area orientata 2D (Shoelace formula)
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += pts2D[i].x * pts2D[j].y - pts2D[j].x * pts2D[i].y;
  }
  signedArea /= 2;

  // Triangolazione semplice per poligoni convessi o ear-clipping robusto
  const indices: number[] = [];
  for (let i = 0; i < n; i++) indices.push(i);

  // Se senso orario, inverti per ear-clipping standard CCW
  if (signedArea < 0) {
    indices.reverse();
  }

  const triIndices: [number, number, number][] = [];
  let iters = 0;
  while (indices.length > 3 && iters < 200) {
    iters++;
    let earFound = false;
    for (let i = 0; i < indices.length; i++) {
      const prev = indices[(i - 1 + indices.length) % indices.length];
      const curr = indices[i];
      const next = indices[(i + 1) % indices.length];

      const p0 = pts2D[prev];
      const p1 = pts2D[curr];
      const p2 = pts2D[next];

      // Angolo convesso
      const cp = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (cp <= 0) continue;

      // Verifica che nessun altro vertice sia all'interno dell'orecchio
      let inside = false;
      for (let j = 0; j < indices.length; j++) {
        const testIdx = indices[j];
        if (testIdx === prev || testIdx === curr || testIdx === next) continue;
        const pt = pts2D[testIdx];
        if (isPointInsideTriangle(pt, p0, p1, p2)) {
          inside = true;
          break;
        }
      }

      if (!inside) {
        triIndices.push([prev, curr, next]);
        indices.splice(i, 1);
        earFound = true;
        break;
      }
    }
    if (!earFound) {
      // Fallback fan triangulation se l'orecchio fallisce (es. bordi collineari)
      break;
    }
  }

  // Triangola i restanti
  if (indices.length === 3) {
    triIndices.push([indices[0], indices[1], indices[2]]);
  } else if (indices.length > 3) {
    for (let i = 1; i < indices.length - 1; i++) {
      triIndices.push([indices[0], indices[i], indices[i + 1]]);
    }
  }

  const resultTriangles = triIndices.map(([i0, i1, i2]) => ({
    v0: vertices3D[i0],
    v1: vertices3D[i1],
    v2: vertices3D[i2],
    normal,
  }));

  return {
    triangles: resultTriangles,
    areaMm2: Math.abs(signedArea),
  };
}

function isPointInsideTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const d1 = (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
  const d2 = (p.x - c.x) * (b.y - c.y) - (b.x - c.x) * (p.y - c.y);
  const d3 = (p.x - a.x) * (c.y - a.y) - (c.x - a.x) * (p.y - a.y);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/**
 * Genera segmenti di tratteggio tecnico paralleli inclinati (campitura a 45° ISO)
 * complanari alla superficie della sezione nello spazio 3D, rigorosamente contenuti
 * all'interno del contorno chiuso del poligono.
 * Utilizza lo stesso motore e logica unificata di calcolo di Vera Forma e Proiezioni 2D.
 */
export function generateTechnicalHatch3D(
  vertices3D: Vec3[],
  origin: Vec3,
  normal: Vec3,
  angleDeg = 45,
  spacingMm = 3,
  rotation?: Vec3,
  flipCutSide?: boolean
): { p0: Vec3; p1: Vec3 }[] {
  const n = vertices3D.length;
  if (n < 3) return [];

  let uAxis: Vec3;
  let vAxis: Vec3;
  if (rotation) {
    const frame = computeSectionPlaneFrame(rotation, flipCutSide);
    uAxis = frame.u;
    vAxis = frame.v;
  } else {
    const basis = getPlaneBasis(normal);
    uAxis = basis.uAxis;
    vAxis = basis.vAxis;
  }

  // Proietta i vertici 3D sul piano locale (u, v) solidale al piano secante
  const pts2D: Vec2[] = vertices3D.map((p) => {
    const rel = vec3Sub(p, origin);
    return {
      x: vec3Dot(rel, uAxis),
      y: vec3Dot(rel, vAxis),
    };
  });

  // Genera il tratteggio tecnico 2D unificato con la stessa logica di Vera Forma e Proiezioni
  const hatch2D = generate2DHatchingInPolygon(pts2D, spacingMm, angleDeg);

  // Rimappa ciascun segmento 2D nello spazio 3D complanare alla superficie di sezione
  return hatch2D.map((seg) => {
    const p0_3D = vec3Add(origin, vec3Add(vec3Scale(uAxis, seg.p0.x), vec3Scale(vAxis, seg.p0.y)));
    const p1_3D = vec3Add(origin, vec3Add(vec3Scale(uAxis, seg.p1.x), vec3Scale(vAxis, seg.p1.y)));
    return { p0: p0_3D, p1: p1_3D };
  });
}

/**
 * Converte una lettera greca generica nella denominazione rigorosa della traccia per piano:
 * - PO: t′α, t′β, t′γ...
 * - PV: t″α, t″β, t″γ...
 * - PL: t‴α, t‴β, t‴γ...
 */
export function getTraceLabelForPlane(
  plane: ProjectionPlaneId,
  greekLetter = 'α'
): string {
  const letter = (greekLetter || 'α').replace(/^[tT]['"′″‴\s]+/, '').trim() || 'α';
  switch (plane) {
    case 'PO':
      return `t′${letter}`;
    case 'PV':
      return `t″${letter}`;
    case 'PL':
      return `t‴${letter}`;
  }
}

/**
 * Calcola le linee di intersezione 3D rigorose tra il piano di sezione e i 3 piani fondamentali di proiezione (PO, PV, PL).
 * Ciascuna linea corrisponde esattamente all'intersezione del piano di taglio con la parete/pavimento del triedro [0, S]x[0, S].
 */
export function computeSectionPlane3DIntersections(
  config: SectionPlaneConfig,
  triedroSize = 200
): SectionPlane3DIntersectionLine[] {
  if (!config.enabled) return [];

  const origin = config.origin;
  const normal = config.normal;
  const S = triedroSize;
  const greekLetter = config.label || 'α';
  const intersections: SectionPlane3DIntersectionLine[] = [];

  const rhs = normal.x * origin.x + normal.y * origin.y + normal.z * origin.z;

  // 1. PO: z = 0, x in [0, S], y in [0, S]
  if (Math.hypot(normal.x, normal.y) > 0.02) {
    const pts = intersectLineWithBox2D(normal.x, normal.y, rhs, 0, S, 0, S);
    if (pts && Math.hypot(pts.p1.x - pts.p0.x, pts.p1.y - pts.p0.y) > 0.5) {
      intersections.push({
        plane: 'PO',
        p0: { x: pts.p0.x, y: pts.p0.y, z: 0 },
        p1: { x: pts.p1.x, y: pts.p1.y, z: 0 },
        label: getTraceLabelForPlane('PO', greekLetter),
        angleDeg: (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI,
      });
    }
  }

  // 2. PV: y = 0, x in [0, S], z in [0, S]
  if (Math.hypot(normal.x, normal.z) > 0.02) {
    const pts = intersectLineWithBox2D(normal.x, normal.z, rhs, 0, S, 0, S);
    if (pts && Math.hypot(pts.p1.x - pts.p0.x, pts.p1.y - pts.p0.y) > 0.5) {
      intersections.push({
        plane: 'PV',
        p0: { x: pts.p0.x, y: 0, z: pts.p0.y },
        p1: { x: pts.p1.x, y: 0, z: pts.p1.y },
        label: getTraceLabelForPlane('PV', greekLetter),
        angleDeg: (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI,
      });
    }
  }

  // 3. PL: x = S, y in [0, S], z in [0, S]
  if (Math.hypot(normal.y, normal.z) > 0.02) {
    const rhsPL = rhs - normal.x * S;
    const pts = intersectLineWithBox2D(normal.y, normal.z, rhsPL, 0, S, 0, S);
    if (pts && Math.hypot(pts.p1.x - pts.p0.x, pts.p1.y - pts.p0.y) > 0.5) {
      intersections.push({
        plane: 'PL',
        p0: { x: S, y: pts.p0.x, z: pts.p0.y },
        p1: { x: S, y: pts.p1.x, z: pts.p1.y },
        label: getTraceLabelForPlane('PL', greekLetter),
        angleDeg: (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI,
      });
    }
  }

  return intersections;
}

/**
 * Calcola le tracce del piano di sezione nelle tre proiezioni ortogonali 2D (PO, PV, PL)
 * con le denominazioni formali della geometria descrittiva: t′α, t″α, t‴α.
 */
export function computeSectionPlaneTraces2D(
  config: SectionPlaneConfig,
  triedroSize = 200
): SectionPlaneTrace2D[] {
  if (!config.enabled) return [];

  const origin = config.origin;
  const normal = config.normal;
  const S = triedroSize;
  const traces: SectionPlaneTrace2D[] = [];
  const rawLabel = config.label || 'α';

  // Tolleranza per determinare se il piano è parallelo a uno dei piani di proiezione
  const isParallelToPO = Math.abs(normal.x) < 0.05 && Math.abs(normal.y) < 0.05; // z = const
  const isParallelToPV = Math.abs(normal.x) < 0.05 && Math.abs(normal.z) < 0.05; // y = const
  const isParallelToPL = Math.abs(normal.y) < 0.05 && Math.abs(normal.z) < 0.05; // x = const

  // 1. TRACCIA SU PV (Prospetto frontale, coordinate Monge: u = X, v = Z, con y = 0)
  if (!isParallelToPV) {
    const rhs = normal.x * origin.x + normal.y * origin.y + normal.z * origin.z;
    const pts = intersectLineWithBox2D(normal.x, normal.z, rhs, 0, S, 0, S);
    if (pts) {
      const arrowDir = vec3Normalize({ x: -normal.x, y: 0, z: -normal.z });
      const angle = (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI;

      traces.push({
        plane: 'PV',
        p0: pts.p0,
        p1: pts.p1,
        arrowDirection: { x: arrowDir.x, y: arrowDir.z },
        label: getTraceLabelForPlane('PV', rawLabel),
        angleDeg: angle,
      });
    }
  }

  // 2. TRACCIA SU PO (Pianta dall'alto, coordinate Monge: u = X, v = Y, con z = 0)
  if (!isParallelToPO) {
    const rhs = normal.x * origin.x + normal.y * origin.y + normal.z * origin.z;
    const pts = intersectLineWithBox2D(normal.x, normal.y, rhs, 0, S, 0, S);
    if (pts) {
      const arrowDir = vec3Normalize({ x: -normal.x, y: -normal.y, z: 0 });
      const angle = (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI;

      traces.push({
        plane: 'PO',
        p0: pts.p0,
        p1: pts.p1,
        arrowDirection: { x: arrowDir.x, y: arrowDir.y },
        label: getTraceLabelForPlane('PO', rawLabel),
        angleDeg: angle,
      });
    }
  }

  // 3. TRACCIA SU PL (Fianco sinistro/profilo, coordinate Monge: u = Y, v = Z, con x = S o x = 0)
  if (!isParallelToPL) {
    const rhs = normal.x * (origin.x - S) + normal.y * origin.y + normal.z * origin.z;
    const pts = intersectLineWithBox2D(normal.y, normal.z, rhs, 0, S, 0, S);
    if (pts) {
      const arrowDir = vec3Normalize({ x: 0, y: -normal.y, z: -normal.z });
      const angle = (Math.atan2(pts.p1.y - pts.p0.y, pts.p1.x - pts.p0.x) * 180) / Math.PI;

      traces.push({
        plane: 'PL',
        p0: pts.p0,
        p1: pts.p1,
        arrowDirection: { x: arrowDir.y, y: arrowDir.z },
        label: getTraceLabelForPlane('PL', rawLabel),
        angleDeg: angle,
      });
    }
  }

  return traces;
}

/**
 * Calcola l'unica traccia continua del piano di sezione nella Vista 2D (Requisito 1: Continuità della linea di sezione).
 * La linea di sezione viene generata come un'unica traccia continua senza segmentazioni, interruzioni o vuoti
 * nel passaggio tra il piano orizzontale (PO), verticale (PV) e laterale (PL).
 * I cambi di piano e le intersezioni con gli assi mantengono la continuità grafica e geometrica assoluta.
 * Assegna le lettere greche progressive (Requisito 2: α, β, γ...) e colloca le frecce di direzione di vista
 * e le etichette esclusivamente alle due estremità esterne della linea continua.
 */
export function computeContinuousSectionTrace2D(
  config: SectionPlaneConfig,
  triedroSize = 200
): ContinuousSectionTrace2D | null {
  if (!config.enabled) return null;

  const origin = config.origin;
  const normal = config.normal;
  const S = triedroSize;
  const label = config.label || 'α';

  const rhs = normal.x * origin.x + normal.y * origin.y + normal.z * origin.z;
  const rhsPL = rhs - normal.x * S;

  const isParallelToPV = Math.abs(normal.x) < 0.05 && Math.abs(normal.z) < 0.05;
  const isParallelToPO = Math.abs(normal.x) < 0.05 && Math.abs(normal.y) < 0.05;
  const isParallelToPL = Math.abs(normal.y) < 0.05 && Math.abs(normal.z) < 0.05;

  // Intersezioni con i singoli quadranti da 0 a S
  const ptsPV = !isParallelToPV ? intersectLineWithBox2D(normal.x, normal.z, rhs, 0, S, 0, S) : null;
  const ptsPO = !isParallelToPO ? intersectLineWithBox2D(normal.x, normal.y, rhs, 0, S, 0, S) : null;
  const ptsPL = !isParallelToPL ? intersectLineWithBox2D(normal.y, normal.z, rhsPL, 0, S, 0, S) : null;

  // 1. Raccordo analitico esatto tra PV e PO sulla Linea di Terra (LT: y_sheet = 0)
  let jointLT: Vec2 | null = null;
  if (Math.abs(normal.x) > 0.01) {
    const xLT = rhs / normal.x;
    if (xLT >= -0.1 && xLT <= S + 0.1) {
      const clampedX = Math.max(0, Math.min(S, xLT));
      jointLT = { x: clampedX - S, y: 0 };
    }
  }

  // 2. Raccordo analitico esatto tra PV e PL sull'Asse Verticale Z (x_sheet = 0)
  let jointZ: Vec2 | null = null;
  if (Math.abs(normal.z) > 0.01) {
    const zV = (rhs - normal.x * S) / normal.z;
    if (zV >= -0.1 && zV <= S + 0.1) {
      const clampedZ = Math.max(0, Math.min(S, zV));
      jointZ = { x: 0, y: clampedZ };
    }
  }

  // 3. Raccordo analitico esatto tra PO e PL nel 4° quadrante (arco di ribaltamento)
  let yRibaltamento: number | null = null;
  if (Math.abs(normal.y) > 0.01) {
    const yR = (rhs - normal.x * S) / normal.y;
    if (yR >= -0.1 && yR <= S + 0.1) {
      yRibaltamento = Math.max(0, Math.min(S, yR));
    }
  }

  // Conversioni in coordinate sheet triedro:
  // PV: (x = X - S, y = Z)
  // PO: (x = X - S, y = -Y)
  // PL: (x = Y, y = Z)
  const segPV = ptsPV
    ? {
        p0: { x: ptsPV.p0.x - S, y: ptsPV.p0.y },
        p1: { x: ptsPV.p1.x - S, y: ptsPV.p1.y },
      }
    : null;

  const segPO = ptsPO
    ? {
        p0: { x: ptsPO.p0.x - S, y: -ptsPO.p0.y },
        p1: { x: ptsPO.p1.x - S, y: -ptsPO.p1.y },
      }
    : null;

  const segPL = ptsPL
    ? {
        p0: { x: ptsPL.p0.x, y: ptsPL.p0.y },
        p1: { x: ptsPL.p1.x, y: ptsPL.p1.y },
      }
    : null;

  // Snapping ai punti di raccordo esatti
  if (segPV) {
    if (jointLT) {
      if (Math.hypot(segPV.p0.x - jointLT.x, segPV.p0.y - jointLT.y) < 1.0) segPV.p0 = { ...jointLT };
      if (Math.hypot(segPV.p1.x - jointLT.x, segPV.p1.y - jointLT.y) < 1.0) segPV.p1 = { ...jointLT };
    }
    if (jointZ) {
      if (Math.hypot(segPV.p0.x - jointZ.x, segPV.p0.y - jointZ.y) < 1.0) segPV.p0 = { ...jointZ };
      if (Math.hypot(segPV.p1.x - jointZ.x, segPV.p1.y - jointZ.y) < 1.0) segPV.p1 = { ...jointZ };
    }
  }

  if (segPO) {
    if (jointLT) {
      if (Math.hypot(segPO.p0.x - jointLT.x, segPO.p0.y - jointLT.y) < 1.0) segPO.p0 = { ...jointLT };
      if (Math.hypot(segPO.p1.x - jointLT.x, segPO.p1.y - jointLT.y) < 1.0) segPO.p1 = { ...jointLT };
    }
    if (yRibaltamento !== null) {
      const pR = { x: 0, y: -yRibaltamento };
      if (Math.hypot(segPO.p0.x - pR.x, segPO.p0.y - pR.y) < 1.0) segPO.p0 = { ...pR };
      if (Math.hypot(segPO.p1.x - pR.x, segPO.p1.y - pR.y) < 1.0) segPO.p1 = { ...pR };
    }
  }

  if (segPL) {
    if (jointZ) {
      if (Math.hypot(segPL.p0.x - jointZ.x, segPL.p0.y - jointZ.y) < 1.0) segPL.p0 = { ...jointZ };
      if (Math.hypot(segPL.p1.x - jointZ.x, segPL.p1.y - jointZ.y) < 1.0) segPL.p1 = { ...jointZ };
    }
    if (yRibaltamento !== null) {
      const pR = { x: yRibaltamento, y: 0 };
      if (Math.hypot(segPL.p0.x - pR.x, segPL.p0.y - pR.y) < 1.0) segPL.p0 = { ...pR };
      if (Math.hypot(segPL.p1.x - pR.x, segPL.p1.y - pR.y) < 1.0) segPL.p1 = { ...pR };
    }
  }

  // Costruzione della polilinea continua
  let pointsSheet: Vec2[] = [];

  // Caso 1: Piano orizzontale o piani che attraversano PV e PL (unione attraverso asse Z)
  if (segPV && segPL && !segPO) {
    const pvOuter = jointZ && Math.hypot(segPV.p0.x - jointZ.x, segPV.p0.y - jointZ.y) < 0.1 ? segPV.p1 : segPV.p0;
    const plOuter = jointZ && Math.hypot(segPL.p0.x - jointZ.x, segPL.p0.y - jointZ.y) < 0.1 ? segPL.p1 : segPL.p0;
    const jZ = jointZ || { x: 0, y: segPV.p1.y };
    pointsSheet = [pvOuter, jZ, plOuter];
  }
  // Caso 2: Piano verticale di profilo o piani che attraversano PO e PV (unione attraverso LT)
  else if (segPO && segPV && !segPL) {
    const poOuter = jointLT && Math.hypot(segPO.p0.x - jointLT.x, segPO.p0.y - jointLT.y) < 0.1 ? segPO.p1 : segPO.p0;
    const pvOuter = jointLT && Math.hypot(segPV.p0.x - jointLT.x, segPV.p0.y - jointLT.y) < 0.1 ? segPV.p1 : segPV.p0;
    const jLT = jointLT || { x: segPO.p1.x, y: 0 };
    pointsSheet = [poOuter, jLT, pvOuter];
  }
  // Caso 3: Piano frontale (attraversa PO e PL tramite arco di ribaltamento nel 4° quadrante)
  else if (segPO && segPL && !segPV) {
    const pR_PO = { x: 0, y: -(yRibaltamento ?? 0) };
    const pR_PL = { x: yRibaltamento ?? 0, y: 0 };
    const poOuter = Math.hypot(segPO.p0.x - pR_PO.x, segPO.p0.y - pR_PO.y) < 0.5 ? segPO.p1 : segPO.p0;
    const plOuter = Math.hypot(segPL.p0.x - pR_PL.x, segPL.p0.y - pR_PL.y) < 0.5 ? segPL.p1 : segPL.p0;

    const arcPts: Vec2[] = [];
    if (yRibaltamento && yRibaltamento > 0.5) {
      const steps = 12;
      for (let s = 1; s < steps; s++) {
        const theta = -Math.PI / 2 + (Math.PI / 2) * (s / steps);
        arcPts.push({
          x: Number((yRibaltamento * Math.cos(theta)).toFixed(2)),
          y: Number((yRibaltamento * Math.sin(theta)).toFixed(2)),
        });
      }
    }
    pointsSheet = [poOuter, pR_PO, ...arcPts, pR_PL, plOuter];
  }
  // Caso 4: Piano generico o inclinato che attraversa tutti e tre i piani (PO -> LT -> PV -> Z -> PL)
  else if (segPO && segPV && segPL) {
    const poOuter = jointLT && Math.hypot(segPO.p0.x - jointLT.x, segPO.p0.y - jointLT.y) < 0.5 ? segPO.p1 : segPO.p0;
    const plOuter = jointZ && Math.hypot(segPL.p0.x - jointZ.x, segPL.p0.y - jointZ.y) < 0.5 ? segPL.p1 : segPL.p0;
    const jLT = jointLT || { x: (segPO.p0.x + segPV.p0.x) / 2, y: 0 };
    const jZ = jointZ || { x: 0, y: (segPV.p1.y + segPL.p0.y) / 2 };
    pointsSheet = [poOuter, jLT, jZ, plOuter];
  }
  // Caso 5: Traccia presente su un solo piano
  else if (segPV) {
    pointsSheet = [segPV.p0, segPV.p1];
  } else if (segPO) {
    pointsSheet = [segPO.p0, segPO.p1];
  } else if (segPL) {
    pointsSheet = [segPL.p0, segPL.p1];
  }

  if (pointsSheet.length < 2) return null;

  // Calcolo delle normali di direzione vista alle due estremità esterne
  const pStart = pointsSheet[0];
  const pNext = pointsSheet[1];
  const dx0 = pNext.x - pStart.x;
  const dy0 = pNext.y - pStart.y;
  const len0 = Math.hypot(dx0, dy0) || 1;
  let n0 = { x: -dy0 / len0, y: dx0 / len0 };

  const pEnd = pointsSheet[pointsSheet.length - 1];
  const pPrev = pointsSheet[pointsSheet.length - 2];
  const dx1 = pEnd.x - pPrev.x;
  const dy1 = pEnd.y - pPrev.y;
  const len1 = Math.hypot(dx1, dy1) || 1;
  let n1 = { x: -dy1 / len1, y: dx1 / len1 };

  // Orientamento coerente con la direzione dell'osservatore
  const targetDir = {
    x: -normal.x - normal.y,
    y: -normal.z,
  };
  if (n0.x * targetDir.x + n0.y * targetDir.y < 0) {
    n0 = { x: -n0.x, y: -n0.y };
  }
  if (n1.x * targetDir.x + n1.y * targetDir.y < 0) {
    n1 = { x: -n1.x, y: -n1.y };
  }

  return {
    pointsSheet,
    startPoint: pStart,
    endPoint: pEnd,
    startNormal: n0,
    endNormal: n1,
    label,
  };
}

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

export interface SectionTraceExtremityLabel {
  text: string;
  pt: Vec2; // in mm del foglio
  plane: ProjectionPlaneId;
}

export interface SquadraturaSectionTraceConfig {
  enabled?: boolean;
  origin: Vec3;
  normal: Vec3;
  label?: string;
}

export interface SquadraturaSectionTraceResult {
  pathD: string;
  pointsMm: Vec2[];
  labels: SectionTraceExtremityLabel[];
}

/**
 * Calcola l'estensione geometrica esatta della linea di sezione fino ai bordi della
 * squadratura interna della tavola (Requisito 1.1), eliminando qualsiasi freccetta
 * direzionale (Requisito 1.2) e posizionando le etichette formali t'α, t''α, t'''α
 * in prossimità delle estremità della linea sui bordi (Requisito 1.3).
 */
export function computeSquadraturaSectionTrace(
  config: SquadraturaSectionTraceConfig,
  bounds: SquadraturaSheetBounds
): SquadraturaSectionTraceResult | null {
  if (config.enabled === false) return null;

  const origin = config.origin;
  const normal = config.normal;
  const S = bounds.triedroSize || 200;
  const greekLetter = config.label || 'α';

  const rhs = normal.x * origin.x + normal.y * origin.y + normal.z * origin.z;
  const k = bounds.quadrantSpanMm / S;
  const C_pv = (rhs - normal.x * S) * k;

  const frameX = bounds.frameX;
  const frameY = bounds.frameY;
  const frameRight = bounds.frameX + bounds.frameWidth;
  const frameBottom = bounds.frameY + bounds.frameHeight;
  const originX = bounds.originX;
  const originY = bounds.originY;

  // Intersezione su PV: normal.x * (x - originX) - normal.z * (y - originY) = C_pv
  const aPV = normal.x;
  const bPV = -normal.z;
  const cPV = C_pv + aPV * originX + bPV * originY;
  const hasPV = Math.hypot(normal.x, normal.z) > 1e-4;
  const segPV = hasPV
    ? intersectLineWithBox2D(aPV, bPV, cPV, frameX, originX, frameY, originY)
    : null;

  // Intersezione su PO: normal.x * (x - originX) + normal.y * (y - originY) = C_pv
  const aPO = normal.x;
  const bPO = normal.y;
  const cPO = C_pv + aPO * originX + bPO * originY;
  const hasPO = Math.hypot(normal.x, normal.y) > 1e-4;
  const segPO = hasPO
    ? intersectLineWithBox2D(aPO, bPO, cPO, frameX, originX, originY, frameBottom)
    : null;

  // Intersezione su PL: normal.y * (x - originX) - normal.z * (y - originY) = C_pv
  const aPL = normal.y;
  const bPL = -normal.z;
  const cPL = C_pv + aPL * originX + bPL * originY;
  const hasPL = Math.hypot(normal.y, normal.z) > 1e-4;
  const segPL = hasPL
    ? intersectLineWithBox2D(aPL, bPL, cPL, originX, frameRight, frameY, originY)
    : null;

  // Raccordi analitici rigorosi
  let jointLT: Vec2 | null = null;
  if (Math.abs(normal.x) > 1e-4) {
    const xLT = originX + C_pv / normal.x;
    if (xLT >= frameX - 0.5 && xLT <= originX + 0.5) {
      jointLT = { x: Math.max(frameX, Math.min(originX, xLT)), y: originY };
    }
  }

  let jointZ: Vec2 | null = null;
  if (Math.abs(normal.z) > 1e-4) {
    const yZ = originY - C_pv / normal.z;
    if (yZ >= frameY - 0.5 && yZ <= originY + 0.5) {
      jointZ = { x: originX, y: Math.max(frameY, Math.min(originY, yZ)) };
    }
  }

  let R_mm: number | null = null;
  let pR_PO: Vec2 | null = null;
  let pR_PL: Vec2 | null = null;
  if (Math.abs(normal.y) > 1e-4) {
    const rVal = C_pv / normal.y;
    if (rVal >= 0.5 && originY + rVal <= frameBottom + 0.5 && originX + rVal <= frameRight + 0.5) {
      R_mm = rVal;
      pR_PO = { x: originX, y: originY + rVal };
      pR_PL = { x: originX + rVal, y: originY };
    }
  }

  const distSq = (p1: Vec2, p2: Vec2) => (p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2;

  if (segPV) {
    if (jointLT) {
      if (distSq(segPV.p0, jointLT) < 4.0) segPV.p0 = { ...jointLT };
      if (distSq(segPV.p1, jointLT) < 4.0) segPV.p1 = { ...jointLT };
    }
    if (jointZ) {
      if (distSq(segPV.p0, jointZ) < 4.0) segPV.p0 = { ...jointZ };
      if (distSq(segPV.p1, jointZ) < 4.0) segPV.p1 = { ...jointZ };
    }
  }

  if (segPO) {
    if (jointLT) {
      if (distSq(segPO.p0, jointLT) < 4.0) segPO.p0 = { ...jointLT };
      if (distSq(segPO.p1, jointLT) < 4.0) segPO.p1 = { ...jointLT };
    }
    if (pR_PO) {
      if (distSq(segPO.p0, pR_PO) < 4.0) segPO.p0 = { ...pR_PO };
      if (distSq(segPO.p1, pR_PO) < 4.0) segPO.p1 = { ...pR_PO };
    }
  }

  if (segPL) {
    if (jointZ) {
      if (distSq(segPL.p0, jointZ) < 4.0) segPL.p0 = { ...jointZ };
      if (distSq(segPL.p1, jointZ) < 4.0) segPL.p1 = { ...jointZ };
    }
    if (pR_PL) {
      if (distSq(segPL.p0, pR_PL) < 4.0) segPL.p0 = { ...pR_PL };
      if (distSq(segPL.p1, pR_PL) < 4.0) segPL.p1 = { ...pR_PL };
    }
  }

  let pointsMm: Vec2[] = [];
  let startPlane: ProjectionPlaneId = 'PO';
  let endPlane: ProjectionPlaneId = 'PV';

  if (segPO && segPV && segPL) {
    const poOuter = jointLT ? (distSq(segPO.p0, jointLT) < distSq(segPO.p1, jointLT) ? segPO.p1 : segPO.p0) : segPO.p0;
    const plOuter = jointZ ? (distSq(segPL.p0, jointZ) < distSq(segPL.p1, jointZ) ? segPL.p1 : segPL.p0) : segPL.p0;
    const jLT = jointLT || { x: (segPO.p0.x + segPV.p0.x) / 2, y: originY };
    const jZ = jointZ || { x: originX, y: (segPV.p1.y + segPL.p0.y) / 2 };
    pointsMm = [poOuter, jLT, jZ, plOuter];
  } else if (segPO && segPV) {
    const poOuter = jointLT ? (distSq(segPO.p0, jointLT) < distSq(segPO.p1, jointLT) ? segPO.p1 : segPO.p0) : segPO.p0;
    const pvOuter = jointLT ? (distSq(segPV.p0, jointLT) < distSq(segPV.p1, jointLT) ? segPV.p1 : segPV.p0) : segPV.p0;
    const jLT = jointLT || { x: segPO.p1.x, y: originY };
    pointsMm = [poOuter, jLT, pvOuter];
  } else if (segPV && segPL) {
    const pvOuter = jointZ ? (distSq(segPV.p0, jointZ) < distSq(segPV.p1, jointZ) ? segPV.p1 : segPV.p0) : segPV.p0;
    const plOuter = jointZ ? (distSq(segPL.p0, jointZ) < distSq(segPL.p1, jointZ) ? segPL.p1 : segPL.p0) : segPL.p0;
    const jZ = jointZ || { x: originX, y: segPV.p1.y };
    pointsMm = [pvOuter, jZ, plOuter];
  } else if (segPO && segPL && pR_PO && pR_PL && R_mm) {
    const poOuter = pR_PO ? (distSq(segPO.p0, pR_PO) < distSq(segPO.p1, pR_PO) ? segPO.p1 : segPO.p0) : segPO.p0;
    const plOuter = pR_PL ? (distSq(segPL.p0, pR_PL) < distSq(segPL.p1, pR_PL) ? segPL.p1 : segPL.p0) : segPL.p0;
    const arcPts: Vec2[] = [];
    const steps = 16;
    for (let s = 1; s < steps; s++) {
      const theta = -Math.PI / 2 + (Math.PI / 2) * (s / steps);
      arcPts.push({
        x: Number((originX + R_mm * Math.cos(theta)).toFixed(2)),
        y: Number((originY - R_mm * Math.sin(theta)).toFixed(2)),
      });
    }
    pointsMm = [poOuter, pR_PO, ...arcPts, pR_PL, plOuter];
  } else if (segPV) {
    pointsMm = [segPV.p0, segPV.p1];
  } else if (segPO) {
    pointsMm = [segPO.p0, segPO.p1];
  } else if (segPL) {
    pointsMm = [segPL.p0, segPL.p1];
  }

  if (pointsMm.length < 2) return null;

  const pathD =
    `M ${pointsMm[0].x.toFixed(2)} ${pointsMm[0].y.toFixed(2)} ` +
    pointsMm
      .slice(1)
      .map((p) => `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');

  const p0 = pointsMm[0];
  const p1 = pointsMm[1];
  const dx0 = p1.x - p0.x;
  const dy0 = p1.y - p0.y;
  const len0 = Math.hypot(dx0, dy0) || 1;
  const u0x = dx0 / len0;
  const u0y = dy0 / len0;

  const pLast = pointsMm[pointsMm.length - 1];
  const pPrev = pointsMm[pointsMm.length - 2];
  const dxLast = pPrev.x - pLast.x;
  const dyLast = pPrev.y - pLast.y;
  const lenLast = Math.hypot(dxLast, dyLast) || 1;
  const uLx = dxLast / lenLast;
  const uLy = dyLast / lenLast;

  const padX = 4.5;
  const padY = 3.5;
  const offsetMm = 5.2;

  const clampPt = (pt: Vec2): Vec2 => ({
    x: Math.max(frameX + padX, Math.min(frameRight - padX, pt.x)),
    y: Math.max(frameY + padY, Math.min(frameBottom - padY, pt.y)),
  });

  const labelPt0 = clampPt({
    x: p0.x + u0x * offsetMm,
    y: p0.y + u0y * offsetMm,
  });

  const labelPtLast = clampPt({
    x: pLast.x + uLx * offsetMm,
    y: pLast.y + uLy * offsetMm,
  });

  const getPlaneOfPoint = (pt: Vec2): ProjectionPlaneId => {
    if (pt.x <= originX + 0.5 && pt.y >= originY - 0.5) return 'PO';
    if (pt.x >= originX - 0.5 && pt.y <= originY + 0.5) return 'PL';
    return 'PV';
  };

  const plane0 = getPlaneOfPoint(p0);
  const planeLast = getPlaneOfPoint(pLast);

  const labels: SectionTraceExtremityLabel[] = [
    {
      text: getTraceLabelForPlane(plane0, greekLetter),
      pt: labelPt0,
      plane: plane0,
    },
    {
      text: getTraceLabelForPlane(planeLast, greekLetter),
      pt: labelPtLast,
      plane: planeLast,
    },
  ];

  return {
    pathD,
    pointsMm,
    labels,
  };
}

/**
 * Interseca una retta implicita ax + by = c con un rettangolo 2D [minX, maxX] x [minY, maxY].
 */
function intersectLineWithBox2D(
  a: number,
  b: number,
  c: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): { p0: Vec2; p1: Vec2 } | null {
  const pts: Vec2[] = [];
  const TOL = 1e-5;

  // Intersezione con bordo x = minX
  if (Math.abs(b) > TOL) {
    const y = (c - a * minX) / b;
    if (y >= minY - TOL && y <= maxY + TOL) {
      pts.push({ x: minX, y });
    }
  }
  // Intersezione con bordo x = maxX
  if (Math.abs(b) > TOL) {
    const y = (c - a * maxX) / b;
    if (y >= minY - TOL && y <= maxY + TOL) {
      pts.push({ x: maxX, y });
    }
  }
  // Intersezione con bordo y = minY
  if (Math.abs(a) > TOL) {
    const x = (c - b * minY) / a;
    if (x >= minX - TOL && x <= maxX + TOL) {
      // Evita duplicati ai vertici
      if (!pts.some((p) => Math.hypot(p.x - x, p.y - minY) < 0.1)) {
        pts.push({ x, y: minY });
      }
    }
  }
  // Intersezione con bordo y = maxY
  if (Math.abs(a) > TOL) {
    const x = (c - b * maxY) / a;
    if (x >= minX - TOL && x <= maxX + TOL) {
      if (!pts.some((p) => Math.hypot(p.x - x, p.y - maxY) < 0.1)) {
        pts.push({ x, y: maxY });
      }
    }
  }

  if (pts.length < 2) return null;
  if (pts.length === 2) return { p0: pts[0], p1: pts[1] };

  // Se ci sono vertici multipli (es. intersezione esattamente nell'angolo), scegli la coppia a distanza massima
  let maxD = -1;
  let bestPair = { p0: pts[0], p1: pts[1] };
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2;
      if (d > maxD) {
        maxD = d;
        bestPair = { p0: pts[i], p1: pts[j] };
      }
    }
  }
  return bestPair;
}

/**
 * Seleziona i punti geometricamente e didatticamente significativi della sezione
 * secondo i principi della Geometria Descrittiva di Monge e le norme del disegno tecnico:
 * 1. Solidi non di rotazione (prismi, piramidi, poliedri):
 *    utilizza i vertici effettivi del poligono di intersezione (tra spigoli e piano).
 * 2. Solidi di rotazione (cilindro, cono, ecc.):
 *    - Sezione circolare: mostra esclusivamente le linee di proiezione corrispondenti
 *      ai due estremi del diametro significativo della sezione (esattamente 2 punti).
 *    - Sezioni coniche (ellisse, parabola, iperbole): limita a un massimo di 10
 *      il numero complessivo delle linee di proiezione, privilegiando vertici,
 *      estremi degli assi e punti caratteristici distribuiti analiticamente.
 */
export function selectSignificantSectionPoints(
  sec: SectionIntersectionPolygon,
  solid: SolidInstance | undefined,
  planeNormal: Vec3,
  planeOrigin: Vec3
): Vec3[] {
  const loop = sec.vertices3D;
  if (!loop || loop.length < 3) return loop || [];

  const isRotationSolid =
    solid?.category === 'rotation' ||
    solid?.subtype === 'cylinder' ||
    solid?.subtype === 'cone';

  // Se non è un solido di rotazione, i vertici del loop sono già i vertici reali del poligono di taglio
  if (!isRotationSolid) {
    return cleanSectionPolygonVertices(loop);
  }

  // --- SOLIDO DI ROTAZIONE: ANALISI GEOMETRICA ANALITICA ---
  const N = loop.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < N; i++) {
    cx += loop[i].x;
    cy += loop[i].y;
    cz += loop[i].z;
  }
  const C: Vec3 = { x: cx / N, y: cy / N, z: cz / N };

  // Vettore asse del solido in coordinate mondo
  let axisDir: Vec3 = { x: 0, y: 0, z: 1 };
  if (solid) {
    const worldMatrix = composeSolidMatrix(solid.transform);
    const p0 = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
    const p1 = transformPoint({ x: 0, y: 0, z: solid.params.height || 70 }, worldMatrix);
    const ax = p1.x - p0.x;
    const ay = p1.y - p0.y;
    const az = p1.z - p0.z;
    const lenA = Math.hypot(ax, ay, az);
    if (lenA > 1e-6) {
      axisDir = { x: ax / lenA, y: ay / lenA, z: az / lenA };
    }
  }

  const n = vec3Normalize(planeNormal);

  // Proiezione dell'asse del solido sul piano di taglio per determinare l'asse principale della conica
  const dotAN = axisDir.x * n.x + axisDir.y * n.y + axisDir.z * n.z;
  const aProjX = axisDir.x - dotAN * n.x;
  const aProjY = axisDir.y - dotAN * n.y;
  const aProjZ = axisDir.z - dotAN * n.z;
  const lenAProj = Math.hypot(aProjX, aProjY, aProjZ);

  // Vettori base ortonormale (u, v) sul piano di taglio
  let u: Vec3;
  let v: Vec3;

  if (lenAProj > 1e-4) {
    u = { x: aProjX / lenAProj, y: aProjY / lenAProj, z: aProjZ / lenAProj };
    v = vec3Normalize(vec3Cross(n, u));
  } else {
    // Piano perpendicolare all'asse del solido
    const crossX = vec3Cross(n, { x: 0, y: 1, z: 0 });
    if (Math.hypot(crossX.x, crossX.y, crossX.z) > 0.1) {
      u = vec3Normalize(crossX);
    } else {
      u = vec3Normalize(vec3Cross(n, { x: 0, y: 0, z: 1 }));
    }
    v = vec3Normalize(vec3Cross(n, u));
  }

  // Coordinate locali (s, t) di ciascun vertice del loop rispetto a C sul piano
  const localCoords: { pt: Vec3; s: number; t: number; r: number }[] = [];
  let minR = Infinity;
  let maxR = -Infinity;
  let minS = Infinity;
  let maxS = -Infinity;
  let minT = Infinity;
  let maxT = -Infinity;
  let ptMinS = loop[0];
  let ptMaxS = loop[0];
  let ptMinT = loop[0];
  let ptMaxT = loop[0];

  for (let i = 0; i < N; i++) {
    const p = loop[i];
    const dx = p.x - C.x;
    const dy = p.y - C.y;
    const dz = p.z - C.z;
    const s = dx * u.x + dy * u.y + dz * u.z;
    const t = dx * v.x + dy * v.y + dz * v.z;
    const r = Math.hypot(s, t);

    localCoords.push({ pt: p, s, t, r });

    if (r < minR) minR = r;
    if (r > maxR) maxR = r;

    if (s < minS) { minS = s; ptMinS = p; }
    if (s > maxS) { maxS = s; ptMaxS = p; }
    if (t < minT) { minT = t; ptMinT = p; }
    if (t > maxT) { maxT = t; ptMaxT = p; }
  }

  const ratioR = maxR > 1e-4 ? minR / maxR : 1;
  const isCircular = lenAProj <= 0.05 || ratioR > 0.95;

  // CASO 1: SEZIONE CIRCOLARE
  // "mostra esclusivamente le linee di proiezione corrispondenti ai due estremi del diametro significativo della sezione. Non generare una linea per ogni punto della circonferenza."
  if (isCircular) {
    let minXPt = loop[0];
    let maxXPt = loop[0];
    for (let i = 1; i < N; i++) {
      if (loop[i].x < minXPt.x) minXPt = loop[i];
      if (loop[i].x > maxXPt.x) maxXPt = loop[i];
    }

    if (Math.hypot(maxXPt.x - minXPt.x, maxXPt.y - minXPt.y, maxXPt.z - minXPt.z) < 1) {
      let minYPt = loop[0];
      let maxYPt = loop[0];
      for (let i = 1; i < N; i++) {
        if (loop[i].y < minYPt.y) minYPt = loop[i];
        if (loop[i].y > maxYPt.y) maxYPt = loop[i];
      }
      return [minYPt, maxYPt];
    }

    return [minXPt, maxXPt];
  }

  // CASO 2: SEZIONI CONICHE (ELLISSE, PARABOLA, IPERBOLE)
  // "limita a un massimo di 10 il numero complessivo delle linee di proiezione per ciascuna sezione conica. Privilegia vertici, estremi degli assi, punti caratteristici e un numero limitato di punti intermedi significativi."
  let baseCutCount = 0;
  if (solid) {
    const worldMatrix = composeSolidMatrix(solid.transform);
    const baseCenter = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
    for (let i = 0; i < N; i++) {
      const distToBase = Math.abs(
        (loop[i].x - baseCenter.x) * axisDir.x +
        (loop[i].y - baseCenter.y) * axisDir.y +
        (loop[i].z - baseCenter.z) * axisDir.z
      );
      if (distToBase < 0.8) {
        baseCutCount++;
      }
    }
  }

  const isBaseTruncated = baseCutCount >= 2;

  const findClosestPoint = (targetS: number, targetT: number): Vec3 => {
    let bestPt = loop[0];
    let bestDistSq = Infinity;
    for (const item of localCoords) {
      const dSq = (item.s - targetS) ** 2 + (item.t - targetT) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPt = item.pt;
      }
    }
    return bestPt;
  };

  if (!isBaseTruncated) {
    // 2A: ELLISSE (Curva chiusa sul mantello)
    // Vertici asse maggiore (ptMinS, ptMaxS), vertici asse minore (ptMinT, ptMaxT)
    // Più 4 punti intermedi a 45°
    const aSemi = (maxS - minS) / 2;
    const bSemi = (maxT - minT) / 2;
    const centerS = (minS + maxS) / 2;
    const centerT = (minT + maxT) / 2;

    const intermediateAngles = [
      Math.PI / 4,
      (3 * Math.PI) / 4,
      (5 * Math.PI) / 4,
      (7 * Math.PI) / 4,
    ];
    const intermediatePoints = intermediateAngles.map((theta) => {
      const targetS = centerS + aSemi * Math.cos(theta);
      const targetT = centerT + bSemi * Math.sin(theta);
      return findClosestPoint(targetS, targetT);
    });

    const ellipseCandidates = [
      ptMinS,
      ptMaxS,
      ptMinT,
      ptMaxT,
      ...intermediatePoints,
    ];

    const result: Vec3[] = [];
    const seen = new Set<string>();
    for (const p of ellipseCandidates) {
      const k = `${Math.round(p.x * 2) / 2}_${Math.round(p.y * 2) / 2}_${Math.round(p.z * 2) / 2}`;
      if (!seen.has(k)) {
        seen.add(k);
        result.push(p);
      }
    }
    return result.slice(0, 10);
  } else {
    // 2B: PARABOLA o IPERBOLE (Sezione aperta con intersezione alla base)
    // Vertice della conica: estremo opposto alla base lungo l'asse u
    const apexPoint = Math.abs(ptMaxS.z - ptMinS.z) > 0 ? (ptMaxS.z > ptMinS.z ? ptMaxS : ptMinS) : ptMaxS;
    const baseDirS = apexPoint === ptMaxS ? minS : maxS;
    const sSpan = baseDirS - (apexPoint === ptMaxS ? maxS : minS);
    const startS = apexPoint === ptMaxS ? maxS : minS;

    const p1_3_pos = findClosestPoint(startS + sSpan * 0.33, maxT * 0.5);
    const p1_3_neg = findClosestPoint(startS + sSpan * 0.33, minT * 0.5);
    const p2_3_pos = findClosestPoint(startS + sSpan * 0.67, maxT * 0.85);
    const p2_3_neg = findClosestPoint(startS + sSpan * 0.67, minT * 0.85);

    const conicCandidates = [
      apexPoint,
      ptMinT,
      ptMaxT,
      p1_3_pos,
      p1_3_neg,
      p2_3_pos,
      p2_3_neg,
    ];

    const result: Vec3[] = [];
    const seen = new Set<string>();
    for (const p of conicCandidates) {
      const k = `${Math.round(p.x * 2) / 2}_${Math.round(p.y * 2) / 2}_${Math.round(p.z * 2) / 2}`;
      if (!seen.has(k)) {
        seen.add(k);
        result.push(p);
      }
    }
    return result.slice(0, 10);
  }
}

/**
 * Calcola la sezione geometrica completa tra il piano di taglio e tutti i solidi visibili nella scena.
 * Restituisce i poligoni 3D risultanti, le campiture a 45° e le relative proiezioni ortogonali 2D.
 */
export function computeSolidSections(
  solids: SolidInstance[],
  config: SectionPlaneConfig,
  triedroSize = 200
): SectionResult {
  if (!config.enabled) {
    return {
      hasIntersection: false,
      sections: [],
      totalAreaMm2: 0,
      traces: [],
      planeOrigin: config.origin,
      planeNormal: config.normal,
    };
  }

  const visibleSolids = solids.filter((s) => s.visible);
  const meshes: BRepMesh[] = visibleSolids.map((s, idx) => buildSolidBRep(s, idx));

  const sections: SectionIntersectionPolygon[] = [];
  let totalAreaMm2 = 0;

  for (const mesh of meshes) {
    // Raccoglie tutti i segmenti di taglio tra i triangoli del solido e il piano
    const cutSegments: { p0: Vec3; p1: Vec3 }[] = [];
    for (const tri of mesh.triangles) {
      const seg = intersectTriangleWithPlane(tri, config.origin, config.normal);
      if (seg) {
        cutSegments.push(seg);
      }
    }

    if (cutSegments.length < 3) continue;

    // Concatena in anelli chiusi ordinati
    const loops = chainSegmentsIntoLoops(cutSegments);

    for (const loop of loops) {
      if (loop.length < 3) continue;

      // Triangola per visualizzazione 3D ed estrazione area esatta
      const { triangles, areaMm2 } = triangulatePlanarPolygon3D(
        loop,
        config.origin,
        config.normal
      );

      if (areaMm2 < 0.1) continue;
      totalAreaMm2 += areaMm2;

      // Parametri uniformi di tratteggio tecnico ISO
      const hatchSpacing = config.hatchSpacingMm ?? 3.0;
      const hatchAngle = config.hatchAngleDeg ?? 45;

      // Genera tratteggio tecnico 3D complanare alla superficie
      const hatchSegments3D = config.showHatching !== false
        ? generateTechnicalHatch3D(
            loop,
            config.origin,
            config.normal,
            hatchAngle,
            hatchSpacing,
            config.rotation,
            config.flipCutSide
          )
        : [];

      // Proietta i vertici del contorno su PO, PV, PL
      const projPO = loop.map((p) => {
        const pt = TRIEDRO_PLANES.PO.projectPoint(p);
        return { x: pt.u, y: pt.v };
      });
      const projPV = loop.map((p) => {
        const pt = TRIEDRO_PLANES.PV.projectPoint(p);
        return { x: pt.u, y: pt.v };
      });
      const projPL = loop.map((p) => {
        const pt = TRIEDRO_PLANES.PL.projectPoint(p);
        return { x: pt.u, y: pt.v };
      });

      // Genera tratteggio tecnico 2D unificato per PO, PV, PL
      // Garantisce identica inclinazione (45°), spaziatura, densità e stile della Vera Forma
      const projHatchPO = config.showHatching !== false
        ? generate2DHatchingInPolygon(projPO, hatchSpacing, -hatchAngle)
        : [];
      const projHatchPV = config.showHatching !== false
        ? generate2DHatchingInPolygon(projPV, hatchSpacing, hatchAngle)
        : [];
      const projHatchPL = config.showHatching !== false
        ? generate2DHatchingInPolygon(projPL, hatchSpacing, hatchAngle)
        : [];

      sections.push({
        solidId: mesh.solidId,
        solidName: mesh.solidName,
        solidColor: mesh.color,
        vertices3D: loop,
        triangles3D: triangles,
        hatchSegments3D,
        projectedPO: projPO,
        projectedPV: projPV,
        projectedPL: projPL,
        projectedHatchPO: projHatchPO,
        projectedHatchPV: projHatchPV,
        projectedHatchPL: projHatchPL,
        areaMm2: Math.round(areaMm2 * 10) / 10,
      });
    }
  }

  const traces = computeSectionPlaneTraces2D(config, triedroSize);
  const continuousTrace = computeContinuousSectionTrace2D(config, triedroSize);
  const intersections3D = computeSectionPlane3DIntersections(config, triedroSize);

  // Calcolo rigoroso dei punti notevoli della sezione e delle corrispondenze di costruzione 2D
  const sectionCorrespondences: ConstructionCorrespondence[] = [];
  const seenKey = new Set<string>();
  let ptIndex = 1;

  for (const sec of sections) {
    const solid = visibleSolids.find((s) => s.id === sec.solidId);
    const significantPoints = selectSignificantSectionPoints(
      sec,
      solid,
      config.normal,
      config.origin
    );

    for (let i = 0; i < significantPoints.length; i++) {
      const v3 = significantPoints[i];
      const key = `${Math.round(v3.x * 10) / 10}_${Math.round(v3.y * 10) / 10}_${Math.round(v3.z * 10) / 10}`;
      if (!seenKey.has(key)) {
        seenKey.add(key);
        const poPt = TRIEDRO_PLANES.PO.projectPoint(v3);
        const pvPt = TRIEDRO_PLANES.PV.projectPoint(v3);
        const plPt = TRIEDRO_PLANES.PL.projectPoint(v3);

        sectionCorrespondences.push({
          vertexLabel: `${ptIndex++}`,
          solidId: sec.solidId,
          solidColor: sec.solidColor,
          worldPoint: v3,
          pv: { x: pvPt.u, y: pvPt.v },
          po: { x: poPt.u, y: poPt.v },
          pl: { x: plPt.u, y: plPt.v },
          isApex: false,
        });
      }
    }
  }

  return {
    hasIntersection: sections.length > 0,
    sections,
    totalAreaMm2: Math.round(totalAreaMm2 * 10) / 10,
    traces,
    continuousTrace,
    intersections3D,
    sectionCorrespondences,
    planeOrigin: config.origin,
    planeNormal: config.normal,
    config,
  };
}

/**
 * Ritaglia un BRepMesh per visualizzare la parte di solido conservata
 * (rimuovendo la porzione dal lato verso cui punta la normale di taglio o viceversa).
 */
export function clipBRepMeshByPlane(
  mesh: BRepMesh,
  origin: Vec3,
  normal: Vec3,
  includeCutBoundaryEdges = true
): BRepMesh {
  const keptTriangles: BRepTriangle[] = [];
  const cutEdges: { p0: Vec3; p1: Vec3 }[] = [];

  for (const tri of mesh.triangles) {
    const d0 = vec3Dot(vec3Sub(tri.v0, origin), normal);
    const d1 = vec3Dot(vec3Sub(tri.v1, origin), normal);
    const d2 = vec3Dot(vec3Sub(tri.v2, origin), normal);

    // Conserviamo i vertici con distanza negativa o nulla (dietro il piano di taglio)
    const in0 = d0 <= EPSILON;
    const in1 = d1 <= EPSILON;
    const in2 = d2 <= EPSILON;

    const countIn = (in0 ? 1 : 0) + (in1 ? 1 : 0) + (in2 ? 1 : 0);

    if (countIn === 3) {
      keptTriangles.push(tri);
    } else if (countIn === 0) {
      continue;
    } else if (countIn === 1) {
      let vIn: Vec3, vOut1: Vec3, vOut2: Vec3;
      let dIn: number, dOut1: number, dOut2: number;

      if (in0) {
        vIn = tri.v0; dIn = d0; vOut1 = tri.v1; dOut1 = d1; vOut2 = tri.v2; dOut2 = d2;
      } else if (in1) {
        vIn = tri.v1; dIn = d1; vOut1 = tri.v2; dOut1 = d2; vOut2 = tri.v0; dOut2 = d0;
      } else {
        vIn = tri.v2; dIn = d2; vOut1 = tri.v0; dOut1 = d0; vOut2 = tri.v1; dOut2 = d1;
      }

      const p1 = vec3Add(vIn, vec3Scale(vec3Sub(vOut1, vIn), -dIn / (dOut1 - dIn)));
      const p2 = vec3Add(vIn, vec3Scale(vec3Sub(vOut2, vIn), -dIn / (dOut2 - dIn)));

      keptTriangles.push({
        v0: vIn,
        v1: p1,
        v2: p2,
        normal: tri.normal,
        faceIndex: tri.faceIndex,
        solidId: tri.solidId,
      });
      cutEdges.push({ p0: p1, p1: p2 });
    } else if (countIn === 2) {
      let vOut: Vec3, vIn1: Vec3, vIn2: Vec3;
      let dOut: number, dIn1: number, dIn2: number;

      if (!in0) {
        vOut = tri.v0; dOut = d0; vIn1 = tri.v1; dIn1 = d1; vIn2 = tri.v2; dIn2 = d2;
      } else if (!in1) {
        vOut = tri.v1; dOut = d1; vIn1 = tri.v2; dIn1 = d2; vIn2 = tri.v0; dIn2 = d0;
      } else {
        vOut = tri.v2; dOut = d2; vIn1 = tri.v0; dIn1 = d0; vIn2 = tri.v1; dIn2 = d1;
      }

      const p1 = vec3Add(vIn1, vec3Scale(vec3Sub(vOut, vIn1), -dIn1 / (dOut - dIn1)));
      const p2 = vec3Add(vIn2, vec3Scale(vec3Sub(vOut, vIn2), -dIn2 / (dOut - dIn2)));

      // Quad boundary in CCW order is: vIn1 -> vIn2 -> p2 -> p1
      keptTriangles.push({
        v0: vIn1,
        v1: vIn2,
        v2: p2,
        normal: tri.normal,
        faceIndex: tri.faceIndex,
        solidId: tri.solidId,
      });
      keptTriangles.push({
        v0: vIn1,
        v1: p2,
        v2: p1,
        normal: tri.normal,
        faceIndex: tri.faceIndex,
        solidId: tri.solidId,
      });
      cutEdges.push({ p0: p2, p1: p1 });
    }
  }

  const allVertices: Vec3[] = [];
  const edgeList: BRepEdge[] = [];

  const getOrAddV = (pt: Vec3) => {
    for (let i = 0; i < allVertices.length; i++) {
      if (vec3Length(vec3Sub(allVertices[i], pt)) < 0.05) return i;
    }
    allVertices.push(pt);
    return allVertices.length - 1;
  };

  for (const edge of mesh.edges) {
    const p0 = mesh.vertices[edge.v0];
    const p1 = mesh.vertices[edge.v1];
    if (!p0 || !p1) continue;
    const d0 = vec3Dot(vec3Sub(p0, origin), normal);
    const d1 = vec3Dot(vec3Sub(p1, origin), normal);

    if (d0 <= EPSILON && d1 <= EPSILON) {
      edgeList.push({
        v0: getOrAddV(p0),
        v1: getOrAddV(p1),
        kind: edge.kind,
        faces: edge.faces,
        curveGroupId: edge.curveGroupId,
      });
    } else if ((d0 <= EPSILON && d1 > EPSILON) || (d1 <= EPSILON && d0 > EPSILON)) {
      const t = -d0 / (d1 - d0);
      const pCut = vec3Add(p0, vec3Scale(vec3Sub(p1, p0), t));
      const pIn = d0 <= EPSILON ? p0 : p1;
      edgeList.push({
        v0: getOrAddV(pIn),
        v1: getOrAddV(pCut),
        kind: edge.kind,
        faces: edge.faces,
        curveGroupId: edge.curveGroupId,
      });
    }
  }

  const faces: BRepFace[] = [...mesh.faces];

  if (includeCutBoundaryEdges && cutEdges.length >= 3) {
    const loops = chainSegmentsIntoLoops(cutEdges);
    for (const loop of loops) {
      if (loop.length < 3) continue;
      const { triangles: capTris } = triangulatePlanarPolygon3D(loop, origin, normal);
      const capFaceIdx = faces.length;
      const capIndices = loop.map(getOrAddV);
      faces.push({
        indices: capIndices,
        normal,
        isCurved: false,
        groupId: 'section_cap',
      });

      for (const ct of capTris) {
        keptTriangles.push({
          v0: ct.v0,
          v1: ct.v1,
          v2: ct.v2,
          normal,
          faceIndex: capFaceIdx,
          solidId: mesh.solidId,
        });
      }

      for (let i = 0; i < loop.length; i++) {
        const pA = loop[i];
        const pB = loop[(i + 1) % loop.length];
        edgeList.push({
          v0: getOrAddV(pA),
          v1: getOrAddV(pB),
          kind: 'sharp',
          faces: [capFaceIdx],
          isSectionCut: true,
        });
      }
    }
  }

  const keptLabeledVertices = (mesh.labeledVertices || []).filter(
    (lv) => vec3Dot(vec3Sub(lv.position, origin), normal) <= EPSILON
  );

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of allVertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }
  const boundingBox = allVertices.length > 0
    ? { min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ } }
    : mesh.boundingBox;

  let symmetryAxis = mesh.symmetryAxis;
  if (symmetryAxis) {
    const d0 = vec3Dot(vec3Sub(symmetryAxis.p0, origin), normal);
    const d1 = vec3Dot(vec3Sub(symmetryAxis.p1, origin), normal);
    if (d0 > EPSILON && d1 > EPSILON) {
      symmetryAxis = { p0: { x: 0, y: 0, z: 0 }, p1: { x: 0, y: 0, z: 0 }, solidId: mesh.solidId };
    } else if (d0 <= EPSILON && d1 > EPSILON) {
      const t = -d0 / (d1 - d0);
      const cutPt = vec3Add(symmetryAxis.p0, vec3Scale(vec3Sub(symmetryAxis.p1, symmetryAxis.p0), t));
      symmetryAxis = { p0: symmetryAxis.p0, p1: cutPt, solidId: mesh.solidId };
    } else if (d1 <= EPSILON && d0 > EPSILON) {
      const t = -d1 / (d0 - d1);
      const cutPt = vec3Add(symmetryAxis.p1, vec3Scale(vec3Sub(symmetryAxis.p0, symmetryAxis.p1), t));
      symmetryAxis = { p0: cutPt, p1: symmetryAxis.p1, solidId: mesh.solidId };
    }
  }

  return {
    ...mesh,
    faces,
    triangles: keptTriangles,
    vertices: allVertices,
    edges: edgeList,
    labeledVertices: keptLabeledVertices,
    boundingBox,
    symmetryAxis,
  };
}
