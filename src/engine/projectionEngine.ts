import {
  BRepMesh,
  ConstructionCorrespondence,
  DimensionQuote2D,
  OrthographicProjectionResult,
  ProjectedFace2D,
  ProjectedPolyline2D,
  ProjectedVertexLabel2D,
  ProjectionPlaneId,
  SectionPlaneConfig,
  SolidInstance,
  Vec3,
} from '../types/geometry';
import { computePlaneProjectionPolylines } from './hiddenLineEngine';
import { clipBRepMeshByPlane, computeSolidSections } from './sectionEngine';
import { assignCoincidentVertexLabels, buildSolidBRep, getDidacticFaceColor } from './solidsGeometry';
import { vec3Add, vec3Dot, vec3Normalize, vec3Scale, vec3Sub } from './transforms3d';
import { TRIEDRO_PLANES } from './triedro';

const PLANES: ProjectionPlaneId[] = ['PV', 'PO', 'PL'];

function compute2DPolygonArea(pts: { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return 0.5 * a;
}

function clipPolygon3DByPlane(
  polygon: Vec3[],
  origin: Vec3,
  normal: Vec3
): Vec3[] {
  if (polygon.length < 3) return [];
  const EPSILON = 1e-4;
  const rawResult: Vec3[] = [];
  const n = polygon.length;

  for (let i = 0; i < n; i++) {
    const pCurrent = polygon[i];
    const pNext = polygon[(i + 1) % n];
    const dCurrent = vec3Dot(vec3Sub(pCurrent, origin), normal);
    const dNext = vec3Dot(vec3Sub(pNext, origin), normal);
    const inCurrent = dCurrent <= EPSILON;
    const inNext = dNext <= EPSILON;

    if (inCurrent) {
      rawResult.push(pCurrent);
      if (!inNext) {
        const denom = dNext - dCurrent;
        if (Math.abs(denom) > 1e-9) {
          const t = -dCurrent / denom;
          rawResult.push(vec3Add(pCurrent, vec3Scale(vec3Sub(pNext, pCurrent), t)));
        }
      }
    } else {
      if (inNext) {
        const denom = dNext - dCurrent;
        if (Math.abs(denom) > 1e-9) {
          const t = -dCurrent / denom;
          rawResult.push(vec3Add(pCurrent, vec3Scale(vec3Sub(pNext, pCurrent), t)));
        }
      }
    }
  }

  // Deduplica vertici consecutivi coincidenti generati dalle intersezioni
  const result: Vec3[] = [];
  for (let i = 0; i < rawResult.length; i++) {
    const p = rawResult[i];
    const prev = result[result.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > 1e-3) {
      result.push(p);
    }
  }
  if (
    result.length > 2 &&
    Math.hypot(
      result[0].x - result[result.length - 1].x,
      result[0].y - result[result.length - 1].y,
      result[0].z - result[result.length - 1].z
    ) <= 1e-3
  ) {
    result.pop();
  }

  return result;
}

export function generateOrthographicProjection(
  solids: SolidInstance[],
  triedroSize = 200,
  sectionConfig?: SectionPlaneConfig
): OrthographicProjectionResult {
  const visibleSolids = solids.filter((s) => s.visible);
  const unclippedMeshes: BRepMesh[] = visibleSolids.map((s, idx) => buildSolidBRep(s, idx));
  // Applica le regole di coincidenza geometrica 3D: i vertici coincidenti mantengono la stessa lettera
  assignCoincidentVertexLabels(unclippedMeshes);

  // Sezione del solido: calcolo geometrico 3D/2D e ritaglio della porzione rimossa
  const sectionResult =
    sectionConfig && sectionConfig.enabled
      ? computeSolidSections(solids, sectionConfig, triedroSize)
      : undefined;

  let retainedMeshes: BRepMesh[] = [];
  let cutAwayMeshes: BRepMesh[] = [];

  const isSectionActive = Boolean(sectionConfig && sectionConfig.enabled);

  if (isSectionActive && sectionConfig) {
    const EPS = 0.05;

    for (const m of unclippedMeshes) {
      let minD = Infinity;
      let maxD = -Infinity;
      for (const v of m.vertices) {
        const d = vec3Dot(vec3Sub(v, sectionConfig.origin), sectionConfig.normal);
        if (d < minD) minD = d;
        if (d > maxD) maxD = d;
      }

      // Verifica se il solido subisce effettivamente l'intersezione del piano di taglio
      const isIntersected = minD < -EPS && maxD > EPS;

      if (isIntersected) {
        // Solido sezionato: mantiene la porzione conservata (dietro il piano di taglio)
        // con il contorno e i triangoli di chiusura della sezione che occludono correttamente gli spigoli interni
        const kept = clipBRepMeshByPlane(m, sectionConfig.origin, sectionConfig.normal, true);
        retainedMeshes.push(kept);

        // Porzione asportata (interessata dal taglio)
        const cut = clipBRepMeshByPlane(
          m,
          sectionConfig.origin,
          vec3Scale(sectionConfig.normal, -1),
          false
        );
        cutAwayMeshes.push({ ...cut, labeledVertices: [] });
      } else if (maxD <= EPS) {
        // Solido interamente conservato (dietro il piano di taglio)
        retainedMeshes.push(m);
      } else if (minD >= -EPS) {
        // Solido interamente nella porzione asportata
        cutAwayMeshes.push({ ...m, labeledVertices: [] });
      }
    }
  } else {
    retainedMeshes = unclippedMeshes;
  }

  const meshes: BRepMesh[] = retainedMeshes;

  const shouldClipCutAway =
    sectionConfig &&
    sectionConfig.enabled &&
    (!sectionConfig.showCutAwayPart || sectionConfig.viewMode === 'technical');

  const polylines: ProjectedPolyline2D[] = [];
  const vertexLabels: ProjectedVertexLabel2D[] = [];
  const correspondences: ConstructionCorrespondence[] = [];
  const dimensions: DimensionQuote2D[] = [];
  const projectedFaces: ProjectedFace2D[] = [];

  for (const plane of PLANES) {
    // Genera le polilinee della porzione di solido conservata
    const planePolys = computePlaneProjectionPolylines(retainedMeshes, plane);
    polylines.push(...planePolys);

    // Genera le polilinee della porzione di solido interessata dal taglio (rappresentata con linee leggere se abilitata)
    if (cutAwayMeshes.length > 0) {
      const cutPolys = computePlaneProjectionPolylines(cutAwayMeshes, plane);
      for (const cp of cutPolys) {
        polylines.push({
          ...cp,
          id: `cut_${cp.id}`,
          isSectionedPortion: true,
        });
      }
    }

    // Calcolo proiezioni 2D delle facce per la modalità didattica "Colori facce"
    const basis = TRIEDRO_PLANES[plane];
    const obs = basis.observerDir;
    const planeFaces: ProjectedFace2D[] = [];

    // Si itera sui mesh geometrici originali (unclippedMeshes): ogni faccia è una superficie piana
    // poligonale ben definita. Quando la sezione è attiva, la singola faccia viene ritagliata (Sutherland-Hodgman)
    // preservando l'intera superficie poligonale senza frammentazioni triangolari.
    for (const mesh of unclippedMeshes) {
      for (let fIdx = 0; fIdx < mesh.faces.length; fIdx++) {
        const face = mesh.faces[fIdx];
        if (face.indices.length < 3) continue;

        const rawFaceVertices = face.indices.map((vIdx) => mesh.vertices[vIdx]).filter(Boolean);
        if (rawFaceVertices.length < 3) continue;

        // Se la porzione asportata è nascosta dalla sezione, ritaglia la faccia poligonale 3D originale
        const poly3D = shouldClipCutAway && sectionConfig
          ? clipPolygon3DByPlane(rawFaceVertices, sectionConfig.origin, sectionConfig.normal)
          : rawFaceVertices;

        if (poly3D.length < 3) continue;

        // Se la faccia è orientata verso l'osservatore (front-facing)
        const dot = vec3Dot(face.normal, obs);
        if (dot > 0.001) {
          const projected = poly3D.map((pt3) => basis.projectPoint(pt3));
          const pts2D = projected.map((pr) => ({ x: pr.u, y: pr.v }));
          const avgDepth =
            projected.reduce((acc, pr) => acc + pr.depth, 0) / projected.length;

          if (pts2D.length >= 3 && Math.abs(compute2DPolygonArea(pts2D)) > 0.05) {
            planeFaces.push({
              id: `face_${plane}_${mesh.solidId}_${fIdx}`,
              solidId: mesh.solidId,
              solidColor: mesh.color,
              faceIndex: fIdx,
              plane,
              points: pts2D,
              faceColor: getDidacticFaceColor(fIdx, face.groupId),
              depth: avgDepth,
              isSection: false,
              isCurved: Boolean(face.isCurved),
            });
          }
        }
      }
    }

    // Nuove facce generate dalla sezione per tutti i solidi intersecati (superficie di taglio)
    // Mostrata solo se il piano secante è rivolto verso l'osservatore e la porzione asportata è rimossa
    if (shouldClipCutAway && sectionConfig && sectionResult?.hasIntersection && sectionResult.sections.length > 0) {
      // Controlla se il piano secante guarda verso l'osservatore del piano di proiezione corrente
      const secFacingDot = vec3Dot(sectionConfig.normal, obs);
      if (secFacingDot > 0.001) {
        for (let sIdx = 0; sIdx < sectionResult.sections.length; sIdx++) {
          const sec = sectionResult.sections[sIdx];
          if (sec.vertices3D.length < 3) continue;

          const rawPts =
            plane === 'PO'
              ? sec.projectedPO
              : plane === 'PV'
              ? sec.projectedPV
              : sec.projectedPL;

          if (rawPts.length >= 3 && Math.abs(compute2DPolygonArea(rawPts)) > 0.1) {
            const projectedDepths = sec.vertices3D.map((p) => basis.projectPoint(p).depth);
            const avgDepth =
              projectedDepths.reduce((a, b) => a + b, 0) / projectedDepths.length;

            planeFaces.push({
              id: `face_sec_${plane}_${sec.solidId}_${sIdx}`,
              solidId: sec.solidId,
              solidColor: sec.solidColor,
              faceIndex: 9990 + sIdx,
              plane,
              points: rawPts,
              faceColor: getDidacticFaceColor(sIdx, 'section'),
              depth: avgDepth,
              isSection: true,
            });
          }
        }
      }
    }

    // Ordinamento in profondità (algoritmo del pittore): le facce più lontane
    // dall'osservatore vengono disegnate prima, quelle più vicine (maggior depth)
    // vengono disegnate sopra, preservando sempre la corretta associazione colore-faccia
    planeFaces.sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0));
    projectedFaces.push(...planeFaces);
  }

  let axisCounter = 0;
  for (const mesh of meshes) {
    const { p0, p1 } = mesh.symmetryAxis;
    const dir = vec3Normalize(vec3Sub(p1, p0));
    const extP0 = vec3Add(p0, vec3Scale(dir, -6));
    const extP1 = vec3Add(p1, vec3Scale(dir, 6));

    for (const plane of PLANES) {
      const basis = TRIEDRO_PLANES[plane];
      const u0 = basis.projectPoint(extP0);
      const u1 = basis.projectPoint(extP1);
      const len2D = Math.hypot(u1.u - u0.u, u1.v - u0.v);

      if (len2D > 4) {
        polylines.push({
          id: `axis_${plane}_${++axisCounter}`,
          solidId: mesh.solidId,
          solidColor: mesh.color,
          plane,
          points: [
            { x: u0.u, y: u0.v },
            { x: u1.u, y: u1.v },
          ],
          visibility: 'axis',
        });
      }
    }
  }

  for (const mesh of meshes) {
    const keyPoints: { label: string; pos: Vec3; showLabel: boolean; isApex?: boolean }[] = [];
    const seenPos = new Set<string>();

    for (const lv of mesh.labeledVertices) {
      const posKey = `${Math.round(lv.position.x * 10) / 10}_${Math.round(lv.position.y * 10) / 10}_${Math.round(lv.position.z * 10) / 10}`;
      if (!seenPos.has(posKey)) {
        seenPos.add(posKey);
        keyPoints.push({
          label: lv.label,
          pos: lv.position,
          showLabel: true,
          isApex: lv.isApex === true,
        });
      }
    }

    for (const kp of keyPoints) {
      const pvProj = TRIEDRO_PLANES.PV.projectPoint(kp.pos);
      const poProj = TRIEDRO_PLANES.PO.projectPoint(kp.pos);
      const plProj = TRIEDRO_PLANES.PL.projectPoint(kp.pos);

      correspondences.push({
        vertexLabel: kp.label,
        solidId: mesh.solidId,
        solidColor: mesh.color,
        worldPoint: kp.pos,
        pv: { x: pvProj.u, y: pvProj.v },
        po: { x: poProj.u, y: poProj.v },
        pl: { x: plProj.u, y: plProj.v },
        isApex: kp.isApex,
      });

      if (kp.showLabel && kp.label) {
        vertexLabels.push(
          {
            label: `${kp.label}'`,
            plane: 'PO',
            point: { x: poProj.u, y: poProj.v },
            worldPoint: kp.pos,
            solidId: mesh.solidId,
            solidColor: mesh.color,
          },
          {
            label: `${kp.label}''`,
            plane: 'PV',
            point: { x: pvProj.u, y: pvProj.v },
            worldPoint: kp.pos,
            solidId: mesh.solidId,
            solidColor: mesh.color,
          },
          {
            label: `${kp.label}'''`,
            plane: 'PL',
            point: { x: plProj.u, y: plProj.v },
            worldPoint: kp.pos,
            solidId: mesh.solidId,
            solidColor: mesh.color,
          }
        );
      }
    }

    const bb = mesh.boundingBox;
    const widthX = Math.round((bb.max.x - bb.min.x) * 10) / 10;
    const depthY = Math.round((bb.max.y - bb.min.y) * 10) / 10;
    const heightZ = Math.round((bb.max.z - bb.min.z) * 10) / 10;

    if (widthX > 1) {
      dimensions.push({
        id: `dim_w_${mesh.solidId}`,
        plane: 'PO',
        p0: { x: bb.min.x, y: bb.max.y },
        p1: { x: bb.max.x, y: bb.max.y },
        valueMm: widthX,
        label: `${widthX}`,
        offsetMm: 12,
        orientation: 'horizontal',
        solidColor: mesh.color,
      });
    }

    if (heightZ > 1) {
      dimensions.push({
        id: `dim_h_${mesh.solidId}`,
        plane: 'PV',
        p0: { x: bb.min.x, y: bb.min.z },
        p1: { x: bb.min.x, y: bb.max.z },
        valueMm: heightZ,
        label: `${heightZ}`,
        offsetMm: -12,
        orientation: 'vertical',
        solidColor: mesh.color,
      });
    }

    if (depthY > 1) {
      dimensions.push({
        id: `dim_d_${mesh.solidId}`,
        plane: 'PL',
        p0: { x: bb.min.y, y: bb.max.z },
        p1: { x: bb.max.y, y: bb.max.z },
        valueMm: depthY,
        label: `${depthY}`,
        offsetMm: 12,
        orientation: 'horizontal',
        solidColor: mesh.color,
      });
    }
  }

  // Vertici identificativi della superficie di sezione (numeri 1', 1'', 1''', ecc.)
  if (isSectionActive && sectionResult?.hasIntersection && sectionResult.sectionCorrespondences) {
    for (const corr of sectionResult.sectionCorrespondences) {
      if (!corr.vertexLabel) continue;
      const num = corr.vertexLabel;
      vertexLabels.push(
        {
          label: `${num}'`,
          plane: 'PO',
          point: { x: corr.po.x, y: corr.po.y },
          worldPoint: corr.worldPoint,
          solidId: corr.solidId,
          solidColor: '#BE123C',
        },
        {
          label: `${num}''`,
          plane: 'PV',
          point: { x: corr.pv.x, y: corr.pv.y },
          worldPoint: corr.worldPoint,
          solidId: corr.solidId,
          solidColor: '#BE123C',
        },
        {
          label: `${num}'''`,
          plane: 'PL',
          point: { x: corr.pl.x, y: corr.pl.y },
          worldPoint: corr.worldPoint,
          solidId: corr.solidId,
          solidColor: '#BE123C',
        }
      );
    }
  }

  return {
    triedroSize,
    polylines,
    vertexLabels,
    correspondences,
    dimensions,
    projectedFaces,
    solidCount: visibleSolids.length,
    computedAt: Date.now(),
    sectionResult,
  };
}
