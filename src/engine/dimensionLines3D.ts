import * as THREE from 'three';
import { SolidInstance, Vec3 } from '../types/geometry';
import { composeSolidMatrix, transformPoint } from './transforms3d';
import { buildSolidBRep } from './solidsGeometry';

function toThreeVec(p: Vec3): THREE.Vector3 {
  return new THREE.Vector3(p.x, p.z, p.y);
}

/**
 * Crea uno sprite testuale con sfondo arrotondato per l'etichetta di quota 3D.
 */
function createDimensionSprite(
  label: string,
  valueText: string,
  accentColor: string
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fontSize = 28;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

  const fullText = `${label}: ${valueText}`;
  const metrics = ctx.measureText(fullText);
  const padX = 16;
  const padY = 8;
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontSize + padY * 2);

  const r = 8;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(canvas.width - r, 0);
  ctx.quadraticCurveTo(canvas.width, 0, canvas.width, r);
  ctx.lineTo(canvas.width, canvas.height - r);
  ctx.quadraticCurveTo(canvas.width, canvas.height, canvas.width - r, canvas.height);
  ctx.lineTo(r, canvas.height);
  ctx.quadraticCurveTo(0, canvas.height, 0, canvas.height - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = accentColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const labelWithColon = `${label}: `;
  const labelWidth = ctx.measureText(labelWithColon).width;
  ctx.fillText(labelWithColon, padX, canvas.height / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.fillText(valueText, padX + labelWidth, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  const aspect = canvas.width / canvas.height;
  const scaleH = 9;
  sprite.scale.set(scaleH * aspect, scaleH, 1);
  sprite.renderOrder = 999;
  return sprite;
}

/**
 * Costruisce il gruppo Three.js contenente linee di quota, testimoni di estensione
 * e sprite delle etichette per Lunghezza, Larghezza e Altezza del solido selezionato.
 */
export function build3DSolidDimensions(solid: SolidInstance): THREE.Group {
  const group = new THREE.Group();
  group.name = 'solid_3d_dimensions';

  // 1. Calcolo del bounding box locale intrinseco (indipendente dalla rotazione e traslazione)
  const localSolid: SolidInstance = {
    ...solid,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
  };
  const localBRep = buildSolidBRep(localSolid);
  const bb = localBRep.boundingBox;
  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;

  const L = Math.max(1, maxX - minX);
  const W = Math.max(1, maxY - minY);
  const H = Math.max(1, maxZ - minZ);

  const worldMatrix = composeSolidMatrix(solid.transform);

  // Helper per convertire un punto locale Monge in coordinate Three.js nello spazio mondo
  const toWorldThree = (pLocal: Vec3): THREE.Vector3 => {
    const pWorld = transformPoint(pLocal, worldMatrix);
    return toThreeVec(pWorld);
  };

  // Parametri di quotatura tecnica
  const offsetD = 14; // Distanza della linea di quota dal solido (mm)
  const ext = 3.5;    // Prolungamento dei testimoni oltre la linea di quota (mm)
  const gap = 1.5;    // Distacco iniziale dei testimoni dal solido (mm)
  const tick = 2.2;   // Lunghezza dei tratti terminali obliqui (mm)

  // ==========================================
  // 1. QUOTA LUNGHEZZA (Asse X locale)
  // ==========================================
  const colX = '#F59E0B'; // Ambra caldo
  const xPts: THREE.Vector3[] = [];

  // Linea di quota principale parallela a X (sul fronte +Y)
  const qx0 = { x: minX, y: maxY + offsetD, z: minZ };
  const qx1 = { x: maxX, y: maxY + offsetD, z: minZ };
  xPts.push(toWorldThree(qx0), toWorldThree(qx1));

  // Testimoni di estensione
  const tx0_start = { x: minX, y: maxY + gap, z: minZ };
  const tx0_end = { x: minX, y: maxY + offsetD + ext, z: minZ };
  const tx1_start = { x: maxX, y: maxY + gap, z: minZ };
  const tx1_end = { x: maxX, y: maxY + offsetD + ext, z: minZ };
  xPts.push(toWorldThree(tx0_start), toWorldThree(tx0_end));
  xPts.push(toWorldThree(tx1_start), toWorldThree(tx1_end));

  // Tratti terminali a 45°
  xPts.push(
    toWorldThree({ x: minX - tick, y: maxY + offsetD - tick, z: minZ }),
    toWorldThree({ x: minX + tick, y: maxY + offsetD + tick, z: minZ })
  );
  xPts.push(
    toWorldThree({ x: maxX - tick, y: maxY + offsetD - tick, z: minZ }),
    toWorldThree({ x: maxX + tick, y: maxY + offsetD + tick, z: minZ })
  );

  const geomX = new THREE.BufferGeometry().setFromPoints(xPts);
  const matX = new THREE.LineBasicMaterial({ color: colX, linewidth: 2, depthTest: false });
  const linesX = new THREE.LineSegments(geomX, matX);
  linesX.renderOrder = 998;
  group.add(linesX);

  const spriteX = createDimensionSprite('Lunghezza', `${Math.round(L)} mm`, colX);
  spriteX.position.copy(toWorldThree({ x: (minX + maxX) / 2, y: maxY + offsetD + 4.5, z: minZ }));
  group.add(spriteX);

  // ==========================================
  // 2. QUOTA LARGHEZZA (Asse Y locale / Profondità)
  // ==========================================
  const colY = '#10B981'; // Verde smeraldo
  const yPts: THREE.Vector3[] = [];

  // Linea di quota principale parallela a Y (sul fianco destro +X)
  const qy0 = { x: maxX + offsetD, y: minY, z: minZ };
  const qy1 = { x: maxX + offsetD, y: maxY, z: minZ };
  yPts.push(toWorldThree(qy0), toWorldThree(qy1));

  // Testimoni di estensione
  const ty0_start = { x: maxX + gap, y: minY, z: minZ };
  const ty0_end = { x: maxX + offsetD + ext, y: minY, z: minZ };
  const ty1_start = { x: maxX + gap, y: maxY, z: minZ };
  const ty1_end = { x: maxX + offsetD + ext, y: maxY, z: minZ };
  yPts.push(toWorldThree(ty0_start), toWorldThree(ty0_end));
  yPts.push(toWorldThree(ty1_start), toWorldThree(ty1_end));

  // Tratti terminali a 45°
  yPts.push(
    toWorldThree({ x: maxX + offsetD - tick, y: minY - tick, z: minZ }),
    toWorldThree({ x: maxX + offsetD + tick, y: minY + tick, z: minZ })
  );
  yPts.push(
    toWorldThree({ x: maxX + offsetD - tick, y: maxY - tick, z: minZ }),
    toWorldThree({ x: maxX + offsetD + tick, y: maxY + tick, z: minZ })
  );

  const geomY = new THREE.BufferGeometry().setFromPoints(yPts);
  const matY = new THREE.LineBasicMaterial({ color: colY, linewidth: 2, depthTest: false });
  const linesY = new THREE.LineSegments(geomY, matY);
  linesY.renderOrder = 998;
  group.add(linesY);

  const spriteY = createDimensionSprite('Larghezza', `${Math.round(W)} mm`, colY);
  spriteY.position.copy(toWorldThree({ x: maxX + offsetD + 4.5, y: (minY + maxY) / 2, z: minZ }));
  group.add(spriteY);

  // ==========================================
  // 3. QUOTA ALTEZZA (Asse Z locale / Quota)
  // ==========================================
  const colZ = '#38BDF8'; // Ciano / Azzurro
  const zPts: THREE.Vector3[] = [];

  // Linea di quota principale parallela a Z (sul fianco sinistro -X, in quota)
  const qz0 = { x: minX - offsetD, y: maxY, z: minZ };
  const qz1 = { x: minX - offsetD, y: maxY, z: maxZ };
  zPts.push(toWorldThree(qz0), toWorldThree(qz1));

  // Testimoni di estensione
  const tz0_start = { x: minX - gap, y: maxY, z: minZ };
  const tz0_end = { x: minX - offsetD - ext, y: maxY, z: minZ };
  const tz1_start = { x: minX - gap, y: maxY, z: maxZ };
  const tz1_end = { x: minX - offsetD - ext, y: maxY, z: maxZ };
  zPts.push(toWorldThree(tz0_start), toWorldThree(tz0_end));
  zPts.push(toWorldThree(tz1_start), toWorldThree(tz1_end));

  // Tratti terminali a 45°
  zPts.push(
    toWorldThree({ x: minX - offsetD - tick, y: maxY, z: minZ - tick }),
    toWorldThree({ x: minX - offsetD + tick, y: maxY, z: minZ + tick })
  );
  zPts.push(
    toWorldThree({ x: minX - offsetD - tick, y: maxY, z: maxZ - tick }),
    toWorldThree({ x: minX - offsetD + tick, y: maxY, z: maxZ + tick })
  );

  const geomZ = new THREE.BufferGeometry().setFromPoints(zPts);
  const matZ = new THREE.LineBasicMaterial({ color: colZ, linewidth: 2, depthTest: false });
  const linesZ = new THREE.LineSegments(geomZ, matZ);
  linesZ.renderOrder = 998;
  group.add(linesZ);

  const spriteZ = createDimensionSprite('Altezza', `${Math.round(H)} mm`, colZ);
  spriteZ.position.copy(toWorldThree({ x: minX - offsetD - 4.5, y: maxY, z: (minZ + maxZ) / 2 }));
  group.add(spriteZ);

  return group;
}
