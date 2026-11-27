import {
  BRepMesh,
  ProjectedPolyline2D,
  ProjectionPlaneId,
  Vec2,
  Vec3,
} from '../types/geometry';
import { vec3Dot, vec3Lerp } from './transforms3d';
import { TRIEDRO_PLANES } from './triedro';

interface ProjectedTriangle2D {
  u0: number;
  v0: number;
  d0: number;
  u1: number;
  v1: number;
  d1: number;
  u2: number;
  v2: number;
  d2: number;
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  maxD: number;
  faceIndex: number;
  solidId: string;
  denom: number;
}

interface CandidateEdge {
  solidId: string;
  solidColor: string;
  p0: Vec3;
  p1: Vec3;
  u0: number;
  v0: number;
  d0: number;
  u1: number;
  v1: number;
  d1: number;
  faces: number[];
  selfBackFacing: boolean;
  curveGroupId?: string;
  isSectionCut?: boolean;
}

const EPSILON_DEPTH = 0.08;
const EPSILON_DOT = 1e-4;

export interface ProjectionBasis {
  id: string;
  observerDir: Vec3;
  projectPoint: (p: Vec3) => { u: number; v: number; depth: number };
}

function buildFrontFacingTriangles2D(
  meshes: BRepMesh[],
  basis: ProjectionBasis
): ProjectedTriangle2D[] {
  const obs = basis.observerDir;
  const result: ProjectedTriangle2D[] = [];

  for (const mesh of meshes) {
    for (const tri of mesh.triangles) {
      const ndotv = vec3Dot(tri.normal, obs);
      if (ndotv <= EPSILON_DOT) continue;

      let p0 = basis.projectPoint(tri.v0);
      let p1 = basis.projectPoint(tri.v1);
      let p2 = basis.projectPoint(tri.v2);

      let denom =
        (p1.v - p2.v) * (p0.u - p2.u) + (p2.u - p1.u) * (p0.v - p2.v);
      if (Math.abs(denom) < 1e-7) continue;

      if (denom < 0) {
        const tmp = p1;
        p1 = p2;
        p2 = tmp;
        denom = -denom;
      }

      const minU = Math.min(p0.u, p1.u, p2.u);
      const maxU = Math.max(p0.u, p1.u, p2.u);
      const minV = Math.min(p0.v, p1.v, p2.v);
      const maxV = Math.max(p0.v, p1.v, p2.v);
      const maxD = Math.max(p0.depth, p1.depth, p2.depth);

      result.push({
        u0: p0.u,
        v0: p0.v,
        d0: p0.depth,
        u1: p1.u,
        v1: p1.v,
        d1: p1.depth,
        u2: p2.u,
        v2: p2.v,
        d2: p2.depth,
        minU,
        maxU,
        minV,
        maxV,
        maxD,
        faceIndex: tri.faceIndex,
        solidId: tri.solidId,
        denom,
      });
    }
  }

  return result;
}

function extractCandidateEdges(
  meshes: BRepMesh[],
  basis: ProjectionBasis
): CandidateEdge[] {
  const obs = basis.observerDir;
  const candidates: CandidateEdge[] = [];

  for (const mesh of meshes) {
    const faceDots = mesh.faces.map((f) => vec3Dot(f.normal, obs));

    for (const edge of mesh.edges) {
      const f0 = edge.faces[0];
      const f1 = edge.faces[1];
      const d0 = f0 !== undefined ? faceDots[f0] : 0;
      const d1 = f1 !== undefined ? faceDots[f1] : 0;

      if (edge.kind === 'smooth') {
        const isSilhouette =
          (d0 > EPSILON_DOT && d1 <= EPSILON_DOT) ||
          (d1 > EPSILON_DOT && d0 <= EPSILON_DOT);
        if (!isSilhouette) continue;
      }

      const p0 = mesh.vertices[edge.v0];
      const p1 = mesh.vertices[edge.v1];
      const proj0 = basis.projectPoint(p0);
      const proj1 = basis.projectPoint(p1);

      const len2D = Math.hypot(proj1.u - proj0.u, proj1.v - proj0.v);
      if (len2D < 0.05) continue;

      let hasFrontFace = false;
      for (const f of edge.faces) {
        if (f !== undefined && faceDots[f] > EPSILON_DOT) {
          hasFrontFace = true;
          break;
        }
      }
      const selfBackFacing = edge.faces.length > 1 && !hasFrontFace;

      candidates.push({
        solidId: mesh.solidId,
        solidColor: mesh.color,
        p0,
        p1,
        u0: proj0.u,
        v0: proj0.v,
        d0: proj0.depth,
        u1: proj1.u,
        v1: proj1.v,
        d1: proj1.depth,
        faces: edge.faces,
        selfBackFacing,
        curveGroupId: edge.curveGroupId,
        isSectionCut: Boolean(
          edge.isSectionCut ||
          edge.faces.some((f) => mesh.faces[f]?.groupId === 'section_cap')
        ),
      });
    }
  }

  return candidates;
}

function segmentIntersectionT(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  u3: number,
  v3: number
): number | null {
  const rU = u1 - u0;
  const rV = v1 - v0;
  const sU = u3 - u2;
  const sV = v3 - v2;

  const cross = rU * sV - rV * sU;
  if (Math.abs(cross) < 1e-7) return null;

  const qpu = u2 - u0;
  const qpv = v2 - v0;

  const t = (qpu * sV - qpv * sU) / cross;
  const u = (qpu * rV - qpv * rU) / cross;

  if (t > 0.002 && t < 0.998 && u >= -0.001 && u <= 1.001) {
    return t;
  }
  return null;
}

function isPointOccludedByScene(
  u: number,
  v: number,
  d: number,
  edge: CandidateEdge,
  triangles: ProjectedTriangle2D[]
): boolean {
  if (edge.selfBackFacing) {
    return true;
  }

  const baryTol = -1e-4;

  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];

    if (
      u < tri.minU - 0.05 ||
      u > tri.maxU + 0.05 ||
      v < tri.minV - 0.05 ||
      v > tri.maxV + 0.05 ||
      tri.maxD <= d + EPSILON_DEPTH
    ) {
      continue;
    }

    if (tri.solidId === edge.solidId && edge.faces.includes(tri.faceIndex)) {
      continue;
    }

    const w0 =
      ((tri.v1 - tri.v2) * (u - tri.u2) + (tri.u2 - tri.u1) * (v - tri.v2)) /
      tri.denom;
    if (w0 < baryTol) continue;

    const w1 =
      ((tri.v2 - tri.v0) * (u - tri.u2) + (tri.u0 - tri.u2) * (v - tri.v2)) /
      tri.denom;
    if (w1 < baryTol) continue;

    const w2 = 1 - w0 - w1;
    if (w2 < baryTol) continue;

    const triDepth = w0 * tri.d0 + w1 * tri.d1 + w2 * tri.d2;
    if (triDepth > d + EPSILON_DEPTH) {
      return true;
    }
  }

  return false;
}

function isHiddenSubsegmentCoveredByVisible(
  hu0: number,
  hv0: number,
  hu1: number,
  hv1: number,
  visibleSegments: { u0: number; v0: number; u1: number; v1: number }[]
): boolean {
  const hMidU = 0.5 * (hu0 + hu1);
  const hMidV = 0.5 * (hv0 + hv1);
  const hLen = Math.hypot(hu1 - hu0, hv1 - hv0);
  if (hLen < 1e-4) return true;
  const hDirU = (hu1 - hu0) / hLen;
  const hDirV = (hv1 - hv0) / hLen;

  for (const vis of visibleSegments) {
    const vLen = Math.hypot(vis.u1 - vis.u0, vis.v1 - vis.v0);
    if (vLen < 1e-4) continue;
    const vDirU = (vis.u1 - vis.u0) / vLen;
    const vDirV = (vis.v1 - vis.v0) / vLen;

    const dot = Math.abs(hDirU * vDirU + hDirV * vDirV);
    if (dot < 0.998) continue;

    const dx = hMidU - vis.u0;
    const dy = hMidV - vis.v0;
    const perpDist = Math.abs(dx * -vDirV + dy * vDirU);
    if (perpDist > 0.25) continue;

    const proj = dx * vDirU + dy * vDirV;
    if (proj >= -0.2 && proj <= vLen + 0.2) {
      return true;
    }
  }
  return false;
}

export function computeProjectionPolylines(
  meshes: BRepMesh[],
  basis: ProjectionBasis
): ProjectedPolyline2D[] {
  const frontTriangles = buildFrontFacingTriangles2D(meshes, basis);
  const candidateEdges = extractCandidateEdges(meshes, basis);

  interface RawSubSegment {
    solidId: string;
    solidColor: string;
    u0: number;
    v0: number;
    u1: number;
    v1: number;
    visibility: 'visible' | 'hidden';
    curveGroupId?: string;
    isSectionCut?: boolean;
  }

  const rawVisible: RawSubSegment[] = [];
  const rawHidden: RawSubSegment[] = [];

  for (let i = 0; i < candidateEdges.length; i++) {
    const edge = candidateEdges[i];

    const tSplits: number[] = [0, 1];
    const edgeMinU = Math.min(edge.u0, edge.u1);
    const edgeMaxU = Math.max(edge.u0, edge.u1);
    const edgeMinV = Math.min(edge.v0, edge.v1);
    const edgeMaxV = Math.max(edge.v0, edge.v1);

    for (let j = 0; j < candidateEdges.length; j++) {
      if (i === j) continue;
      const other = candidateEdges[j];
      if (
        Math.max(other.u0, other.u1) < edgeMinU - 0.1 ||
        Math.min(other.u0, other.u1) > edgeMaxU + 0.1 ||
        Math.max(other.v0, other.v1) < edgeMinV - 0.1 ||
        Math.min(other.v0, other.v1) > edgeMaxV + 0.1
      ) {
        continue;
      }
      const t = segmentIntersectionT(
        edge.u0,
        edge.v0,
        edge.u1,
        edge.v1,
        other.u0,
        other.v0,
        other.u1,
        other.v1
      );
      if (t !== null) {
        tSplits.push(t);
      }
    }

    const len2D = Math.hypot(edge.u1 - edge.u0, edge.v1 - edge.v0);
    if (!edge.curveGroupId && len2D > 6) {
      const steps = Math.min(24, Math.max(4, Math.ceil(len2D / 4)));
      for (let s = 1; s < steps; s++) {
        tSplits.push(s / steps);
      }
    }

    tSplits.sort((a, b) => a - b);

    const uniqueT: number[] = [tSplits[0]];
    for (let k = 1; k < tSplits.length; k++) {
      if (tSplits[k] - uniqueT[uniqueT.length - 1] > 0.003) {
        uniqueT.push(tSplits[k]);
      }
    }

    let runStartT = uniqueT[0];
    let runVisibility: 'visible' | 'hidden' | null = null;

    for (let k = 0; k < uniqueT.length - 1; k++) {
      const tA = uniqueT[k];
      const tB = uniqueT[k + 1];
      const tMid = 0.5 * (tA + tB);

      const pMid = vec3Lerp(edge.p0, edge.p1, tMid);
      const projMid = basis.projectPoint(pMid);

      const occluded = isPointOccludedByScene(
        projMid.u,
        projMid.v,
        projMid.depth,
        edge,
        frontTriangles
      );
      const vis: 'visible' | 'hidden' = occluded ? 'hidden' : 'visible';

      if (runVisibility === null) {
        runVisibility = vis;
        runStartT = tA;
      } else if (vis !== runVisibility) {
        const uStart = edge.u0 + (edge.u1 - edge.u0) * runStartT;
        const vStart = edge.v0 + (edge.v1 - edge.v0) * runStartT;
        const uEnd = edge.u0 + (edge.u1 - edge.u0) * tA;
        const vEnd = edge.v0 + (edge.v1 - edge.v0) * tA;
        const sub: RawSubSegment = {
          solidId: edge.solidId,
          solidColor: edge.solidColor,
          u0: uStart,
          v0: vStart,
          u1: uEnd,
          v1: vEnd,
          visibility: runVisibility,
          curveGroupId: edge.curveGroupId,
          isSectionCut: edge.isSectionCut,
        };
        if (runVisibility === 'visible') rawVisible.push(sub);
        else rawHidden.push(sub);

        runVisibility = vis;
        runStartT = tA;
      }
    }

    if (runVisibility !== null) {
      const uStart = edge.u0 + (edge.u1 - edge.u0) * runStartT;
      const vStart = edge.v0 + (edge.v1 - edge.v0) * runStartT;
      const sub: RawSubSegment = {
        solidId: edge.solidId,
        solidColor: edge.solidColor,
        u0: uStart,
        v0: vStart,
        u1: edge.u1,
        v1: edge.v1,
        visibility: runVisibility,
        curveGroupId: edge.curveGroupId,
        isSectionCut: edge.isSectionCut,
      };
      if (runVisibility === 'visible') rawVisible.push(sub);
      else rawHidden.push(sub);
    }
  }

  const filteredHidden = rawHidden.filter(
    (h) => !isHiddenSubsegmentCoveredByVisible(h.u0, h.v0, h.u1, h.v1, rawVisible)
  );

  const polylines: ProjectedPolyline2D[] = [];
  let polyCounter = 0;

  const emitChainedPolylines = (
    segments: RawSubSegment[],
    visibility: 'visible' | 'hidden'
  ) => {
    const straightSegments = segments.filter((s) => !s.curveGroupId);
    const curvedSegments = segments.filter((s) => Boolean(s.curveGroupId));

    for (const seg of straightSegments) {
      polylines.push({
        id: `${basis.id}_${visibility}_${++polyCounter}`,
        solidId: seg.solidId,
        solidColor: seg.solidColor,
        plane: basis.id as ProjectionPlaneId,
        points: [
          { x: seg.u0, y: seg.v0 },
          { x: seg.u1, y: seg.v1 },
        ],
        visibility,
        isCurvedPath: false,
        isSectionCut: seg.isSectionCut,
      });
    }

    const groups = new Map<string, RawSubSegment[]>();
    for (const seg of curvedSegments) {
      const key = seg.curveGroupId!;
      const arr = groups.get(key) ?? [];
      arr.push(seg);
      groups.set(key, arr);
    }

    for (const [, groupSegs] of groups.entries()) {
      const used = new Array(groupSegs.length).fill(false);
      for (let i = 0; i < groupSegs.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        const chain: Vec2[] = [
          { x: groupSegs[i].u0, y: groupSegs[i].v0 },
          { x: groupSegs[i].u1, y: groupSegs[i].v1 },
        ];

        let extended = true;
        while (extended) {
          extended = false;
          const tail = chain[chain.length - 1];
          const head = chain[0];

          for (let j = 0; j < groupSegs.length; j++) {
            if (used[j]) continue;
            const cand = groupSegs[j];
            if (Math.hypot(cand.u0 - tail.x, cand.v0 - tail.y) < 0.15) {
              chain.push({ x: cand.u1, y: cand.v1 });
              used[j] = true;
              extended = true;
              break;
            }
            if (Math.hypot(cand.u1 - tail.x, cand.v1 - tail.y) < 0.15) {
              chain.push({ x: cand.u0, y: cand.v0 });
              used[j] = true;
              extended = true;
              break;
            }
            if (Math.hypot(cand.u1 - head.x, cand.v1 - head.y) < 0.15) {
              chain.unshift({ x: cand.u0, y: cand.v0 });
              used[j] = true;
              extended = true;
              break;
            }
            if (Math.hypot(cand.u0 - head.x, cand.v0 - head.y) < 0.15) {
              chain.unshift({ x: cand.u1, y: cand.v1 });
              used[j] = true;
              extended = true;
              break;
            }
          }
        }

        polylines.push({
          id: `${basis.id}_${visibility}_curve_${++polyCounter}`,
          solidId: groupSegs[i].solidId,
          solidColor: groupSegs[i].solidColor,
          plane: basis.id as ProjectionPlaneId,
          points: chain,
          visibility,
          isCurvedPath: true,
          isSectionCut: groupSegs[i].isSectionCut,
        });
      }
    }
  };

  emitChainedPolylines(filteredHidden, 'hidden');
  emitChainedPolylines(rawVisible, 'visible');

  return polylines;
}

/**
 * Calcola le proiezioni ortogonali con spigoli visibili e nascosti sui tre piani del triedro di Monge (PV, PO, PL).
 */
export function computePlaneProjectionPolylines(
  meshes: BRepMesh[],
  plane: ProjectionPlaneId
): ProjectedPolyline2D[] {
  const basis = TRIEDRO_PLANES[plane];
  return computeProjectionPolylines(meshes, {
    id: plane,
    observerDir: basis.observerDir,
    projectPoint: basis.projectPoint,
  });
}

/**
 * Base di proiezione per assonometria isometrica/cavaliera didattica (Sezione 5.1).
 * Calcola rigorosamente la visibilità degli spigoli (visibili e nascosti) in base all'orientamento
 * di osservazione e all'occlusione delle facce del modello 3D.
 */
export function getAxonometryProjectionBasis(angleDeg = 30): ProjectionBasis {
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  // Vettore normale alla proiezione assonometrica diretto verso l'osservatore
  const norm = Math.hypot(1, 1, sinA);
  const obsX = 1 / norm;
  const obsY = 1 / norm;
  const obsZ = sinA / norm;

  return {
    id: 'AXONOMETRY',
    observerDir: { x: obsX, y: obsY, z: obsZ },
    projectPoint: (p: Vec3) => {
      const u = (p.x - p.y) * cosA;
      const v = -p.z + (p.x + p.y) * sinA * 0.5;
      const depth = p.x * obsX + p.y * obsY + p.z * obsZ;
      return { u, v, depth };
    },
  };
}
