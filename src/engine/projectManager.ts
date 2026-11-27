import {
  ProjectionRenderSettings,
  SectionPlaneConfig,
  SolidInstance,
  TriedroConfig,
} from '../types/geometry';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import { APP_INFO } from '../config/appInfo';

export interface MongeLabProjectData {
  format: 'mongelab-project';
  version: string;
  savedAt: string;
  projectName: string;
  solids: SolidInstance[];
  selectedSolidId: string | null;
  triedroConfig: TriedroConfig;
  renderSettings: ProjectionRenderSettings;
  sectionConfig: SectionPlaneConfig | null;
  workspaceMode?: '3d' | '2d' | 'studente' | 'verifica';
  examConfig?: ExamWorksheetConfig;
  splitRatio?: number;
}

export interface SaveProjectResult {
  filename: string;
  success: boolean;
  fileHandle?: any;
}

/**
 * Serializza e scarica il file di progetto MongeLab completo (.mongelab).
 * Supporta la File System Access API nativa quando disponibile nel browser,
 * oppure il meccanismo standard di download di file blob.
 */
export async function saveProjectToFile(
  projectData: MongeLabProjectData,
  options?: {
    forceSaveAs?: boolean;
    existingHandle?: any;
    defaultFilename?: string;
  }
): Promise<SaveProjectResult> {
  const jsonContent = JSON.stringify(projectData, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const suggestedName = `${
    projectData.projectName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'progetto_mongelab'
  }.mongelab`;

  // 1. Prova File System Access API se supportata e non siamo in un iframe ristretto
  const hasFileSystemAccess =
    typeof window !== 'undefined' &&
    'showSaveFilePicker' in window &&
    window.self === window.top;

  if (hasFileSystemAccess) {
    try {
      let handle = options?.existingHandle;
      if (!handle || options?.forceSaveAs) {
        handle = await (window as any).showSaveFilePicker({
          suggestedName,
          types: [
            {
              description: 'Progetto MongeLab (*.mongelab, *.json)',
              accept: {
                'application/json': ['.mongelab', '.json'],
              },
            },
          ],
        });
      }

      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return {
          filename: handle.name || suggestedName,
          success: true,
          fileHandle: handle,
        };
      }
    } catch (err: any) {
      // Se l'utente ha annullato la finestra di dialogo di salvataggio
      if (err?.name === 'AbortError') {
        return { filename: suggestedName, success: false };
      }
      // Altrimenti procedi con il fallback standard di download
    }
  }

  // 2. Fallback standard cross-browser (Download Blob automatico)
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = suggestedName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 2500);

  return {
    filename: suggestedName,
    success: true,
  };
}

/**
 * Apre e valida un file di progetto MongeLab precedentemente salvato.
 * Supporta sia il formato nativo .mongelab sia i file .json di scene presets.
 */
export async function openProjectFromFile(): Promise<{
  project: MongeLabProjectData;
  filename: string;
  fileHandle?: any;
} | null> {
  // 1. Tentativo con File System Access API se supportato nel browser
  const hasFileSystemAccess =
    typeof window !== 'undefined' &&
    'showOpenFilePicker' in window &&
    window.self === window.top;

  if (hasFileSystemAccess) {
    try {
      const [handle] = await (window as any).showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Progetto MongeLab (*.mongelab, *.json)',
            accept: {
              'application/json': ['.mongelab', '.json'],
            },
          },
        ],
      });

      if (handle) {
        const file = await handle.getFile();
        const text = await file.text();
        const parsed = JSON.parse(text);
        const normalized = normalizeProjectData(parsed, file.name);
        return {
          project: normalized,
          filename: file.name,
          fileHandle: handle,
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return null;
      }
      // procedi con il fallback input file
    }
  }

  // 2. Fallback tramite input type="file"
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mongelab,.json';
    input.style.display = 'none';

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const normalized = normalizeProjectData(parsed, file.name);
        resolve({
          project: normalized,
          filename: file.name,
        });
      } catch (err) {
        reject(new Error('Il file selezionato non è un file di progetto valido.'));
      } finally {
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
      }
    };

    input.oncancel = () => {
      resolve(null);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Normalizza e garantisce la completezza dei dati del progetto caricato
 */
function normalizeProjectData(raw: any, fallbackName: string): MongeLabProjectData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Formato progetto non valido.');
  }

  const rawSolids = Array.isArray(raw.solids) ? raw.solids : [];
  const baseName = fallbackName.replace(/\.[^/.]+$/, '') || 'Progetto';

  return {
    format: 'mongelab-project',
    version: raw.version || APP_INFO.version,
    savedAt: raw.savedAt || new Date().toISOString(),
    projectName: raw.projectName || raw.title || baseName,
    solids: rawSolids,
    selectedSolidId: raw.selectedSolidId ?? (rawSolids[0]?.id || null),
    triedroConfig: {
      size: 200,
      showPO: true,
      showPV: true,
      showPL: true,
      showGrid: true,
      showAxesLabels: true,
      show3DPlaneProjections: true,
      show3DProjectorRays: true,
      showDimensions: false,
      dragMode: 'XY',
      enableMagneticSnap: true,
      snapTolerance: 8,
      ...(raw.triedroConfig || {}),
    },
    renderSettings: {
      showHiddenLines: true,
      showConstructionLines: true,
      showSymmetryAxes: false,
      showVertexLabels: false,
      showDimensions: false,
      showTitleBlock: true,
      showGrid2D: false,
      showSectionedPart: true,
      showCompassArcs: true,
      showLine45: false,
      ribaltamentoMethod: 'compass',
      visualStyle: 'standard',
      sheetTitle: raw.projectName || raw.title || 'Proiezioni Ortogonali',
      studentName: 'Laboratorio di Disegno Tecnico',
      className: 'Metodo di Monge',
      scaleLabel: '1:1',
      sheetFormat: 'A4_landscape',
      fontSizeScale: 1.0,
      cartiglioPosition: 'bottom',
      cartiglioScale: 1.0,
      showSectionContours: true,
      showSectionTraces: true,
      cartiglioElements: {
        showTitleBlockProject: true,
        showTitleBlockAuthor: true,
        showTitleBlockScale: true,
        showTitleBlockLegend: true,
      },
      cartiglioLabels: {
        titleLabel: 'Proiezioni ortogonali',
        authorLabel: 'Disegnatore',
        scaleLabel: 'Scala',
        legendLabel: 'Legenda',
      },
      ...(raw.renderSettings || {}),
    },
    sectionConfig: raw.sectionConfig || null,
    workspaceMode: raw.workspaceMode === 'verifica' ? 'verifica' : raw.workspaceMode === 'studente' ? 'studente' : raw.workspaceMode === '2d' ? '2d' : '3d',
    examConfig:
      raw.examConfig && typeof raw.examConfig === 'object'
        ? (raw.examConfig as ExamWorksheetConfig)
        : undefined,
    splitRatio: typeof raw.splitRatio === 'number' ? raw.splitRatio : 0.667,
  };
}
