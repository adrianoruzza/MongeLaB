import { SolidInstance, Vec3 } from '../types/geometry';
import { buildSolidBRep } from './solidsGeometry';
import { computeBoundingBox } from './transforms3d';

export interface ContactRelation {
  supporterId: string;
  supportedId: string;
  direction: '+Z' | '-Z' | '+X' | '-X' | '+Y' | '-Y';
  offset: number; // initial distance along the normal (should be ~0)
}

const CONTACT_TOLERANCE = 2.0; // mm
const OVERLAP_TOLERANCE = 1.0; // mm

/**
 * Rileva le relazioni di contatto geometrico tra tutti i solidi presenti nella scena.
 * Identifica in particolare quali solidi sostengono altri solidi (ad es. B è appoggiato sopra A).
 */
export function detectAllContacts(solids: SolidInstance[]): ContactRelation[] {
  const visibleSolids = solids.filter((s) => s.visible);
  const breps = visibleSolids.map((s, idx) => ({
    solid: s,
    brep: buildSolidBRep(s, idx),
    box: computeBoundingBox(buildSolidBRep(s, idx).vertices),
  }));

  const relations: ContactRelation[] = [];

  for (let i = 0; i < breps.length; i++) {
    const a = breps[i];
    for (let j = 0; j < breps.length; j++) {
      if (i === j) continue;
      const b = breps[j];

      // 1. Contatto di appoggio verticale (+Z): B è appoggiato SOPRA A
      const zGap = b.box.min.z - a.box.max.z;
      if (Math.abs(zGap) <= CONTACT_TOLERANCE) {
        // Verifica sovrapposizione orizzontale (X e Y)
        const overlapX = Math.min(a.box.max.x, b.box.max.x) - Math.max(a.box.min.x, b.box.min.x);
        const overlapY = Math.min(a.box.max.y, b.box.max.y) - Math.max(a.box.min.y, b.box.min.y);

        if (overlapX >= OVERLAP_TOLERANCE && overlapY >= OVERLAP_TOLERANCE) {
          relations.push({
            supporterId: a.solid.id,
            supportedId: b.solid.id,
            direction: '+Z',
            offset: zGap,
          });
          continue; // trovato contatto principale
        }
      }

      // 2. Contatto laterale +X: B è a contatto con il lato destro di A
      const xGap = b.box.min.x - a.box.max.x;
      if (Math.abs(xGap) <= CONTACT_TOLERANCE) {
        const overlapY = Math.min(a.box.max.y, b.box.max.y) - Math.max(a.box.min.y, b.box.min.y);
        const overlapZ = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
        if (overlapY >= OVERLAP_TOLERANCE && overlapZ >= OVERLAP_TOLERANCE) {
          relations.push({
            supporterId: a.solid.id,
            supportedId: b.solid.id,
            direction: '+X',
            offset: xGap,
          });
          continue;
        }
      }

      // 3. Contatto laterale -X: B è a contatto con il lato sinistro di A
      const xGapNeg = a.box.min.x - b.box.max.x;
      if (Math.abs(xGapNeg) <= CONTACT_TOLERANCE) {
        const overlapY = Math.min(a.box.max.y, b.box.max.y) - Math.max(a.box.min.y, b.box.min.y);
        const overlapZ = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
        if (overlapY >= OVERLAP_TOLERANCE && overlapZ >= OVERLAP_TOLERANCE) {
          relations.push({
            supporterId: a.solid.id,
            supportedId: b.solid.id,
            direction: '-X',
            offset: xGapNeg,
          });
          continue;
        }
      }

      // 4. Contatto laterale +Y: B è a contatto con il lato anteriore di A
      const yGap = b.box.min.y - a.box.max.y;
      if (Math.abs(yGap) <= CONTACT_TOLERANCE) {
        const overlapX = Math.min(a.box.max.x, b.box.max.x) - Math.max(a.box.min.x, b.box.min.x);
        const overlapZ = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
        if (overlapX >= OVERLAP_TOLERANCE && overlapZ >= OVERLAP_TOLERANCE) {
          relations.push({
            supporterId: a.solid.id,
            supportedId: b.solid.id,
            direction: '+Y',
            offset: yGap,
          });
          continue;
        }
      }

      // 5. Contatto laterale -Y: B è a contatto con il lato posteriore di A
      const yGapNeg = a.box.min.y - b.box.max.y;
      if (Math.abs(yGapNeg) <= CONTACT_TOLERANCE) {
        const overlapX = Math.min(a.box.max.x, b.box.max.x) - Math.max(a.box.min.x, b.box.min.x);
        const overlapZ = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
        if (overlapX >= OVERLAP_TOLERANCE && overlapZ >= OVERLAP_TOLERANCE) {
          relations.push({
            supporterId: a.solid.id,
            supportedId: b.solid.id,
            direction: '-Y',
            offset: yGapNeg,
          });
          continue;
        }
      }
    }
  }

  return relations;
}

/**
 * Applica la scalatura al solido target e propaga automaticamente lo spostamento
 * a tutti i solidi appoggiati (diretti e indiretti in catena).
 */
export function applyScaleWithContactAdjustment(
  solids: SolidInstance[],
  targetSolidId: string,
  newTargetSolid: SolidInstance
): SolidInstance[] {
  const targetIdx = solids.findIndex((s) => s.id === targetSolidId);
  if (targetIdx === -1) return solids;

  const oldTarget = solids[targetIdx];

  // 1. Rileva tutte le relazioni di contatto prima della modifica
  const initialContacts = detectAllContacts(solids);

  // 2. Calcola i bounding box prima e dopo la scalatura del solido target
  const oldTargetMesh = buildSolidBRep(oldTarget, targetIdx);
  const oldBox = computeBoundingBox(oldTargetMesh.vertices);

  const newTargetMesh = buildSolidBRep(newTargetSolid, targetIdx);
  const newBox = computeBoundingBox(newTargetMesh.vertices);

  // Calcolo delle variazioni dimensionali delle superfici di appoggio
  const deltaTopZ = newBox.max.z - oldBox.max.z;
  const deltaBottomZ = newBox.min.z - oldBox.min.z;
  const deltaRightX = newBox.max.x - oldBox.max.x;
  const deltaLeftX = newBox.min.x - oldBox.min.x;
  const deltaFrontY = newBox.max.y - oldBox.max.y;
  const deltaBackY = newBox.min.y - oldBox.min.y;

  // 3. Mappa degli spostamenti da applicare a ciascun solido
  const displacements = new Map<string, Vec3>();
  displacements.set(targetSolidId, { x: 0, y: 0, z: 0 });

  // 4. Propagazione breadth-first (BFS) lungo la catena di contatti
  const queue: { id: string; delta: Vec3 }[] = [];

  // Trova tutti i solidi direttamente appoggiati sul solido target
  for (const rel of initialContacts) {
    if (rel.supporterId === targetSolidId) {
      let delta: Vec3 = { x: 0, y: 0, z: 0 };
      if (rel.direction === '+Z') {
        delta = { x: 0, y: 0, z: deltaTopZ };
      } else if (rel.direction === '-Z') {
        delta = { x: 0, y: 0, z: deltaBottomZ };
      } else if (rel.direction === '+X') {
        delta = { x: deltaRightX, y: 0, z: 0 };
      } else if (rel.direction === '-X') {
        delta = { x: deltaLeftX, y: 0, z: 0 };
      } else if (rel.direction === '+Y') {
        delta = { x: 0, y: deltaFrontY, z: 0 };
      } else if (rel.direction === '-Y') {
        delta = { x: 0, y: deltaBackY, z: 0 };
      }

      if (delta.x !== 0 || delta.y !== 0 || delta.z !== 0) {
        displacements.set(rel.supportedId, delta);
        queue.push({ id: rel.supportedId, delta });
      }
    }
  }

  // Propagazione a catena (A sostiene B, B sostiene C, C sostiene D...)
  const visited = new Set<string>([targetSolidId]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    visited.add(current.id);

    for (const rel of initialContacts) {
      if (rel.supporterId === current.id && !visited.has(rel.supportedId)) {
        // Il solido supportato eredita lo stesso spostamento del solido di sostegno
        displacements.set(rel.supportedId, { ...current.delta });
        queue.push({ id: rel.supportedId, delta: current.delta });
      }
    }
  }

  // 5. Costruzione della nuova lista di solidi
  return solids.map((s) => {
    if (s.id === targetSolidId) {
      return newTargetSolid;
    }

    const disp = displacements.get(s.id);
    if (!disp || (disp.x === 0 && disp.y === 0 && disp.z === 0)) {
      return s; // nessun contatto, posizione e geometria invariate
    }

    // Traslazione deterministica del solido appoggiato
    return {
      ...s,
      transform: {
        ...s.transform,
        position: {
          x: Math.round(s.transform.position.x + disp.x),
          y: Math.round(s.transform.position.y + disp.y),
          z: Math.max(0, Math.round(s.transform.position.z + disp.z)),
        },
      },
    };
  });
}
