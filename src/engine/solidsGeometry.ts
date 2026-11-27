import {
  BRepEdge,
  BRepFace,
  BRepMesh,
  BRepTriangle,
  CustomMeshData,
  LabeledVertex3D,
  SolidCategory,
  SolidInstance,
  SolidParameters,
  SolidSubtype,
  Vec3,
} from '../types/geometry';
import {
  composeSolidMatrix,
  computeBoundingBox,
  transformPoint,
  vec3Cross,
  vec3Length,
  vec3Normalize,
  vec3Sub,
} from './transforms3d';

export interface SolidCatalogEntry {
  subtype: SolidSubtype;
  category: SolidCategory;
  label: string;
  shortLabel: string;
  description: string;
  defaultParams: SolidParameters;
}

export const SOLID_CATALOG: SolidCatalogEntry[] = [
  {
    subtype: 'prism_triangular',
    category: 'prism',
    label: 'Prisma Triangolare',
    shortLabel: 'Prisma Triang.',
    description: 'Prisma retto a base triangolare equilatera',
    defaultParams: {
      sides: 3,
      baseSide: 50,
      radius: 29,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'prism_quadrangular',
    category: 'prism',
    label: 'Prisma Quadrangolare / Parallelepipedo',
    shortLabel: 'Prisma Quadr.',
    description: 'Prisma a base quadrata o rettangolare (parallelepipedo)',
    defaultParams: {
      sides: 4,
      baseSide: 50,
      baseWidth: 60,
      baseDepth: 45,
      useRectangularBase: false,
      radius: 35,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'prism_pentagonal',
    category: 'prism',
    label: 'Prisma Pentagonale',
    shortLabel: 'Prisma Pentag.',
    description: 'Prisma retto a base pentagonale regolare',
    defaultParams: {
      sides: 5,
      baseSide: 36,
      radius: 30,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'prism_hexagonal',
    category: 'prism',
    label: 'Prisma Esagonale',
    shortLabel: 'Prisma Esag.',
    description: 'Prisma retto a base esagonale regolare',
    defaultParams: {
      sides: 6,
      baseSide: 32,
      radius: 32,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'prism_generic',
    category: 'prism',
    label: 'Prisma Poligonale (N Lati)',
    shortLabel: 'Prisma N-Lati',
    description: 'Prisma con numero di lati di base configurabile (3–16)',
    defaultParams: {
      sides: 8,
      baseSide: 24,
      radius: 31,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'pyramid_triangular',
    category: 'pyramid',
    label: 'Piramide Triangolare',
    shortLabel: 'Piramide Triang.',
    description: 'Piramide a base triangolare equilatera',
    defaultParams: {
      sides: 3,
      baseSide: 55,
      radius: 32,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'pyramid_quadrangular',
    category: 'pyramid',
    label: 'Piramide Quadrangolare',
    shortLabel: 'Piramide Quadr.',
    description: 'Piramide a base quadrata o rettangolare',
    defaultParams: {
      sides: 4,
      baseSide: 52,
      baseWidth: 60,
      baseDepth: 44,
      useRectangularBase: false,
      radius: 37,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'pyramid_pentagonal',
    category: 'pyramid',
    label: 'Piramide Pentagonale',
    shortLabel: 'Piramide Pentag.',
    description: 'Piramide a base pentagonale regolare',
    defaultParams: {
      sides: 5,
      baseSide: 38,
      radius: 32,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'pyramid_hexagonal',
    category: 'pyramid',
    label: 'Piramide Esagonale',
    shortLabel: 'Piramide Esag.',
    description: 'Piramide a base esagonale regolare',
    defaultParams: {
      sides: 6,
      baseSide: 34,
      radius: 34,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'pyramid_generic',
    category: 'pyramid',
    label: 'Piramide Poligonale (N Lati)',
    shortLabel: 'Piramide N-Lati',
    description: 'Piramide con numero di lati configurabile e vertice regolabile',
    defaultParams: {
      sides: 8,
      baseSide: 25,
      radius: 32,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'cylinder',
    category: 'rotation',
    label: 'Cilindro',
    shortLabel: 'Cilindro',
    description: 'Solido di rotazione cilindrico retto',
    defaultParams: {
      sides: 72,
      baseSide: 10,
      radius: 28,
      height: 75,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'cone',
    category: 'rotation',
    label: 'Cono',
    shortLabel: 'Cono',
    description: 'Solido di rotazione conico a base circolare',
    defaultParams: {
      sides: 72,
      baseSide: 10,
      radius: 30,
      height: 80,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
  {
    subtype: 'custom_polyhedron',
    category: 'custom',
    label: 'Forma a Piacere',
    shortLabel: 'Forma Libera',
    description: 'Solido 3D personalizzato modificabile agendo direttamente sui vertici',
    defaultParams: {
      sides: 4,
      baseSide: 50,
      baseWidth: 60,
      baseDepth: 50,
      radius: 30,
      height: 70,
      apexOffsetX: 0,
      apexOffsetY: 0,
    },
  },
];

export function createDefaultCustomMesh(width = 60, depth = 50, height = 70): CustomMeshData {
  const hw = Math.round(width / 2);
  const hd = Math.round(depth / 2);
  const h = Math.round(height);
  return {
    vertices: [
      { x: -hw, y: -hd, z: 0 }, // 0: Base ant-sx
      { x: hw, y: -hd, z: 0 },  // 1: Base ant-dx
      { x: hw, y: hd, z: 0 },   // 2: Base post-dx
      { x: -hw, y: hd, z: 0 },  // 3: Base post-sx
      { x: -hw, y: -hd, z: h }, // 4: Top ant-sx
      { x: hw, y: -hd, z: h },  // 5: Top ant-dx
      { x: hw, y: hd, z: h },   // 6: Top post-dx
      { x: -hw, y: hd, z: h },  // 7: Top post-sx
    ],
    faces: [
      [3, 2, 1, 0], // Base inferiore
      [4, 5, 6, 7], // Base superiore
      [0, 1, 5, 4], // Faccia anteriore
      [1, 2, 6, 5], // Faccia destra
      [2, 3, 7, 6], // Faccia posteriore
      [3, 0, 4, 7], // Faccia sinistra
    ],
    selectedVertexIndex: null,
  };
}

export function addApexToCustomMesh(mesh: CustomMeshData): CustomMeshData {
  const vertices = [...mesh.vertices];
  const faces = mesh.faces.map((f) => [...f]);

  // Trova la faccia superiore (con media Z più alta)
  let bestFaceIdx = -1;
  let maxAvgZ = -Infinity;

  for (let fIdx = 0; fIdx < faces.length; fIdx++) {
    const f = faces[fIdx];
    let avgZ = 0;
    for (const vIdx of f) {
      avgZ += vertices[vIdx].z;
    }
    avgZ /= f.length;
    if (avgZ > maxAvgZ) {
      maxAvgZ = avgZ;
      bestFaceIdx = fIdx;
    }
  }

  if (bestFaceIdx === -1) {
    bestFaceIdx = 1;
  }

  const targetFace = faces[bestFaceIdx];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const vIdx of targetFace) {
    cx += vertices[vIdx].x;
    cy += vertices[vIdx].y;
    cz += vertices[vIdx].z;
  }
  cx /= targetFace.length;
  cy /= targetFace.length;
  cz /= targetFace.length;

  const newVertexIdx = vertices.length;
  vertices.push({
    x: Math.round(cx),
    y: Math.round(cy),
    z: Math.round(cz + 25),
  });

  const newFaces: number[][] = [];
  for (let i = 0; i < targetFace.length; i++) {
    const vCurr = targetFace[i];
    const vNext = targetFace[(i + 1) % targetFace.length];
    newFaces.push([vCurr, vNext, newVertexIdx]);
  }

  faces.splice(bestFaceIdx, 1, ...newFaces);

  return {
    vertices,
    faces,
    selectedVertexIndex: newVertexIdx,
  };
}

export function removeVertexFromCustomMesh(
  mesh: CustomMeshData,
  vertexIdx: number
): CustomMeshData {
  if (mesh.vertices.length <= 4) return mesh;

  // Se è un vertice aggiunto sopra la base (idx >= 8)
  if (vertexIdx >= 8) {
    const facesWithV: number[] = [];
    const otherFaces: number[][] = [];
    for (let i = 0; i < mesh.faces.length; i++) {
      if (mesh.faces[i].includes(vertexIdx)) {
        facesWithV.push(i);
      } else {
        otherFaces.push([...mesh.faces[i]]);
      }
    }

    const boundaryEdges: [number, number][] = [];
    for (const fIdx of facesWithV) {
      const f = mesh.faces[fIdx];
      for (let i = 0; i < f.length; i++) {
        const v0 = f[i];
        const v1 = f[(i + 1) % f.length];
        if (v0 !== vertexIdx && v1 !== vertexIdx) {
          boundaryEdges.push([v0, v1]);
        }
      }
    }

    if (boundaryEdges.length >= 3) {
      const polygon: number[] = [boundaryEdges[0][0], boundaryEdges[0][1]];
      let currentEnd = boundaryEdges[0][1];
      const used = new Set<number>([0]);

      while (polygon.length < boundaryEdges.length) {
        let found = false;
        for (let i = 0; i < boundaryEdges.length; i++) {
          if (!used.has(i) && boundaryEdges[i][0] === currentEnd) {
            polygon.push(boundaryEdges[i][1]);
            currentEnd = boundaryEdges[i][1];
            used.add(i);
            found = true;
            break;
          }
        }
        if (!found) break;
      }
      if (polygon[polygon.length - 1] === polygon[0]) {
        polygon.pop();
      }
      if (polygon.length >= 3) {
        otherFaces.push(polygon);
      }
    }

    const newVertices = mesh.vertices.filter((_, idx) => idx !== vertexIdx);
    const newFaces = otherFaces.map((f) =>
      f.map((v) => (v > vertexIdx ? v - 1 : v))
    );

    return {
      vertices: newVertices,
      faces: newFaces,
      selectedVertexIndex: Math.max(0, vertexIdx - 1),
    };
  }

  return mesh;
}

export const SOLID_PALETTE = [
  '#0284C7',
  '#D97706',
  '#059669',
  '#DC2626',
  '#4F46E5',
  '#0D9488',
];

/**
 * Palette didattica con colori distinti e ad alto contrasto per la modalità "Colori facce".
 * Permette agli studenti di distinguere chiaramente ogni singola faccia del solido
 * e riconoscerla sia nel modello 3D sia nelle proiezioni ortogonali 2D (PO, PV, PL).
 */
export const DIDACTIC_FACE_COLORS = [
  '#2563EB', // Blu reale
  '#16A34A', // Verde smeraldo
  '#F59E0B', // Ambra / Giallo oro
  '#DC2626', // Rosso carminio
  '#7C3AED', // Viola profondo
  '#0891B2', // Ciano
  '#EA580C', // Arancio vivo
  '#DB2777', // Rosa fucsia
  '#0D9488', // Ottanio
  '#4F46E5', // Indaco
  '#65A30D', // Lime verde
  '#9333EA', // Porpora
  '#C026D3', // Magenta
  '#D97706', // Oro antico
  '#0284C7', // Azzurro cielo
  '#E11D48', // Rosa corallo
];

export function getDidacticFaceColor(faceIndex: number, groupId?: string): string {
  if (groupId === 'section' || groupId === 'section_cap') return '#FB7185'; // Superficie di sezione didattica (Rosa corallo coerente con 3D)
  if (groupId === 'base_bottom') return '#EAB308'; // Base inferiore didattica (Giallo zafferano costante)
  if (groupId === 'base_top') return '#F97316'; // Base superiore didattica (Arancione caldo costante)
  if (groupId === 'mantle') return '#06B6D4'; // Superficie curva del mantello didattica (Ciano uniforme)
  return DIDACTIC_FACE_COLORS[faceIndex % DIDACTIC_FACE_COLORS.length];
}

function computeBasePolygonLocal(
  category: SolidCategory,
  params: SolidParameters
): { points: Vec3[]; isCurved: boolean } {
  if (category === 'rotation') {
    const N = 72;
    const r = Math.max(4, params.radius);
    const pts: Vec3[] = [];
    for (let i = 0; i < N; i++) {
      const angle = (i * 2 * Math.PI) / N;
      pts.push({
        x: r * Math.cos(angle),
        y: r * Math.sin(angle),
        z: 0,
      });
    }
    return { points: pts, isCurved: true };
  }

  const n = Math.max(3, Math.min(24, Math.round(params.sides)));

  if (n === 4 && params.useRectangularBase) {
    const hw = Math.max(4, (params.baseWidth ?? params.baseSide) / 2);
    const hd = Math.max(4, (params.baseDepth ?? params.baseSide) / 2);
    return {
      points: [
        { x: -hw, y: -hd, z: 0 },
        { x: hw, y: -hd, z: 0 },
        { x: hw, y: hd, z: 0 },
        { x: -hw, y: hd, z: 0 },
      ],
      isCurved: false,
    };
  }

  const side = Math.max(4, params.baseSide);
  const circumRadius = side / (2 * Math.sin(Math.PI / n));
  const startAngle = -Math.PI / 2 - Math.PI / n;
  const pts: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const theta = startAngle + (i * 2 * Math.PI) / n;
    pts.push({
      x: circumRadius * Math.cos(theta),
      y: circumRadius * Math.sin(theta),
      z: 0,
    });
  }
  return { points: pts, isCurved: false };
}

function computeFaceNormal(vertices: Vec3[], indices: number[]): Vec3 {
  if (indices.length < 3) return { x: 0, y: 0, z: 1 };
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < indices.length; i++) {
    const curr = vertices[indices[i]];
    const next = vertices[indices[(i + 1) % indices.length]];
    nx += (curr.y - next.y) * (curr.z + next.z);
    ny += (curr.z - next.z) * (curr.x + next.x);
    nz += (curr.x - next.x) * (curr.y + next.y);
  }
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-10) {
    const a = vertices[indices[0]];
    const b = vertices[indices[1]];
    const c = vertices[indices[2]];
    return vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
  }
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function getVertexLetter(index: number, prefix = ''): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (index < alphabet.length) {
    return `${alphabet[index]}${prefix}`;
  }
  const cycle = Math.floor(index / alphabet.length);
  const rem = index % alphabet.length;
  return `${alphabet[rem]}${cycle + 1}${prefix}`;
}

export function assignCoincidentVertexLabels(meshes: BRepMesh[]): void {
  const COINCIDENCE_EPSILON_3D = 0.25;
  const establishedLabels: {
    label: string;
    position: Vec3;
    isApex?: boolean;
    isCenter?: boolean;
  }[] = [];

  for (const mesh of meshes) {
    for (const lv of mesh.labeledVertices) {
      const match = establishedLabels.find(
        (est) => vec3Length(vec3Sub(est.position, lv.position)) <= COINCIDENCE_EPSILON_3D
      );

      if (match) {
        lv.label = match.label;
        if (match.isApex) lv.isApex = true;
        if (match.isCenter) lv.isCenter = true;
      } else {
        establishedLabels.push({
          label: lv.label,
          position: lv.position,
          isApex: lv.isApex,
          isCenter: lv.isCenter,
        });
      }
    }
  }
}

export function buildSolidBRep(solid: SolidInstance, solidIndex = 0): BRepMesh {
  const { category, subtype, params, transform } = solid;
  const worldMatrix = composeSolidMatrix(transform);
  const letterPrefix = solidIndex === 0 ? '' : `${solidIndex + 1}`;

  // Supporto completo per "Forma a piacere" (Polyhedron con vertici manipolabili)
  if (category === 'custom' || solid.customMesh) {
    const meshData =
      solid.customMesh ||
      createDefaultCustomMesh(
        params.baseWidth || 60,
        params.baseDepth || 50,
        params.height || 70
      );
    const worldVertices = meshData.vertices.map((v) => transformPoint(v, worldMatrix));

    const faces: BRepFace[] = [];
    const edges: BRepEdge[] = [];
    const labeledVertices: LabeledVertex3D[] = [];

    for (let i = 0; i < worldVertices.length; i++) {
      labeledVertices.push({
        label: getVertexLetter(i, letterPrefix),
        position: worldVertices[i],
        solidId: solid.id,
      });
    }

    for (let fIdx = 0; fIdx < meshData.faces.length; fIdx++) {
      const fIndices = meshData.faces[fIdx];
      if (fIndices.length < 3) continue;
      const normal = computeFaceNormal(worldVertices, fIndices);
      faces.push({
        indices: fIndices,
        normal,
        isCurved: false,
        groupId: `custom_face_${fIdx}`,
      });
    }

    const edgeMap = new Map<string, { v0: number; v1: number; faces: number[] }>();
    for (let fIdx = 0; fIdx < faces.length; fIdx++) {
      const fIndices = faces[fIdx].indices;
      for (let i = 0; i < fIndices.length; i++) {
        const a = fIndices[i];
        const b = fIndices[(i + 1) % fIndices.length];
        const minV = Math.min(a, b);
        const maxV = Math.max(a, b);
        const key = `${minV}_${maxV}`;
        if (!edgeMap.has(key)) {
          edgeMap.set(key, { v0: minV, v1: maxV, faces: [fIdx] });
        } else {
          edgeMap.get(key)!.faces.push(fIdx);
        }
      }
    }

    for (const edge of edgeMap.values()) {
      edges.push({
        v0: edge.v0,
        v1: edge.v1,
        faces: edge.faces,
        kind: 'sharp',
      });
    }

    const triangles = triangulateFaces(worldVertices, faces, solid.id);
    const boundingBox = computeBoundingBox(worldVertices);
    const axisP0 = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
    const axisP1 = transformPoint({ x: 0, y: 0, z: params.height || 70 }, worldMatrix);

    return {
      solidId: solid.id,
      solidName: solid.name,
      color: solid.color,
      vertices: worldVertices,
      faces,
      triangles,
      edges,
      labeledVertices,
      symmetryAxis: { p0: axisP0, p1: axisP1, solidId: solid.id },
      boundingBox,
    };
  }

  const { points: baseLocal, isCurved } = computeBasePolygonLocal(category, params);
  const N = baseLocal.length;
  const h = Math.max(4, params.height);

  const localVertices: Vec3[] = [];
  const faces: BRepFace[] = [];
  const edges: BRepEdge[] = [];
  const labeledVertices: LabeledVertex3D[] = [];

  const isApexSolid = category === 'pyramid' || subtype === 'cone';

  if (!isApexSolid) {
    for (let i = 0; i < N; i++) {
      localVertices.push({ ...baseLocal[i], z: 0 });
    }
    for (let i = 0; i < N; i++) {
      localVertices.push({ ...baseLocal[i], z: h });
    }

    const worldVertices = localVertices.map((v) => transformPoint(v, worldMatrix));

    const bottomIndices: number[] = [];
    for (let i = N - 1; i >= 0; i--) {
      bottomIndices.push(i);
    }
    faces.push({
      indices: bottomIndices,
      normal: computeFaceNormal(worldVertices, bottomIndices),
      isCurved: false,
      groupId: 'base_bottom',
    });

    const topIndices: number[] = [];
    for (let i = 0; i < N; i++) {
      topIndices.push(N + i);
    }
    faces.push({
      indices: topIndices,
      normal: computeFaceNormal(worldVertices, topIndices),
      isCurved: false,
      groupId: 'base_top',
    });

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const quadIndices = [i, next, N + next, N + i];
      faces.push({
        indices: quadIndices,
        normal: computeFaceNormal(worldVertices, quadIndices),
        isCurved,
        groupId: isCurved ? 'mantle' : `lateral_${i}`,
      });
    }

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const prev = (i - 1 + N) % N;
      const lateralFaceCurr = 2 + i;
      const lateralFacePrev = 2 + prev;

      edges.push({
        v0: i,
        v1: next,
        faces: [0, lateralFaceCurr],
        kind: 'sharp',
        curveGroupId: isCurved ? `${solid.id}_bottom_ring` : undefined,
      });

      edges.push({
        v0: N + i,
        v1: N + next,
        faces: [1, lateralFaceCurr],
        kind: 'sharp',
        curveGroupId: isCurved ? `${solid.id}_top_ring` : undefined,
      });

      edges.push({
        v0: i,
        v1: N + i,
        faces: [lateralFacePrev, lateralFaceCurr],
        kind: isCurved ? 'smooth' : 'sharp',
      });
    }

    if (!isCurved) {
      // Base inferiore (z = 0): vertici 0..N-1
      for (let i = 0; i < N; i++) {
        labeledVertices.push({
          label: getVertexLetter(i, letterPrefix),
          position: worldVertices[i],
          solidId: solid.id,
        });
      }
      // Base superiore (z = h): vertici N..2N-1
      for (let i = 0; i < N; i++) {
        labeledVertices.push({
          label: getVertexLetter(N + i, letterPrefix),
          position: worldVertices[N + i],
          solidId: solid.id,
        });
      }
    } else {
      // Cilindro: centro e 4 punti cardinali della base inferiore (z = 0)
      const cBottom = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
      labeledVertices.push({
        label: `O${letterPrefix}`,
        position: cBottom,
        solidId: solid.id,
        isCenter: true,
      });
      const step = Math.floor(N / 4);
      for (let k = 0; k < 4; k++) {
        labeledVertices.push({
          label: getVertexLetter(k, letterPrefix),
          position: worldVertices[k * step],
          solidId: solid.id,
        });
      }
      // Cilindro: centro e 4 punti cardinali della base superiore (z = h)
      const cTop = transformPoint({ x: 0, y: 0, z: h }, worldMatrix);
      labeledVertices.push({
        label: `O1${letterPrefix}`,
        position: cTop,
        solidId: solid.id,
        isCenter: true,
      });
      for (let k = 0; k < 4; k++) {
        labeledVertices.push({
          label: getVertexLetter(4 + k, letterPrefix),
          position: worldVertices[N + k * step],
          solidId: solid.id,
        });
      }
    }

    const triangles = triangulateFaces(worldVertices, faces, solid.id);
    const axisP0 = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
    const axisP1 = transformPoint({ x: 0, y: 0, z: h }, worldMatrix);

    return {
      solidId: solid.id,
      solidName: solid.name,
      color: solid.color,
      vertices: worldVertices,
      faces,
      triangles,
      edges,
      labeledVertices,
      symmetryAxis: { p0: axisP0, p1: axisP1, solidId: solid.id },
      boundingBox: computeBoundingBox(worldVertices),
    };
  } else {
    for (let i = 0; i < N; i++) {
      localVertices.push({ ...baseLocal[i], z: 0 });
    }
    const apexIndex = N;
    localVertices.push({
      x: params.apexOffsetX || 0,
      y: params.apexOffsetY || 0,
      z: h,
    });

    const worldVertices = localVertices.map((v) => transformPoint(v, worldMatrix));

    const bottomIndices: number[] = [];
    for (let i = N - 1; i >= 0; i--) {
      bottomIndices.push(i);
    }
    faces.push({
      indices: bottomIndices,
      normal: computeFaceNormal(worldVertices, bottomIndices),
      isCurved: false,
      groupId: 'base_bottom',
    });

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const triIndices = [i, next, apexIndex];
      faces.push({
        indices: triIndices,
        normal: computeFaceNormal(worldVertices, triIndices),
        isCurved,
        groupId: isCurved ? 'mantle' : `lateral_${i}`,
      });
    }

    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const prev = (i - 1 + N) % N;
      const lateralFaceCurr = 1 + i;
      const lateralFacePrev = 1 + prev;

      edges.push({
        v0: i,
        v1: next,
        faces: [0, lateralFaceCurr],
        kind: 'sharp',
        curveGroupId: isCurved ? `${solid.id}_bottom_ring` : undefined,
      });

      edges.push({
        v0: i,
        v1: apexIndex,
        faces: [lateralFacePrev, lateralFaceCurr],
        kind: isCurved ? 'smooth' : 'sharp',
      });
    }

    labeledVertices.push({
      label: `V${letterPrefix}`,
      position: worldVertices[apexIndex],
      solidId: solid.id,
      isApex: true,
    });

    if (!isCurved) {
      for (let i = 0; i < N; i++) {
        labeledVertices.push({
          label: getVertexLetter(i, letterPrefix),
          position: worldVertices[i],
          solidId: solid.id,
        });
      }
    } else {
      // Cono: centro della base (z = 0)
      const cBottom = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
      labeledVertices.push({
        label: `O${letterPrefix}`,
        position: cBottom,
        solidId: solid.id,
        isCenter: true,
      });
      const step = Math.floor(N / 4);
      for (let k = 0; k < 4; k++) {
        labeledVertices.push({
          label: getVertexLetter(k, letterPrefix),
          position: worldVertices[k * step],
          solidId: solid.id,
        });
      }
    }

    const triangles = triangulateFaces(worldVertices, faces, solid.id);
    const axisP0 = transformPoint({ x: 0, y: 0, z: 0 }, worldMatrix);
    const axisP1 = worldVertices[apexIndex];

    return {
      solidId: solid.id,
      solidName: solid.name,
      color: solid.color,
      vertices: worldVertices,
      faces,
      triangles,
      edges,
      labeledVertices,
      symmetryAxis: { p0: axisP0, p1: axisP1, solidId: solid.id },
      boundingBox: computeBoundingBox(worldVertices),
    };
  }
}

function triangulateFaces(
  vertices: Vec3[],
  faces: BRepFace[],
  solidId: string
): BRepTriangle[] {
  const triangles: BRepTriangle[] = [];
  for (let fIdx = 0; fIdx < faces.length; fIdx++) {
    const face = faces[fIdx];
    const idx = face.indices;
    if (idx.length < 3) continue;
    for (let i = 1; i < idx.length - 1; i++) {
      triangles.push({
        v0: vertices[idx[0]],
        v1: vertices[idx[i]],
        v2: vertices[idx[i + 1]],
        normal: face.normal,
        faceIndex: fIdx,
        solidId,
      });
    }
  }
  return triangles;
}
