export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number
];

export interface BoundingBox3D {
  min: Vec3;
  max: Vec3;
}

export type SolidCategory = 'prism' | 'pyramid' | 'rotation' | 'custom';

export type SolidSubtype =
  | 'prism_triangular'
  | 'prism_quadrangular'
  | 'prism_pentagonal'
  | 'prism_hexagonal'
  | 'prism_generic'
  | 'pyramid_triangular'
  | 'pyramid_quadrangular'
  | 'pyramid_pentagonal'
  | 'pyramid_hexagonal'
  | 'pyramid_generic'
  | 'cylinder'
  | 'cone'
  | 'custom_polyhedron';

export interface CustomMeshData {
  vertices: Vec3[];
  faces: number[][];
  selectedVertexIndex?: number | null;
}

export interface SolidParameters {
  sides: number;
  baseSide: number;
  baseWidth?: number;
  baseDepth?: number;
  useRectangularBase?: boolean;
  radius: number;
  height: number;
  apexOffsetX: number;
  apexOffsetY: number;
}

export interface SolidTransform {
  position: Vec3;
  rotation: Vec3;
}

export interface SolidInstance {
  id: string;
  name: string;
  category: SolidCategory;
  subtype: SolidSubtype;
  color: string;
  visible: boolean;
  params: SolidParameters;
  transform: SolidTransform;
  customMesh?: CustomMeshData;
  baseParams?: SolidParameters;
  baseCustomMesh?: CustomMeshData;
  uniformScale?: number;
}

export interface TriedroConfig {
  size: number;
  showPO: boolean;
  showPV: boolean;
  showPL: boolean;
  showGrid: boolean;
  showAxesLabels: boolean;
  show3DPlaneProjections: boolean;
  show3DProjectorRays: boolean;
  showDimensions?: boolean;
  dragMode: 'XY' | 'Z';
  enableMagneticSnap?: boolean;
  snapTolerance?: number;
  faceColorsMode?: boolean;
  solidsTransparency?: number; // 0 (completamente opaco, 0%) a 1 (completamente trasparente, 100%)
  // Personalizzazione vista 3D
  visualStyle?: SheetVisualStyle;
  planesColor?: string;
  gridColor?: string;
  projectorRaysColor?: string;
  backgroundColor?: string;
  groundLineColor?: string;
  groundLineWidth?: number;
}

export interface BRepFace {
  indices: number[];
  normal: Vec3;
  isCurved: boolean;
  groupId: string;
}

export interface BRepTriangle {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
  normal: Vec3;
  faceIndex: number;
  solidId: string;
}

export interface BRepEdge {
  v0: number;
  v1: number;
  faces: number[];
  kind: 'sharp' | 'smooth';
  curveGroupId?: string;
  isSectionCut?: boolean;
}

export interface LabeledVertex3D {
  label: string;
  position: Vec3;
  solidId: string;
  isApex?: boolean;
  isCenter?: boolean;
}

export interface SymmetryAxis3D {
  p0: Vec3;
  p1: Vec3;
  solidId: string;
}

export interface BRepMesh {
  solidId: string;
  solidName: string;
  color: string;
  vertices: Vec3[];
  faces: BRepFace[];
  triangles: BRepTriangle[];
  edges: BRepEdge[];
  labeledVertices: LabeledVertex3D[];
  symmetryAxis: SymmetryAxis3D;
  boundingBox: BoundingBox3D;
}

export type ProjectionPlaneId = 'PV' | 'PO' | 'PL';

export interface ProjectedPolyline2D {
  id: string;
  solidId: string;
  solidColor: string;
  plane: ProjectionPlaneId;
  points: Vec2[];
  visibility: 'visible' | 'hidden' | 'axis';
  isCurvedPath?: boolean;
  isSectionedPortion?: boolean;
  isSectionCut?: boolean;
}

export interface ProjectedVertexLabel2D {
  label: string;
  plane: ProjectionPlaneId;
  point: Vec2;
  worldPoint: Vec3;
  solidId: string;
  solidColor: string;
}

export interface ConstructionCorrespondence {
  vertexLabel: string;
  solidId: string;
  solidColor: string;
  worldPoint: Vec3;
  pv: Vec2;
  po: Vec2;
  pl: Vec2;
  isApex?: boolean;
}

export interface DimensionQuote2D {
  id: string;
  plane: ProjectionPlaneId;
  p0: Vec2;
  p1: Vec2;
  valueMm: number;
  label: string;
  offsetMm: number;
  orientation: 'horizontal' | 'vertical';
  solidColor: string;
}

export interface OrthographicProjectionResult {
  triedroSize: number;
  polylines: ProjectedPolyline2D[];
  vertexLabels: ProjectedVertexLabel2D[];
  correspondences: ConstructionCorrespondence[];
  dimensions: DimensionQuote2D[];
  projectedFaces?: ProjectedFace2D[];
  solidCount: number;
  computedAt: number;
  sectionResult?: SectionResult;
  trueSectionResult?: TrueSectionResult | null;
}

export type RibaltamentoMethod = 'compass' | 'mitre45';
export type SheetVisualStyle =
  | 'technical_section'
  | 'face_colors'
  | 'technical_bw'
  | 'standard'
  | 'blueprint'
  | 'didactic_color'
  | 'wireframe'
  | 'semi_transparent';
export type SheetFormat = 'A4_landscape' | 'A4_portrait' | 'A3_landscape' | 'square';

export interface TechnicalLineWeights {
  constructionLines: number; // mm (default 0.25)
  contourLines: number;      // mm (default 0.60)
  planeSeparationLines: number; // mm (default 0.50)
  groundLine: number;        // mm (default 0.50)
  sectionLine: number;       // mm (Contorni della sezione, default 0.75)
  sectionTraceLine?: number; // mm (Traccia del piano di sezione, default 0.65)
  hiddenLines?: number;      // mm (default 0.35)
}

export interface VertexLabelsTypographyConfig {
  fontSizeMm: number;        // mm (default 2.5)
  fontFamily: string;        // default '"Inter", sans-serif'
}

export interface ProjectedFace2D {
  id: string;
  solidId: string;
  solidColor: string;
  faceIndex: number;
  plane: ProjectionPlaneId;
  points: Vec2[];
  faceColor: string;
  depth?: number;
  isSection?: boolean;
  isCurved?: boolean;
}

export type SectionPlaneOrientation =
  | 'horizontal'
  | 'vertical_front'
  | 'vertical_profile'
  | 'inclined';

export type SectionViewMode = 'complete' | 'cut_away' | 'technical';

export interface SectionPlaneConfig {
  enabled: boolean;
  name: string;
  label: string; // e.g. "A - A"
  origin: Vec3;
  normal: Vec3;
  rotation: Vec3; // in degrees
  orientationPreset: SectionPlaneOrientation;
  viewMode: SectionViewMode;
  showPlaneHelper: boolean;
  showCutAwayPart: boolean;
  showSectionSurface: boolean;
  showHatching: boolean;
  hatchAngleDeg: number;
  hatchSpacingMm: number;
  hatchLineWidth?: number;
  flipCutSide: boolean;
  color: string;
  opacity: number;
  showPlaneIntersections?: boolean;
  showSectionConstructionLines?: boolean;
}

export interface SectionIntersectionPolygon {
  solidId: string;
  solidName: string;
  solidColor: string;
  vertices3D: Vec3[];
  triangles3D: { v0: Vec3; v1: Vec3; v2: Vec3; normal: Vec3 }[];
  hatchSegments3D: { p0: Vec3; p1: Vec3 }[];
  projectedPO: Vec2[];
  projectedPV: Vec2[];
  projectedPL: Vec2[];
  projectedHatchPO: { p0: Vec2; p1: Vec2 }[];
  projectedHatchPV: { p0: Vec2; p1: Vec2 }[];
  projectedHatchPL: { p0: Vec2; p1: Vec2 }[];
  areaMm2: number;
}

export const SECTION_GREEK_LETTERS = [
  'α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ',
  'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω',
] as const;

export interface SectionPlaneTrace2D {
  plane: ProjectionPlaneId;
  p0: Vec2;
  p1: Vec2;
  arrowDirection: Vec2;
  label: string;
  angleDeg: number;
}

export interface SectionPlane3DIntersectionLine {
  plane: ProjectionPlaneId; // 'PO' | 'PV' | 'PL'
  p0: Vec3; // Coordinate 3D Monge (mm)
  p1: Vec3; // Coordinate 3D Monge (mm)
  label: string; // 't′α', 't″α', 't‴α'
  angleDeg: number;
}

export interface ContinuousSectionTrace2D {
  pointsSheet: Vec2[]; // Punti concatenati nello spazio foglio (triedro coordinate)
  startPoint: Vec2;
  endPoint: Vec2;
  startNormal: Vec2;
  endNormal: Vec2;
  label: string;
}

export interface TrueSectionVertex {
  id: string;
  label: string; // e.g. "(1)", "(2)", "(A)", etc.
  point3D: Vec3;
  sheetMm: Vec2;
  triedroSheet: Vec2;
  axisProjectionSheetMm: Vec2;
  originalProjectionSheetMm: Vec2;
  distanceFromAxisMm: number;
}

export interface TrueSectionPolygon {
  solidId: string;
  solidName: string;
  solidColor: string;
  vertices: TrueSectionVertex[];
  hatchSegmentsSheetMm: { p0: Vec2; p1: Vec2 }[];
  areaMm2: number;
  perimeterMm: number;
  originalArea3DMm2: number;
  isCongruent: boolean;
  edgeLengthsMm: number[];
  originalEdgeLengths3DMm: number[];
  anglesDeg: number[];
  originalAngles3DDeg: number[];
}

export interface TrueSectionResult {
  hasTrueShape: boolean;
  polygons: TrueSectionPolygon[];
  totalAreaMm2: number;
  rebatedPlane: ProjectionPlaneId; // 'PV' | 'PO' | 'PL'
  axisLabel: string; // 't″α', 't′α', 't‴α'
  axisLineSheetMm: { p0: Vec2; p1: Vec2 };
  centerVAlphaSheetMm?: Vec2;
  rebatedTraceLineSheetMm?: { p0: Vec2; p1: Vec2; label: string };
  tracePOLineSheetMm?: { p0: Vec2; p1: Vec2; label: string };
  poToTraceLinesSheetMm?: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
  }[];
  rebatedExtensionLinesSheetMm?: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
  }[];
  pvExtensionLinesSheetMm?: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
  }[];
  recallLinesSheetMm: {
    from: Vec2;
    to: Vec2;
    vertexLabel: string;
    distanceMm: number;
  }[];
  rotationArcsSheetMm: {
    center: Vec2;
    radius: number;
    startAngleRad: number;
    endAngleRad: number;
    counterClockwise?: boolean;
    pathD?: string;
  }[];
  boundsSheetMm: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    centerX: number;
    centerY: number;
    width: number;
    height: number;
  };
  rebatedSideSign: 1 | -1;
  maxEdgeError: number;
  maxAngleError: number;
}

export interface SectionResult {
  hasIntersection: boolean;
  sections: SectionIntersectionPolygon[];
  totalAreaMm2: number;
  traces: SectionPlaneTrace2D[];
  continuousTrace?: ContinuousSectionTrace2D | null;
  intersections3D?: SectionPlane3DIntersectionLine[];
  sectionCorrespondences?: ConstructionCorrespondence[];
  planeOrigin: Vec3;
  planeNormal: Vec3;
  config?: SectionPlaneConfig;
  trueSectionResult?: TrueSectionResult | null;
}

export interface SheetFormatSpec {
  id: SheetFormat;
  name: string;
  widthMm: number;
  heightMm: number;
  marginMm: number;
  cartiglioHeightMm: number;
  originX: number;
  originY: number;
  quadrantSpanMm: number;
  standardIso: string;
}

export function getSheetFormatSpec(format: SheetFormat): SheetFormatSpec {
  switch (format) {
    case 'A4_landscape':
      return {
        id: 'A4_landscape',
        name: 'A4 Orizzontale',
        widthMm: 297,
        heightMm: 210,
        marginMm: 10,
        cartiglioHeightMm: 9.5,
        originX: 148.5,
        originY: 99,
        quadrantSpanMm: 86,
        standardIso: 'UNI EN ISO 5457 (297 × 210 mm)',
      };
    case 'A4_portrait':
      return {
        id: 'A4_portrait',
        name: 'A4 Verticale',
        widthMm: 210,
        heightMm: 297,
        marginMm: 10,
        cartiglioHeightMm: 9.5,
        originX: 105,
        originY: 142,
        quadrantSpanMm: 92,
        standardIso: 'UNI EN ISO 5457 (210 × 297 mm)',
      };
    case 'A3_landscape':
      return {
        id: 'A3_landscape',
        name: 'A3 Orizzontale',
        widthMm: 420,
        heightMm: 297,
        marginMm: 10,
        cartiglioHeightMm: 9.5,
        originX: 210,
        originY: 141,
        quadrantSpanMm: 126,
        standardIso: 'UNI EN ISO 5457 (420 × 297 mm)',
      };
    case 'square':
    default:
      return {
        id: 'square',
        name: 'Formato Libero',
        widthMm: 400,
        heightMm: 400,
        marginMm: 15,
        cartiglioHeightMm: 9.5,
        originX: 200,
        originY: 193,
        quadrantSpanMm: 160,
        standardIso: 'Triedro Libero (400 × 400 mm)',
      };
  }
}

export type CartiglioPosition = 'bottom' | 'top' | 'bottom_right';

export interface CartiglioElementsConfig {
  showTitleBlockProject: boolean;
  showTitleBlockAuthor: boolean;
  showTitleBlockScale: boolean;
  showTitleBlockLegend: boolean;
}

export interface CartiglioLabelsConfig {
  titleLabel: string;
  authorLabel: string;
  scaleLabel: string;
  legendLabel: string;
}

export interface ProjectionRenderSettings {
  showHiddenLines: boolean;
  showConstructionLines: boolean;
  showSymmetryAxes: boolean;
  showVertexLabels: boolean;
  showDimensions: boolean;
  showTitleBlock: boolean;
  showGrid2D: boolean;
  showCompassArcs?: boolean;
  showLine45?: boolean;
  ribaltamentoMethod: RibaltamentoMethod;
  visualStyle: SheetVisualStyle;
  faceColorsMode?: boolean;
  sheetTitle: string;
  studentName: string;
  className: string;
  scaleLabel: string;
  sheetFormat: SheetFormat;
  fontSizeScale: number;
  cartiglioPosition: CartiglioPosition;
  cartiglioScale: number;
  cartiglioElements: CartiglioElementsConfig;
  cartiglioLabels: CartiglioLabelsConfig;
  showSectionContours?: boolean;
  showSectionTraces?: boolean;
  showSectionConstructionLines?: boolean;
  showSectionedPart?: boolean;
  showTrueSectionShape?: boolean;
  trueSectionRebateDirection?: 'auto' | 'positive' | 'negative';
  lineWeights?: TechnicalLineWeights;
  vertexTypography?: VertexLabelsTypographyConfig;
  hatchLineWidth?: number;
  show3DCompositionPreview?: boolean;
  preview3DBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  manualVertexLabelOffsets?: Record<string, { dx: number; dy: number }>;
  drawingViewTransform?: DrawingViewTransform;
}

export interface DrawingViewTransform {
  zoom: number; // Fattore di scala del disegno dentro la squadratura (1.0 = standard)
  panX: number; // Spostamento orizzontale in millimetri
  panY: number; // Spostamento verticale in millimetri
}

export interface ScenePreset {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  difficulty: 'Base' | 'Intermedio' | 'Avanzato';
  solids: SolidInstance[];
}
