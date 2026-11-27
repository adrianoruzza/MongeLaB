import { ProjectionPlaneId, Vec2, Vec3 } from '../types/geometry';

export interface PlaneProjectionBasis {
  plane: ProjectionPlaneId;
  titleIt: string;
  subtitleIt: string;
  observerDir: Vec3;
  projectPoint: (p: Vec3) => { u: number; v: number; depth: number };
  projectTo3DWall: (p: Vec3, triedroSize: number) => Vec3;
}

export const TRIEDRO_PLANES: Record<ProjectionPlaneId, PlaneProjectionBasis> = {
  PV: {
    plane: 'PV',
    titleIt: 'PV — Piano Verticale',
    subtitleIt: 'Vista Frontale (Prospetto)',
    observerDir: { x: 0, y: 1, z: 0 },
    projectPoint: (p: Vec3) => ({
      u: p.x,
      v: p.z,
      depth: p.y,
    }),
    projectTo3DWall: (p: Vec3) => ({
      x: p.x,
      y: 0.2,
      z: p.z,
    }),
  },
  PO: {
    plane: 'PO',
    titleIt: 'PO — Piano Orizzontale',
    subtitleIt: "Vista dall'Alto (Pianta)",
    observerDir: { x: 0, y: 0, z: 1 },
    projectPoint: (p: Vec3) => ({
      u: p.x,
      v: p.y,
      depth: p.z,
    }),
    projectTo3DWall: (p: Vec3) => ({
      x: p.x,
      y: p.y,
      z: 0.2,
    }),
  },
  PL: {
    plane: 'PL',
    titleIt: 'PL — Piano Laterale',
    subtitleIt: 'Vista Laterale Sinistra (Profilo)',
    observerDir: { x: -1, y: 0, z: 0 },
    projectPoint: (p: Vec3) => ({
      u: p.y,
      v: p.z,
      depth: -p.x,
    }),
    projectTo3DWall: (p: Vec3, triedroSize: number) => ({
      x: triedroSize - 0.2,
      y: p.y,
      z: p.z,
    }),
  },
};

export function planeUVToSheetXY(
  plane: ProjectionPlaneId,
  uv: Vec2,
  triedroSize: number
): Vec2 {
  switch (plane) {
    case 'PV':
      return {
        x: uv.x - triedroSize,
        y: uv.y,
      };
    case 'PO':
      return {
        x: uv.x - triedroSize,
        y: -uv.y,
      };
    case 'PL':
      return {
        x: uv.x,
        y: uv.y,
      };
  }
}
