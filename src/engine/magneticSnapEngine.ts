import { SolidInstance, Vec3 } from '../types/geometry';
import { buildSolidBRep } from './solidsGeometry';
import { vec3Add, vec3Sub } from './transforms3d';

/**
 * Distanza di tolleranza predefinita per l'aggancio magnetico (in mm).
 * Facilmente configurabile qui nel codice e personalizzabile a runtime.
 */
export const MAGNETIC_SNAP_DEFAULT_TOLERANCE = 8; // 8 mm

export type SnapKind =
  | 'surface_contact_x'
  | 'surface_contact_y'
  | 'surface_stack_z'
  | 'surface_under_z'
  | 'ground_po_z'
  | 'wall_pv_y'
  | 'wall_pl_x'
  | 'align_center_x'
  | 'align_center_y'
  | 'align_edge_x'
  | 'align_edge_y'
  | 'align_level_z'
  | 'vertex_corner';

export interface VisualContactPlane {
  center: Vec3;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  normal: 'x' | 'y' | 'z';
}

export interface ActiveSnap {
  kind: SnapKind;
  axis: 'x' | 'y' | 'z' | 'xy' | 'xyz';
  targetSolidId?: string;
  targetSolidName?: string;
  description: string;
  distance: number;
  guideLine?: { p0: Vec3; p1: Vec3 };
  contactPlane?: VisualContactPlane;
  contactPoint?: Vec3;
}

export interface MagneticSnapResult {
  snappedPosition: Vec3;
  snappedAxes: { x: boolean; y: boolean; z: boolean };
  activeSnaps: ActiveSnap[];
  isSnapped: boolean;
}

export interface ComputeSnapOptions {
  draggedSolid: SolidInstance;
  rawPosition: Vec3;
  allSolids: SolidInstance[];
  dragMode: 'XY' | 'Z';
  tolerance?: number;
  triedroSize?: number;
  enableMagneticSnap?: boolean;
}

interface CandidateSnap {
  kind: SnapKind;
  axis: 'x' | 'y' | 'z';
  value: number; // Candidate target coordinate (Monge x, y, or z)
  diff: number; // Raw distance (positive or negative)
  absDiff: number;
  targetSolidId?: string;
  targetSolidName?: string;
  description: string;
  guideLine?: { p0: Vec3; p1: Vec3 };
  contactPlane?: VisualContactPlane;
  contactPoint?: Vec3;
}

/**
 * Calcola l'aggancio magnetico (snap) tridimensionale tra il solido trascinato
 * e tutti gli altri solidi della scena (nonché i piani di riferimento del triedro).
 *
 * Elimina i piccoli spazi vuoti involontari (gap = 0) quando le superfici o i riferimenti
 * sono all'interno della tolleranza configurata.
 * Non blocca né irrigidisce: appena il mouse esce dalla tolleranza, il solido si separa liberamente.
 */
export function computeMagneticSnap({
  draggedSolid,
  rawPosition,
  allSolids,
  dragMode,
  tolerance = MAGNETIC_SNAP_DEFAULT_TOLERANCE,
  triedroSize = 200,
  enableMagneticSnap = true,
}: ComputeSnapOptions): MagneticSnapResult {
  // Se lo snap magnetico è disabilitato, ritorna la posizione grezza
  if (!enableMagneticSnap || tolerance <= 0) {
    return {
      snappedPosition: { ...rawPosition },
      snappedAxes: { x: false, y: false, z: false },
      activeSnaps: [],
      isSnapped: false,
    };
  }

  // Costruisci il B-Rep del solido trascinato alla sua posizione originale
  // per estrarne gli offset relativi del bounding box e dei vertici
  const origBrep = buildSolidBRep(draggedSolid, 0);
  const origPos = draggedSolid.transform.position;

  const minRel = vec3Sub(origBrep.boundingBox.min, origPos);
  const maxRel = vec3Sub(origBrep.boundingBox.max, origPos);
  const centerRel = {
    x: (minRel.x + maxRel.x) / 2,
    y: (minRel.y + maxRel.y) / 2,
    z: (minRel.z + maxRel.z) / 2,
  };

  // Posizione del bounding box del solido candidato non agganciato
  const candMin = vec3Add(rawPosition, minRel);
  const candMax = vec3Add(rawPosition, maxRel);
  const candCenter = vec3Add(rawPosition, centerRel);

  // Lista di altri solidi visibili
  const otherSolids = allSolids.filter(
    (s) => s.id !== draggedSolid.id && s.visible
  );

  const xCandidates: CandidateSnap[] = [];
  const yCandidates: CandidateSnap[] = [];
  const zCandidates: CandidateSnap[] = [];

  // Vertici del solido trascinato traslati alla posizione grezza
  const candVertices = origBrep.vertices.map((v) =>
    vec3Add(vec3Sub(v, origPos), rawPosition)
  );

  // 1. SNAP SUL PIANO PO (TERRA: Quota Z = 0)
  // Il fondo del solido tocca perfettamente il piano orizzontale PO
  const distToPO = candMin.z; // dist da z=0
  if (Math.abs(distToPO) <= tolerance) {
    const snapZ = -minRel.z; // in modo che candMin.z diventi esattamente 0
    zCandidates.push({
      kind: 'ground_po_z',
      axis: 'z',
      value: snapZ,
      diff: distToPO,
      absDiff: Math.abs(distToPO),
      description: 'Appoggio sul Piano Orizzontale (PO · Quota 0)',
      contactPlane: {
        center: { x: candCenter.x, y: candCenter.y, z: 0 },
        sizeX: candMax.x - candMin.x,
        sizeY: candMax.y - candMin.y,
        sizeZ: 0,
        normal: 'z',
      },
    });
  }

  // 2. SNAP SUI PIANI VERTICALI DEL TRIEDRO (PV a y=0, PL a x=triedroSize)
  const distToPV = candMin.y; // dist da y=0
  if (Math.abs(distToPV) <= tolerance) {
    const snapY = -minRel.y;
    yCandidates.push({
      kind: 'wall_pv_y',
      axis: 'y',
      value: snapY,
      diff: distToPV,
      absDiff: Math.abs(distToPV),
      description: 'Adesione al Piano Verticale (PV)',
      contactPlane: {
        center: { x: candCenter.x, y: 0, z: candCenter.z },
        sizeX: candMax.x - candMin.x,
        sizeY: 0,
        sizeZ: candMax.z - candMin.z,
        normal: 'y',
      },
    });
  }

  const distToPL = triedroSize - candMax.x; // dist da x=triedroSize
  if (Math.abs(distToPL) <= tolerance) {
    const snapX = triedroSize - maxRel.x;
    xCandidates.push({
      kind: 'wall_pl_x',
      axis: 'x',
      value: snapX,
      diff: distToPL,
      absDiff: Math.abs(distToPL),
      description: 'Adesione al Piano Laterale (PL)',
      contactPlane: {
        center: { x: triedroSize, y: candCenter.y, z: candCenter.z },
        sizeX: 0,
        sizeY: candMax.y - candMin.y,
        sizeZ: candMax.z - candMin.z,
        normal: 'x',
      },
    });
  }

  // 3. ANALISI GEOMETRICA CON CIASCUN ALTRO SOLIDO
  for (let bIdx = 0; bIdx < otherSolids.length; bIdx++) {
    const other = otherSolids[bIdx];
    const bBrep = buildSolidBRep(other, bIdx);
    const bMin = bBrep.boundingBox.min;
    const bMax = bBrep.boundingBox.max;
    const bCenter = {
      x: (bMin.x + bMax.x) / 2,
      y: (bMin.y + bMax.y) / 2,
      z: (bMin.z + bMax.z) / 2,
    };

    // Prossimità orizzontale (sovrapposizione o vicinanza nei piani X e Y)
    const xOverlap =
      candMax.x >= bMin.x - tolerance * 1.5 &&
      candMin.x <= bMax.x + tolerance * 1.5;
    const yOverlap =
      candMax.y >= bMin.y - tolerance * 1.5 &&
      candMin.y <= bMax.y + tolerance * 1.5;
    const xyProximity = xOverlap && yOverlap;

    // Prossimità verticale (sovrapposizione o vicinanza in quota Z)
    const zProximity =
      candMax.z >= bMin.z - tolerance * 1.5 &&
      candMin.z <= bMax.z + tolerance * 1.5;

    // --- A. SNAP IN QUOTA Z (Sovrapposizione / Appoggio verticale) ---
    if (xyProximity) {
      // 1) Bottom di A tocca Top di B (A sovrapposto su B con gap = 0)
      const diffStack = candMin.z - bMax.z;
      if (Math.abs(diffStack) <= tolerance) {
        const snapZ = bMax.z - minRel.z;
        const overlapMinX = Math.max(candMin.x, bMin.x);
        const overlapMaxX = Math.min(candMax.x, bMax.x);
        const overlapMinY = Math.max(candMin.y, bMin.y);
        const overlapMaxY = Math.min(candMax.y, bMax.y);

        zCandidates.push({
          kind: 'surface_stack_z',
          axis: 'z',
          value: snapZ,
          diff: diffStack,
          absDiff: Math.abs(diffStack),
          targetSolidId: other.id,
          targetSolidName: other.name,
          description: `Sovrapposizione su sommità di "${other.name}" (Gap 0 mm)`,
          contactPlane: {
            center: {
              x: (overlapMinX + overlapMaxX) / 2,
              y: (overlapMinY + overlapMaxY) / 2,
              z: bMax.z,
            },
            sizeX: Math.max(6, overlapMaxX - overlapMinX),
            sizeY: Math.max(6, overlapMaxY - overlapMinY),
            sizeZ: 0,
            normal: 'z',
          },
        });
      }

      // 2) Top di A tocca Bottom di B (A sotto B)
      const diffUnder = bMin.z - candMax.z;
      if (Math.abs(diffUnder) <= tolerance) {
        const snapZ = bMin.z - maxRel.z;
        zCandidates.push({
          kind: 'surface_under_z',
          axis: 'z',
          value: snapZ,
          diff: diffUnder,
          absDiff: Math.abs(diffUnder),
          targetSolidId: other.id,
          targetSolidName: other.name,
          description: `Contatto inferiore con base di "${other.name}"`,
          contactPlane: {
            center: { x: candCenter.x, y: candCenter.y, z: bMin.z },
            sizeX: candMax.x - candMin.x,
            sizeY: candMax.y - candMin.y,
            sizeZ: 0,
            normal: 'z',
          },
        });
      }

      // 3) Livello base complanare (entrambi con base alla stessa quota)
      const diffBaseLevel = candMin.z - bMin.z;
      if (Math.abs(diffBaseLevel) <= tolerance && Math.abs(bMin.z) > 0.5) {
        const snapZ = bMin.z - minRel.z;
        zCandidates.push({
          kind: 'align_level_z',
          axis: 'z',
          value: snapZ,
          diff: diffBaseLevel,
          absDiff: Math.abs(diffBaseLevel),
          targetSolidId: other.id,
          targetSolidName: other.name,
          description: `Allineamento quota base con "${other.name}"`,
        });
      }
    }

    // --- B. SNAP ORIZZONTALI IN X E Y (Contatto superfici laterali & Allineamenti) ---
    // Questi snap hanno senso solo se i solidi sono alla stessa altezza o uno sopra l'altro a contatto
    const isZContactOrAdjacent =
      zProximity ||
      Math.abs(candMin.z - bMax.z) <= tolerance + 1 ||
      Math.abs(candMax.z - bMin.z) <= tolerance + 1;

    if (isZContactOrAdjacent) {
      // 1) CONTATTO SUPERFICI IN X (Faccia destra di A tocca faccia sinistra di B, o viceversa)
      if (yOverlap) {
        // A è alla sinistra di B: faccia destra di A tocca faccia sinistra di B (candMax.x == bMin.x)
        const diffXRightContact = candMax.x - bMin.x;
        if (Math.abs(diffXRightContact) <= tolerance) {
          const snapX = bMin.x - maxRel.x;
          const overlapMinY = Math.max(candMin.y, bMin.y);
          const overlapMaxY = Math.min(candMax.y, bMin.y);
          const overlapMinZ = Math.max(candMin.z, bMin.z);
          const overlapMaxZ = Math.min(candMax.z, bMax.z);

          xCandidates.push({
            kind: 'surface_contact_x',
            axis: 'x',
            value: snapX,
            diff: diffXRightContact,
            absDiff: Math.abs(diffXRightContact),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Contatto superficie laterale sinistra di "${other.name}" (Gap 0 mm)`,
            contactPlane: {
              center: {
                x: bMin.x,
                y: (overlapMinY + overlapMaxY) / 2,
                z: (overlapMinZ + overlapMaxZ) / 2,
              },
              sizeX: 0,
              sizeY: Math.max(6, overlapMaxY - overlapMinY),
              sizeZ: Math.max(6, overlapMaxZ - overlapMinZ),
              normal: 'x',
            },
          });
        }

        // A è alla destra di B: faccia sinistra di A tocca faccia destra di B (candMin.x == bMax.x)
        const diffXLeftContact = candMin.x - bMax.x;
        if (Math.abs(diffXLeftContact) <= tolerance) {
          const snapX = bMax.x - minRel.x;
          const overlapMinY = Math.max(candMin.y, bMin.y);
          const overlapMaxY = Math.min(candMax.y, bMin.y);
          const overlapMinZ = Math.max(candMin.z, bMin.z);
          const overlapMaxZ = Math.min(candMax.z, bMax.z);

          xCandidates.push({
            kind: 'surface_contact_x',
            axis: 'x',
            value: snapX,
            diff: diffXLeftContact,
            absDiff: Math.abs(diffXLeftContact),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Contatto superficie laterale destra di "${other.name}" (Gap 0 mm)`,
            contactPlane: {
              center: {
                x: bMax.x,
                y: (overlapMinY + overlapMaxY) / 2,
                z: (overlapMinZ + overlapMaxZ) / 2,
              },
              sizeX: 0,
              sizeY: Math.max(6, overlapMaxY - overlapMinY),
              sizeZ: Math.max(6, overlapMaxZ - overlapMinZ),
              normal: 'x',
            },
          });
        }

        // ALLINEAMENTO CENTRO ASSE X (es. piramide centrata sul prisma)
        const diffCenterX = candCenter.x - bCenter.x;
        if (Math.abs(diffCenterX) <= tolerance) {
          const snapX = bCenter.x - centerRel.x;
          xCandidates.push({
            kind: 'align_center_x',
            axis: 'x',
            value: snapX,
            diff: diffCenterX,
            absDiff: Math.abs(diffCenterX),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento asse centrale X con "${other.name}"`,
            guideLine: {
              p0: { x: bCenter.x, y: bCenter.y, z: Math.min(candMin.z, bMin.z) },
              p1: { x: bCenter.x, y: bCenter.y, z: Math.max(candMax.z, bMax.z) },
            },
          });
        }

        // ALLINEAMENTO SPIGOLI / FACCE FLUSH IN X (min X o max X allineati)
        const diffMinX = candMin.x - bMin.x;
        if (Math.abs(diffMinX) <= tolerance) {
          const snapX = bMin.x - minRel.x;
          xCandidates.push({
            kind: 'align_edge_x',
            axis: 'x',
            value: snapX,
            diff: diffMinX,
            absDiff: Math.abs(diffMinX),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento spigolo sinistro con "${other.name}"`,
          });
        }

        const diffMaxX = candMax.x - bMax.x;
        if (Math.abs(diffMaxX) <= tolerance) {
          const snapX = bMax.x - maxRel.x;
          xCandidates.push({
            kind: 'align_edge_x',
            axis: 'x',
            value: snapX,
            diff: diffMaxX,
            absDiff: Math.abs(diffMaxX),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento spigolo destro con "${other.name}"`,
          });
        }
      }

      // 2) CONTATTO SUPERFICI IN Y (Aggetto: Faccia anteriore di A tocca posteriore di B, o viceversa)
      if (xOverlap) {
        // A davanti a B: candMin.y == bMax.y
        const diffYFrontContact = candMin.y - bMax.y;
        if (Math.abs(diffYFrontContact) <= tolerance) {
          const snapY = bMax.y - minRel.y;
          const overlapMinX = Math.max(candMin.x, bMin.x);
          const overlapMaxX = Math.min(candMax.x, bMax.x);
          const overlapMinZ = Math.max(candMin.z, bMin.z);
          const overlapMaxZ = Math.min(candMax.z, bMax.z);

          yCandidates.push({
            kind: 'surface_contact_y',
            axis: 'y',
            value: snapY,
            diff: diffYFrontContact,
            absDiff: Math.abs(diffYFrontContact),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Contatto superficie posteriore di "${other.name}" (Gap 0 mm)`,
            contactPlane: {
              center: {
                x: (overlapMinX + overlapMaxX) / 2,
                y: bMax.y,
                z: (overlapMinZ + overlapMaxZ) / 2,
              },
              sizeX: Math.max(6, overlapMaxX - overlapMinX),
              sizeY: 0,
              sizeZ: Math.max(6, overlapMaxZ - overlapMinZ),
              normal: 'y',
            },
          });
        }

        // A dietro a B: candMax.y == bMin.y
        const diffYBackContact = candMax.y - bMin.y;
        if (Math.abs(diffYBackContact) <= tolerance) {
          const snapY = bMin.y - maxRel.y;
          const overlapMinX = Math.max(candMin.x, bMin.x);
          const overlapMaxX = Math.min(candMax.x, bMax.x);
          const overlapMinZ = Math.max(candMin.z, bMin.z);
          const overlapMaxZ = Math.min(candMax.z, bMax.z);

          yCandidates.push({
            kind: 'surface_contact_y',
            axis: 'y',
            value: snapY,
            diff: diffYBackContact,
            absDiff: Math.abs(diffYBackContact),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Contatto superficie anteriore di "${other.name}" (Gap 0 mm)`,
            contactPlane: {
              center: {
                x: (overlapMinX + overlapMaxX) / 2,
                y: bMin.y,
                z: (overlapMinZ + overlapMaxZ) / 2,
              },
              sizeX: Math.max(6, overlapMaxX - overlapMinX),
              sizeY: 0,
              sizeZ: Math.max(6, overlapMaxZ - overlapMinZ),
              normal: 'y',
            },
          });
        }

        // ALLINEAMENTO CENTRO ASSE Y (Aggetto centrale)
        const diffCenterY = candCenter.y - bCenter.y;
        if (Math.abs(diffCenterY) <= tolerance) {
          const snapY = bCenter.y - centerRel.y;
          yCandidates.push({
            kind: 'align_center_y',
            axis: 'y',
            value: snapY,
            diff: diffCenterY,
            absDiff: Math.abs(diffCenterY),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento asse centrale Y con "${other.name}"`,
            guideLine: {
              p0: { x: bCenter.x, y: bCenter.y, z: Math.min(candMin.z, bMin.z) },
              p1: { x: bCenter.x, y: bCenter.y, z: Math.max(candMax.z, bMax.z) },
            },
          });
        }

        // ALLINEAMENTO SPIGOLI / FACCE FLUSH IN Y
        const diffMinY = candMin.y - bMin.y;
        if (Math.abs(diffMinY) <= tolerance) {
          const snapY = bMin.y - minRel.y;
          yCandidates.push({
            kind: 'align_edge_y',
            axis: 'y',
            value: snapY,
            diff: diffMinY,
            absDiff: Math.abs(diffMinY),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento spigolo anteriore con "${other.name}"`,
          });
        }

        const diffMaxY = candMax.y - bMax.y;
        if (Math.abs(diffMaxY) <= tolerance) {
          const snapY = bMax.y - maxRel.y;
          yCandidates.push({
            kind: 'align_edge_y',
            axis: 'y',
            value: snapY,
            diff: diffMaxY,
            absDiff: Math.abs(diffMaxY),
            targetSolidId: other.id,
            targetSolidName: other.name,
            description: `Allineamento spigolo posteriore con "${other.name}"`,
          });
        }
      }

      // 3) SNAP DIRETTO VERTICE-VERTICE (Coincidenza spigoli/angoli nei vertici poligonali)
      if (xyProximity) {
        for (const va of candVertices) {
          for (const vb of bBrep.vertices) {
            // Se i vertici sono alla stessa quota (o quota a contatto base-sommità)
            const dz = Math.abs(va.z - vb.z);
            if (dz <= tolerance * 0.75) {
              const dx = vb.x - va.x;
              const dy = vb.y - va.y;
              const dist2D = Math.hypot(dx, dy);
              if (dist2D <= tolerance && dist2D > 0.05) {
                // Inserisci come candidato di alta priorità sia per X che per Y
                xCandidates.push({
                  kind: 'vertex_corner',
                  axis: 'x',
                  value: rawPosition.x + dx,
                  diff: -dx,
                  absDiff: dist2D,
                  targetSolidId: other.id,
                  targetSolidName: other.name,
                  description: `Coincidenza vertice d'angolo con "${other.name}"`,
                  contactPoint: { ...vb },
                });
                yCandidates.push({
                  kind: 'vertex_corner',
                  axis: 'y',
                  value: rawPosition.y + dy,
                  diff: -dy,
                  absDiff: dist2D,
                  targetSolidId: other.id,
                  targetSolidName: other.name,
                  description: `Coincidenza vertice d'angolo con "${other.name}"`,
                  contactPoint: { ...vb },
                });
              }
            }
          }
        }
      }
    }
  }

  // --- SELEZIONE DEL MIGLIOR CANDIDATO PER ASSE ---
  // Ordina i candidati in base alla distanza minore (attrazione magnetica naturale e minima deviazione)
  xCandidates.sort((a, b) => a.absDiff - b.absDiff);
  yCandidates.sort((a, b) => a.absDiff - b.absDiff);
  zCandidates.sort((a, b) => a.absDiff - b.absDiff);

  const bestX = xCandidates[0];
  const bestY = yCandidates[0];
  const bestZ = zCandidates[0];

  const finalPos: Vec3 = { ...rawPosition };
  const snappedAxes = { x: false, y: false, z: false };
  const activeSnaps: ActiveSnap[] = [];

  // Se siamo in modalità drag 'XY':
  if (dragMode === 'XY') {
    if (bestX && bestX.absDiff <= tolerance) {
      finalPos.x = Math.round(bestX.value);
      snappedAxes.x = true;
      activeSnaps.push({
        kind: bestX.kind,
        axis: 'x',
        targetSolidId: bestX.targetSolidId,
        targetSolidName: bestX.targetSolidName,
        description: bestX.description,
        distance: bestX.absDiff,
        guideLine: bestX.guideLine,
        contactPlane: bestX.contactPlane,
        contactPoint: bestX.contactPoint,
      });
    }

    if (bestY && bestY.absDiff <= tolerance) {
      finalPos.y = Math.round(bestY.value);
      snappedAxes.y = true;
      activeSnaps.push({
        kind: bestY.kind,
        axis: 'y',
        targetSolidId: bestY.targetSolidId,
        targetSolidName: bestY.targetSolidName,
        description: bestY.description,
        distance: bestY.absDiff,
        guideLine: bestY.guideLine,
        contactPlane: bestY.contactPlane,
        contactPoint: bestY.contactPoint,
      });
    }

    // Anche se trasciniamo in XY, se il solido è vicinissimo alla sommità di un altro
    // o al piano PO (es. gap < 3mm residuo involontario da drag precedente),
    // eliminiamo automaticamente quel piccolo gap verticale!
    if (bestZ && bestZ.absDiff <= Math.min(4, tolerance * 0.5)) {
      finalPos.z = Math.round(bestZ.value);
      snappedAxes.z = true;
      activeSnaps.push({
        kind: bestZ.kind,
        axis: 'z',
        targetSolidId: bestZ.targetSolidId,
        targetSolidName: bestZ.targetSolidName,
        description: bestZ.description,
        distance: bestZ.absDiff,
        contactPlane: bestZ.contactPlane,
      });
    }
  } else {
    // Modalità drag 'Z' (Quota / Altezza):
    if (bestZ && bestZ.absDiff <= tolerance) {
      finalPos.z = Math.round(bestZ.value);
      snappedAxes.z = true;
      activeSnaps.push({
        kind: bestZ.kind,
        axis: 'z',
        targetSolidId: bestZ.targetSolidId,
        targetSolidName: bestZ.targetSolidName,
        description: bestZ.description,
        distance: bestZ.absDiff,
        guideLine: bestZ.guideLine,
        contactPlane: bestZ.contactPlane,
        contactPoint: bestZ.contactPoint,
      });
    }
  }

  // Rispetta i limiti fisici del triedro
  finalPos.x = Math.max(5, Math.min(triedroSize - 5, finalPos.x));
  finalPos.y = Math.max(5, Math.min(triedroSize - 5, finalPos.y));
  finalPos.z = Math.max(0, Math.min(triedroSize - 5, finalPos.z));

  return {
    snappedPosition: finalPos,
    snappedAxes,
    activeSnaps,
    isSnapped: activeSnaps.length > 0,
  };
}

/**
 * Sintetizzatore audio discreto e ultra-leggero via Web Audio API.
 * Fornisce un feedback sonoro tattile (pop morbido di 14ms) al momento dell'aggancio.
 */
let audioCtx: AudioContext | null = null;
let lastSoundTime = 0;

export function playTactileSnapFeedback(): void {
  try {
    const now = Date.now();
    // Throttle per evitare audio frenetico durante il trascinamento continuo
    if (now - lastSoundTime < 160) return;
    lastSoundTime = now;

    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();
    }

    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    // Frequenza che scivola da 560Hz a 840Hz: suono nitido, non invasivo
    osc.frequency.setValueAtTime(560, t);
    osc.frequency.exponentialRampToValueAtTime(840, t + 0.016);

    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(t);
    osc.stop(t + 0.026);
  } catch {
    // Non critico se l'audio è bloccato dal browser
  }
}
