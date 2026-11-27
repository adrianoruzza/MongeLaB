import {
  SolidInstance,
  SectionPlaneConfig,
  ProjectionRenderSettings,
} from '../src/types/geometry';
import { computeSolidSections, computeSectionPlaneNormal } from '../src/engine/sectionEngine';
import { generateOrthographicProjection } from '../src/engine/projectionEngine';
import { computeTrueSectionShape, SquadraturaSheetBounds } from '../src/engine/trueSectionEngine';

console.log('===============================================================');
console.log('MongeLab — VERIFICA GEOMETRICA OBBLIGATORIA VERA FORMA SEZIONE');
console.log('===============================================================\n');

const triedroSize = 200;
const defaultBounds: SquadraturaSheetBounds = {
  frameX: 10,
  frameY: 10,
  frameWidth: 277,
  frameHeight: 190,
  originX: 148.5,
  originY: 99,
  quadrantSpanMm: 86,
  triedroSize,
};

const defaultSettings: ProjectionRenderSettings = {
  showHiddenLines: true,
  showConstructionLines: true,
  showSymmetryAxes: true,
  showVertexLabels: true,
  showDimensions: false,
  showTitleBlock: true,
  showGrid2D: false,
  showTrueSectionShape: true,
  ribaltamentoMethod: 'compass',
  visualStyle: 'standard',
  sheetTitle: 'Test Geometria Descrittiva',
  studentName: 'Studente',
  className: '3A',
  scaleLabel: '1:1',
  sheetFormat: 'A4_landscape',
  fontSizeScale: 1,
  cartiglioPosition: 'bottom',
  cartiglioScale: 1,
  cartiglioElements: {
    showTitleBlockProject: true,
    showTitleBlockAuthor: true,
    showTitleBlockScale: true,
    showTitleBlockLegend: true,
  },
  cartiglioLabels: {
    titleLabel: 'Proiezioni',
    authorLabel: 'Autore',
    scaleLabel: 'Scala',
    legendLabel: 'Legenda',
  },
};

function runTest(
  testNumber: number,
  title: string,
  solids: SolidInstance[],
  secRotation: { x: number; y: number; z: number },
  secOrigin: { x: number; y: number; z: number }
) {
  console.log(`---------------------------------------------------------------`);
  console.log(`TEST ${testNumber}: ${title}`);
  console.log(`---------------------------------------------------------------`);

  const normal = computeSectionPlaneNormal('inclined', secRotation, false);
  const sectionConfig: SectionPlaneConfig = {
    enabled: true,
    name: 'Sezione Test',
    label: 'α',
    origin: secOrigin,
    normal,
    rotation: secRotation,
    orientationPreset: 'inclined',
    viewMode: 'technical',
    showPlaneHelper: true,
    showCutAwayPart: false,
    showSectionSurface: true,
    showHatching: true,
    hatchAngleDeg: 45,
    hatchSpacingMm: 3,
    flipCutSide: false,
    color: '#F43F5E',
    opacity: 0.8,
  };

  const projection = generateOrthographicProjection(solids, triedroSize, sectionConfig);
  const trueSection = computeTrueSectionShape(projection, defaultBounds, defaultSettings, solids);

  if (!trueSection || !trueSection.hasTrueShape || trueSection.polygons.length === 0) {
    console.error(`❌ FALLITO: Nessuna vera forma generata!`);
    process.exit(1);
  }

  console.log(`Piano di ribaltamento identificato: ${trueSection.rebatedPlane} (asse: ${trueSection.axisLabel})`);
  console.log(`Poligoni di sezione generati: ${trueSection.polygons.length}`);

  if (trueSection.rebatedPlane === 'PV') {
    console.log(`Costruzione descrittiva nel PV attiva:`);
    console.log(`- Linee da PO a t'α: ${trueSection.poToTraceLinesSheetMm?.length ?? 0}`);
    console.log(`- Archi di compasso: ${trueSection.rotationArcsSheetMm?.length ?? 0}`);
    console.log(`- Rette parallele a t"α da traccia ribaltata: ${trueSection.rebatedExtensionLinesSheetMm?.length ?? 0}`);
    console.log(`- Rette perpendicolari da PV: ${trueSection.pvExtensionLinesSheetMm?.length ?? 0}`);
  }

  for (let pIdx = 0; pIdx < trueSection.polygons.length; pIdx++) {
    const poly = trueSection.polygons[pIdx];
    console.log(`\nPoligono ${pIdx + 1} (${poly.solidName}):`);
    console.log(`- Numero vertici: ${poly.vertices.length}`);
    console.log(`- Area 3D nello spazio: ${poly.originalArea3DMm2.toFixed(3)} mm²`);
    console.log(`- Area 2D ribaltata:    ${poly.areaMm2.toFixed(3)} mm²`);
    const areaDiff = Math.abs(poly.originalArea3DMm2 - poly.areaMm2);
    console.log(`  -> Differenza Area:   ${areaDiff.toFixed(6)} mm² (tolleranza < 0.1)`);

    console.log(`\nConfronto lunghezze dei lati:`);
    let maxLenDiff = 0;
    for (let i = 0; i < poly.edgeLengthsMm.length; i++) {
      const l3D = poly.originalEdgeLengths3DMm[i];
      const l2D = poly.edgeLengthsMm[i];
      const diff = Math.abs(l3D - l2D);
      if (diff > maxLenDiff) maxLenDiff = diff;
      console.log(`  Lato ${i + 1}: 3D = ${l3D.toFixed(3)} mm | 2D ribaltato = ${l2D.toFixed(3)} mm | delta = ${diff.toFixed(6)} mm`);
    }

    console.log(`\nConfronto angoli interni tra i lati:`);
    let maxAngDiff = 0;
    for (let i = 0; i < poly.anglesDeg.length; i++) {
      const a3D = poly.originalAngles3DDeg[i];
      const a2D = poly.anglesDeg[i];
      const diff = Math.abs(a3D - a2D);
      if (diff > maxAngDiff) maxAngDiff = diff;
      console.log(`  Angolo ${i + 1}: 3D = ${a3D.toFixed(2)}° | 2D ribaltato = ${a2D.toFixed(2)}° | delta = ${diff.toFixed(4)}°`);
    }

    if (maxLenDiff > 0.1 || areaDiff > 0.1 || maxAngDiff > 0.2) {
      console.error(`❌ FALLITO: Tolleranza geometrica superata!`);
      process.exit(1);
    } else {
      console.log(`\n✅ CONGRUENZA ISOMETRICA CERTIFICATA (Errore massimo lati: ${maxLenDiff.toFixed(6)} mm)`);
    }
  }
}

// 1. Prisma a base triangolare con piano standard 30° (perp. a PV, inclinato 30° su PO)
const prismTriangular: SolidInstance = {
  id: 'solid_prism_tri',
  name: 'Prisma Base Triangolare',
  category: 'prism',
  subtype: 'prism_triangular',
  color: '#3B82F6',
  visible: true,
  params: {
    sides: 3,
    baseSide: 45,
    radius: 30,
    height: 70,
    apexOffsetX: 0,
    apexOffsetY: 0,
  },
  transform: {
    position: { x: 90, y: 90, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};
runTest(1, 'Prisma a base triangolare con piano standard 30° perp. a PV (X=0°, Y=-30°)', [prismTriangular], { x: 0, y: -30, z: 0 }, { x: 90, y: 90, z: 35 });

// 2. Prisma a base quadrangolare con sezione obliqua (rotazione combinata X=25°, Y=15°)
const prismQuadrangular: SolidInstance = {
  id: 'solid_prism_quad',
  name: 'Prisma Base Quadrata',
  category: 'prism',
  subtype: 'prism_quadrangular',
  color: '#10B981',
  visible: true,
  params: {
    sides: 4,
    baseSide: 40,
    radius: 30,
    height: 80,
    apexOffsetX: 0,
    apexOffsetY: 0,
  },
  transform: {
    position: { x: 100, y: 100, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};
runTest(2, 'Prisma a base quadrangolare con sezione obliqua (X=25°, Y=15°)', [prismQuadrangular], { x: 25, y: 15, z: 0 }, { x: 100, y: 100, z: 40 });

// 3. Prisma a base esagonale con piano standard 30° perp. a PV
const prismHexagonal: SolidInstance = {
  id: 'solid_prism_hex',
  name: 'Prisma Base Esagonale',
  category: 'prism',
  subtype: 'prism_hexagonal',
  color: '#8B5CF6',
  visible: true,
  params: {
    sides: 6,
    baseSide: 30,
    radius: 30,
    height: 75,
    apexOffsetX: 0,
    apexOffsetY: 0,
  },
  transform: {
    position: { x: 95, y: 95, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};
runTest(3, 'Prisma a base esagonale con piano standard 30° perp. a PV (X=0°, Y=-30°)', [prismHexagonal], { x: 0, y: -30, z: 0 }, { x: 95, y: 95, z: 38 });

// 4. Piramide sezionata con un piano standard 30° perp. a PV
const pyramid: SolidInstance = {
  id: 'solid_pyramid_quad',
  name: 'Piramide Base Quadrangolare',
  category: 'pyramid',
  subtype: 'pyramid_quadrangular',
  color: '#F59E0B',
  visible: true,
  params: {
    sides: 4,
    baseSide: 45,
    radius: 32,
    height: 80,
    apexOffsetX: 0,
    apexOffsetY: 0,
  },
  transform: {
    position: { x: 100, y: 100, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};
runTest(4, 'Piramide a base quadrangolare con piano standard 30° perp. a PV (X=0°, Y=-30°)', [pyramid], { x: 0, y: -30, z: 0 }, { x: 100, y: 100, z: 35 });

// 5. Sezione che attraversa 5 facce
const prismMultiFace: SolidInstance = {
  id: 'solid_prism_multi',
  name: 'Prisma Rettangolare Multi-Faccia',
  category: 'prism',
  subtype: 'prism_quadrangular',
  color: '#EC4899',
  visible: true,
  params: {
    sides: 4,
    baseSide: 50,
    baseWidth: 50,
    baseDepth: 35,
    useRectangularBase: true,
    radius: 35,
    height: 65,
    apexOffsetX: 0,
    apexOffsetY: 0,
  },
  transform: {
    position: { x: 95, y: 95, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  },
};
runTest(5, 'Sezione che attraversa 5 facce (base superiore, facce laterali e base inferiore)', [prismMultiFace], { x: 0, y: -30, z: 0 }, { x: 95, y: 95, z: 32 });

console.log('\n===============================================================');
console.log('TUTTI I 5 TEST DI VERIFICA GEOMETRICA SONO STATI SUPERATI CON SUCCESSO!');
console.log('Congruenza tridimensionale verificata al 100% (lunghezze, angoli e aree).');
console.log('===============================================================\n');
