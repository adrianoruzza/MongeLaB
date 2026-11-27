export type ExamLayoutMode = 'single' | 'double';

export interface ExamWorksheetConfig {
  isActive: boolean;

  // A. Dati identificativi della traccia
  title: string;
  studentName: string;
  className: string;
  date: string; // Data formattata (precompilata con la data corrente)

  // Impaginazione della tavola
  layoutMode: ExamLayoutMode; // 'single' = 1 traccia intera, 'double' = 2 tracce identiche su A4

  // B. Visibilità viste e piani di proiezione
  show3DView: boolean;
  showPO: boolean;
  showPV: boolean;
  showPL: boolean;

  // Visibilità elementi grafici
  showVisibleEdges: boolean;
  showHiddenLines: boolean;
  showConstructionLines: boolean;
  showVertices: boolean;
  showVertexLabels: boolean;
  showSymmetryAxes: boolean;
  showSectionTraces: boolean;
  showSectionContours: boolean;
  showDimensions: boolean;
  showCompassArcs: boolean;
  showLine45: boolean;

  // C. Stato persistente finestra 3D nella scheda Verifica (posizione, dimensione, orientamento)
  view3DBoxSingle?: {
    relX: number;
    relY: number;
    width: number;
    height: number;
  };
  view3DBoxDouble?: {
    relX: number;
    relY: number;
    width: number;
    height: number;
  };
  view3DRotation?: {
    azimuthDeg: number;
    elevationDeg: number;
    zoom?: number;
    panX?: number;
    panY?: number;
  };

  // D. Altezza manuale del box "Titolo della traccia"
  titleBoxHeight?: number;
}

export function getDefaultExamWorksheetConfig(initialTitle?: string): ExamWorksheetConfig {
  return {
    isActive: false,
    title: initialTitle?.trim() || 'Proiezioni ortogonali nel triedro di Monge',
    studentName: '',
    className: '',
    date: '',
    layoutMode: 'single',
    show3DView: false,
    showPO: true,
    showPV: true,
    showPL: true,
    showVisibleEdges: true,
    showHiddenLines: true,
    showConstructionLines: true,
    showVertices: false,
    showVertexLabels: true,
    showSymmetryAxes: false,
    showSectionTraces: true,
    showSectionContours: true,
    showDimensions: false,
    showCompassArcs: true,
    showLine45: false,
  };
}
