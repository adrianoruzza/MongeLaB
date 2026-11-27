import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronUp,
  Columns2,
  GripHorizontal,
  GripVertical,
  Type,
  X,
} from 'lucide-react';
import {
  ProjectionRenderSettings,
  ScenePreset,
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SheetVisualStyle,
  SolidCategory,
  SolidInstance,
  SolidParameters,
  SolidSubtype,
  TriedroConfig,
  Vec3,
} from './types/geometry';
import {
  SOLID_CATALOG,
  SOLID_PALETTE,
  addApexToCustomMesh,
  createDefaultCustomMesh,
  removeVertexFromCustomMesh,
} from './engine/solidsGeometry';
import { generateOrthographicProjection } from './engine/projectionEngine';
import { computeSectionPlaneNormal } from './engine/sectionEngine';
import { SCENE_PRESETS } from './engine/scenePresets';
import { applyScaleWithContactAdjustment } from './engine/contactSolver';
import {
  exportOrthographicPNG,
  exportOrthographicSVG,
  exportOrthographicPDF,
  exportOrthographicJPEG,
  exportOrthographicDXF,
  exportScene3DPNG,
  exportScene3DJPEG,
  exportScene3DPDF,
} from './engine/exporter';
import { CadMenuBarAndToolbar } from './components/CadMenuBarAndToolbar';
import { TriedroViewport3D } from './components/TriedroViewport3D';
import { OrthographicCanvas2D } from './components/OrthographicCanvas2D';
import { DidacticDrawerModal } from './components/DidacticDrawerModal';
import { SheetCustomizationPanel } from './components/SheetCustomizationPanel';
import { CadViewSettingsModal } from './components/CadViewSettingsModal';
import { CadBottomBar } from './components/CadBottomBar';
import { CadBottomBar2D } from './components/CadBottomBar2D';
import {
  Cad2DLineWeightsModal,
  DEFAULT_LINE_WEIGHTS,
} from './components/Cad2DLineWeightsModal';
import {
  Cad2DLetteringModal,
  DEFAULT_VERTEX_TYPOGRAPHY,
} from './components/Cad2DLetteringModal';
import { Cad2DHatchModal } from './components/Cad2DHatchModal';
import { CadInfoWindow } from './components/CadInfoWindow';
import { CadVerificaView } from './components/CadVerificaView';
import { CadPromptGeneratorModal } from './components/CadPromptGeneratorModal';
import {
  ExamWorksheetConfig,
  getDefaultExamWorksheetConfig,
} from './types/examWorksheet';
import { PWAInstallModal } from './components/PWAInstallModal';
import { usePWA } from './hooks/usePWA';
import {
  openProjectFromFile,
  saveProjectToFile,
  MongeLabProjectData,
} from './engine/projectManager';

type WorkspaceMode = '3d' | '2d' | 'verifica';

export default function App() {
  // Default initial preset: Pyramid stacked on Rectangular Prism
  const initialPreset = SCENE_PRESETS[0];

  const [solids, setSolids] = useState<SolidInstance[]>(initialPreset.solids);
  const [selectedSolidId, setSelectedSolidId] = useState<string | null>(
    initialPreset.solids[0]?.id ?? null
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialPreset.id
  );

  // Le due sole viste principali: '3d' (Viewport 3D principale + anteprima 2D laterale ridimensionabile) o '2d' (Tavola completa)
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('3d');
  const [modalMode, setModalMode] = useState<'presets' | 'guide' | null>(null);
  const [showViewSettingsModal, setShowViewSettingsModal] = useState(false);
  const [isUnfoldMode, setIsUnfoldMode] = useState(false);
  const [isTrueSectionAnimationMode, setIsTrueSectionAnimationMode] = useState(false);
  const [appNotification, setAppNotification] = useState<{
    title: string;
    message: string;
    type?: 'info' | 'error' | 'warning';
  } | null>(null);
  const [isObserverMode, setIsObserverMode] = useState(false);
  const [currentProjectName, setCurrentProjectName] = useState<string>('progetto_mongelab');
  const [currentFileHandle, setCurrentFileHandle] = useState<any>(null);
  const [showInfoWindow, setShowInfoWindow] = useState(false);
  const [showPWAModal, setShowPWAModal] = useState(false);

  // PWA (Progressive Web App): installabilità browser, offline status e aggiornamenti
  const {
    isInstallable: isPWAInstallable,
    isInstalled: isPWAInstalled,
    isIOS: isPWAIOS,
    isOnline: isPWAOnline,
    promptInstall: promptPWAInstall,
    needRefresh: needPWARefresh,
    setNeedRefresh: setNeedPWARefresh,
    updateServiceWorker: updatePWAServiceWorker,
    checkForUpdate: checkForPWAUpdate,
    applyUpdate: applyPWAUpdate,
  } = usePWA();

  // Se è stato appena completato un aggiornamento, apri automaticamente il menu INFO per mostrare la verifica
  useEffect(() => {
    try {
      const updatePending = sessionStorage.getItem('mongelab_update_in_progress');
      if (updatePending) {
        setShowInfoWindow(true);
      }
    } catch {
      // Ignora errori
    }
  }, []);

  // Auto-dismiss per notifiche didattiche in-app
  useEffect(() => {
    if (!appNotification) return;
    const t = setTimeout(() => {
      setAppNotification(null);
    }, 4500);
    return () => clearTimeout(t);
  }, [appNotification]);

  // Split View: 3D vs 2D dimensional ratio (default: ~2/3 = 66.7% for 3D, ~1/3 = 33.3% for 2D)
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('mongelab_split_ratio');
      if (saved) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= 0.15 && parsed <= 1.0) {
          return parsed;
        }
      }
    } catch {}
    return 0.667;
  });

  const [lastOpenSplitRatio, setLastOpenSplitRatio] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('mongelab_last_open_split_ratio');
      if (saved) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed) && parsed >= 0.2 && parsed <= 0.85) {
          return parsed;
        }
      }
    } catch {}
    return 0.667;
  });

  const [isResizingSplit, setIsResizingSplit] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [isLgScreen, setIsLgScreen] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
  });

  // Salva splitRatio e memorizza l'ultimo valore aperto valido
  useEffect(() => {
    try {
      localStorage.setItem('mongelab_split_ratio', splitRatio.toString());
      if (splitRatio < 0.94 && splitRatio >= 0.2) {
        localStorage.setItem(
          'mongelab_last_open_split_ratio',
          splitRatio.toString()
        );
        setLastOpenSplitRatio(splitRatio);
      }
    } catch {}
  }, [splitRatio]);

  // La vista 2D è considerata chiusa se lo splitRatio raggiunge o supera 0.985
  const is2DClosed = splitRatio >= 0.985;

  const handleRestore2D = () => {
    const target =
      lastOpenSplitRatio >= 0.2 && lastOpenSplitRatio < 0.94
        ? lastOpenSplitRatio
        : 0.667;
    setSplitRatio(target);
  };

  const handleToggle2D = () => {
    if (is2DClosed) {
      handleRestore2D();
    } else {
      setLastOpenSplitRatio(splitRatio < 0.94 ? splitRatio : 0.667);
      setSplitRatio(1.0);
    }
  };

  // CAD Floating Flyouts & External Triggers
  const [showCatalogFlyout, setShowCatalogFlyout] = useState<boolean>(false);
  const [showOutlinerFlyout, setShowOutlinerFlyout] = useState<boolean>(false);
  const [showInspectorFlyout, setShowInspectorFlyout] = useState<boolean>(false);
  const [inspectorInitialTab, setInspectorInitialTab] = useState<'dims' | 'transform' | 'scale'>('dims');
  const [showSectionPanel, setShowSectionPanel] = useState<boolean>(false);
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState<{
    view: 'iso' | 'PV' | 'PO' | 'PL';
    token: number;
  } | null>(null);
  const [zoom2D, setZoom2D] = useState<number>(1);

  useEffect(() => {
    const handleResize = () => {
      setIsLgScreen(window.innerWidth >= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSplitDividerPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const targetEl = e.currentTarget as HTMLElement;
    const pointerId = e.pointerId;
    if (targetEl && targetEl.setPointerCapture) {
      try {
        targetEl.setPointerCapture(pointerId);
      } catch {
        // ignore if not supported or already captured
      }
    }

    setIsResizingSplit(true);

    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    // Determina se il layout del container split è orizzontale (affiancato) o verticale (impilato)
    const isHorizontalLayout = isLgScreen;

    let rafId: number | null = null;
    let pendingRatio: number | null = null;

    const commitRatio = () => {
      rafId = null;
      if (pendingRatio !== null) {
        setSplitRatio(pendingRatio);
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();

      let newRatio: number;
      if (isHorizontalLayout) {
        const currentX = ev.clientX - rect.left;
        const rawRatio = currentX / rect.width;
        // Trascina fino a portare la vista 2D a larghezza zero (o entro 36px dal bordo)
        if (rawRatio >= 0.93 || currentX >= rect.width - 36) {
          newRatio = 1.0;
        } else if (rawRatio <= 0.15) {
          newRatio = 0.15;
        } else {
          newRatio = Math.round(rawRatio * 1000) / 1000;
        }
      } else {
        const currentY = ev.clientY - rect.top;
        const rawRatio = currentY / rect.height;
        if (rawRatio >= 0.93 || currentY >= rect.height - 36) {
          newRatio = 1.0;
        } else if (rawRatio <= 0.15) {
          newRatio = 0.15;
        } else {
          newRatio = Math.round(rawRatio * 1000) / 1000;
        }
      }

      pendingRatio = newRatio;
      if (rafId === null) {
        rafId = requestAnimationFrame(commitRatio);
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();

      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (pendingRatio !== null) {
        setSplitRatio(pendingRatio);
      }

      setIsResizingSplit(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      if (targetEl && targetEl.releasePointerCapture) {
        try {
          targetEl.releasePointerCapture(pointerId);
        } catch {
          // ignore
        }
      }

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    document.body.style.cursor = isHorizontalLayout ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp, { passive: false });
    window.addEventListener('pointercancel', handlePointerUp, { passive: false });
  };

  const [triedroConfig, setTriedroConfig] = useState<TriedroConfig>({
    size: 200,
    showPO: true,
    showPV: true,
    showPL: true,
    showGrid: true,
    showAxesLabels: true,
    show3DPlaneProjections: true,
    show3DProjectorRays: true,
    showDimensions: false,
    projectorRaysColor: '#64748B',
    dragMode: 'XY',
    enableMagneticSnap: true,
    snapTolerance: 8,
  });

  const [renderSettings, setRenderSettings] =
    useState<ProjectionRenderSettings>({
      showHiddenLines: true,
      showConstructionLines: true,
      showSymmetryAxes: false,
      showVertexLabels: false,
      showDimensions: false,
      showTitleBlock: true,
      showGrid2D: false,
      showSectionedPart: true,
      showTrueSectionShape: false,
      showCompassArcs: true,
      showLine45: false,
      ribaltamentoMethod: 'compass',
      visualStyle: 'didactic_color',
      sheetTitle: initialPreset.title,
      studentName: 'Laboratorio di Disegno Tecnico',
      className: 'Metodo di Monge',
      scaleLabel: '1:1',
      sheetFormat: 'A4_landscape',
      fontSizeScale: 1.0,
      cartiglioPosition: 'bottom',
      cartiglioScale: 1.0,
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
      lineWeights: DEFAULT_LINE_WEIGHTS,
      vertexTypography: DEFAULT_VERTEX_TYPOGRAPHY,
      hatchLineWidth: 0.25,
      show3DCompositionPreview: false,
      drawingViewTransform: { zoom: 1.0, panX: 0, panY: 0 },
    });

  // Finestre di personalizzazione avanzata tavola 2D (Linee, Lettere, Tratteggio)
  const [showLineWeightsModal, setShowLineWeightsModal] = useState(false);
  const [showLetteringModal, setShowLetteringModal] = useState(false);
  const [showHatchModal, setShowHatchModal] = useState(false);
  const [showPromptGenerator, setShowPromptGenerator] = useState(false);
  const [frontFloatingPanel, setFrontFloatingPanel] = useState<
    'lineWeights' | 'lettering' | 'promptGenerator' | null
  >(null);
  const [isZoomVistaMode, setIsZoomVistaMode] = useState(false);

  // Modalità autonoma «Verifica» per verifiche scolastiche (Requisito 1)
  const [examConfig, setExamConfig] = useState<ExamWorksheetConfig>(() =>
    getDefaultExamWorksheetConfig('Proiezioni ortogonali nel triedro di Monge')
  );

  const handleOpenExamModal = () => {
    setExamConfig((prev) => ({
      ...prev,
      isActive: true,
      title: prev.title || renderSettings.sheetTitle || 'Proiezioni ortogonali nel triedro di Monge',
    }));
    handleSwitchWorkspaceMode('verifica');
  };

  const handleNewVerifica = () => {
    // Requisito 4: azzera classe e data solo alla creazione di una nuova verifica
    setExamConfig({
      ...getDefaultExamWorksheetConfig(
        renderSettings.sheetTitle || 'Proiezioni ortogonali nel triedro di Monge'
      ),
      isActive: workspaceMode === 'verifica',
    });
  };

  const handleDeactivateExam = () => {
    setExamConfig((prev) => ({ ...prev, isActive: false }));
  };

  const handleOpenLineWeights = () => {
    setShowLineWeightsModal(true);
    setFrontFloatingPanel('lineWeights');
  };

  const handleOpenLettering = () => {
    setShowLetteringModal(true);
    setFrontFloatingPanel('lettering');
    setRenderSettings((prev) =>
      prev.showVertexLabels ? prev : { ...prev, showVertexLabels: true }
    );
  };

  // Dedicated customization panel state in 2D Orthographic Sheet mode (chiuso all'apertura per lasciare spazio pieno alla tavola)
  const [isSheetCustomizationOpen, setIsSheetCustomizationOpen] = useState(false);
  const [exportErrorMessage, setExportErrorMessage] = useState<string | null>(null);

  const handleSwitchWorkspaceMode = (mode: WorkspaceMode) => {
    if (mode === '2d' || mode === 'verifica') {
      // Alla selezione della Vista 2D o Verifica, chiudi tutti i menu e pannelli laterali sovrapposti della 3D
      setShowCatalogFlyout(false);
      setShowOutlinerFlyout(false);
      setShowInspectorFlyout(false);
      setShowSectionPanel(false);
    }
    if (mode === 'verifica') {
      setExamConfig((prev) => ({ ...prev, isActive: true }));
    } else {
      // Il passaggio a Vista 2D o 3D conduce direttamente alla vista normale senza attivare modalità indesiderate
      setExamConfig((prev) => ({ ...prev, isActive: false }));
      if (workspaceMode === 'verifica') {
        setRenderSettings((prev) => ({
          ...prev,
          sheetTitle: examConfig.title || prev.sheetTitle,
          studentName: examConfig.studentName !== undefined ? examConfig.studentName : prev.studentName,
          className: examConfig.className !== undefined ? examConfig.className : prev.className,
          showHiddenLines: examConfig.showHiddenLines,
          showConstructionLines: examConfig.showConstructionLines,
          showVertexLabels: examConfig.showVertexLabels,
          showSymmetryAxes: examConfig.showSymmetryAxes,
          showDimensions: examConfig.showDimensions,
          showCompassArcs: examConfig.showCompassArcs,
          showLine45: examConfig.showLine45,
          ribaltamentoMethod: examConfig.showLine45
            ? 'mitre45'
            : examConfig.showCompassArcs
            ? 'compass'
            : prev.ribaltamentoMethod,
        }));
      }
    }
    setWorkspaceMode(mode);
  };

  // Stato Sezione con Piani di Taglio nei solidi (Requisiti 1 - 15)
  const [sectionConfig, setSectionConfig] = useState<SectionPlaneConfig | null>(null);

  // --- Gestione Cronologia Undo e Redo (Requisito 4) ---
  interface HistorySnapshot {
    solids: SolidInstance[];
    sectionConfig: SectionPlaneConfig | null;
    selectedSolidId: string | null;
  }

  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const dragStartSnapshotRef = useRef<HistorySnapshot | null>(null);

  const solidsRef = useRef(solids);
  solidsRef.current = solids;
  const sectionConfigRef = useRef(sectionConfig);
  sectionConfigRef.current = sectionConfig;
  const selectedSolidIdRef = useRef(selectedSolidId);
  selectedSolidIdRef.current = selectedSolidId;

  const takeSnapshot = useCallback((): HistorySnapshot => ({
    solids: JSON.parse(JSON.stringify(solidsRef.current)),
    sectionConfig: sectionConfigRef.current ? JSON.parse(JSON.stringify(sectionConfigRef.current)) : null,
    selectedSolidId: selectedSolidIdRef.current,
  }), []);

  const pushHistorySnapshot = useCallback((customSnapshot?: HistorySnapshot) => {
    const snapshotToPush = customSnapshot || takeSnapshot();
    setUndoStack((prev) => {
      const updated = [...prev, snapshotToPush];
      if (updated.length > 50) return updated.slice(updated.length - 50);
      return updated;
    });
    setRedoStack([]);
  }, [takeSnapshot]);

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previousSnapshot = prevUndo[prevUndo.length - 1];
      const newUndo = prevUndo.slice(0, prevUndo.length - 1);

      const currentSnapshot: HistorySnapshot = {
        solids: JSON.parse(JSON.stringify(solidsRef.current)),
        sectionConfig: sectionConfigRef.current ? JSON.parse(JSON.stringify(sectionConfigRef.current)) : null,
        selectedSolidId: selectedSolidIdRef.current,
      };
      setRedoStack((prevRedo) => [...prevRedo, currentSnapshot]);

      setSolids(previousSnapshot.solids);
      setSectionConfig(previousSnapshot.sectionConfig);
      setSelectedSolidId(previousSnapshot.selectedSolidId);

      return newUndo;
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const nextSnapshot = prevRedo[prevRedo.length - 1];
      const newRedo = prevRedo.slice(0, prevRedo.length - 1);

      const currentSnapshot: HistorySnapshot = {
        solids: JSON.parse(JSON.stringify(solidsRef.current)),
        sectionConfig: sectionConfigRef.current ? JSON.parse(JSON.stringify(sectionConfigRef.current)) : null,
        selectedSolidId: selectedSolidIdRef.current,
      };
      setUndoStack((prevUndo) => [...prevUndo, currentSnapshot]);

      setSolids(nextSnapshot.solids);
      setSectionConfig(nextSnapshot.sectionConfig);
      setSelectedSolidId(nextSnapshot.selectedSolidId);

      return newRedo;
    });
  }, []);

  const handleDragStart = useCallback(() => {
    dragStartSnapshotRef.current = takeSnapshot();
  }, [takeSnapshot]);

  const handleDragEnd = useCallback(() => {
    if (!dragStartSnapshotRef.current) return;
    const oldSnap = dragStartSnapshotRef.current;
    dragStartSnapshotRef.current = null;
    const currentSnap = takeSnapshot();
    const hasChanged =
      JSON.stringify(oldSnap.solids) !== JSON.stringify(currentSnap.solids) ||
      JSON.stringify(oldSnap.sectionConfig) !== JSON.stringify(currentSnap.sectionConfig);
    if (hasChanged) {
      setUndoStack((prev) => {
        const updated = [...prev, oldSnap];
        if (updated.length > 50) return updated.slice(updated.length - 50);
        return updated;
      });
      setRedoStack([]);
    }
  }, [takeSnapshot]);

  // Helper creazione nuovo piano di sezione con orientamento iniziale
  const handleCreateSectionPlane = (preset: SectionPlaneOrientation = 'horizontal') => {
    pushHistorySnapshot();
    const S = triedroConfig.size;
    let origin: Vec3 = { x: S * 0.5, y: S * 0.5, z: Math.round(S * 0.35) };
    let rotation: Vec3 = { x: 0, y: 0, z: 0 };

    // Calcolo baricentro e mezza altezza dei solidi presenti per garantire intersezione effettiva (Requisito 11.2)
    let solidsMidZ = Math.round(S * 0.35);
    let solidsCenterX = Math.round(S * 0.5);
    let solidsCenterY = Math.round(S * 0.5);
    if (solids.length > 0) {
      let minZ = Infinity;
      let maxZ = -Infinity;
      let sumX = 0;
      let sumY = 0;
      let count = 0;
      for (const s of solids) {
        if (!s.visible) continue;
        const z0 = s.transform.position.z;
        const z1 = z0 + (s.params?.height || 60);
        if (z0 < minZ) minZ = z0;
        if (z1 > maxZ) maxZ = z1;
        sumX += s.transform.position.x;
        sumY += s.transform.position.y;
        count++;
      }
      if (count > 0 && isFinite(minZ) && isFinite(maxZ)) {
        solidsMidZ = Math.round((minZ + maxZ) / 2);
        solidsCenterX = Math.round(sumX / count);
        solidsCenterY = Math.round(sumY / count);
      }
    }

    switch (preset) {
      case 'horizontal':
        origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        rotation = { x: 0, y: 0, z: 0 };
        break;
      case 'vertical_front':
        origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        rotation = { x: -90, y: 0, z: 0 };
        break;
      case 'vertical_profile':
        origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        rotation = { x: 0, y: 90, z: 0 };
        break;
      case 'inclined':
      default:
        // Configurazione standard: perpendicolare a PV (ny = 0), inclinata di 30° rispetto a PO e a PL
        origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        rotation = { x: 0, y: -30, z: 0 };
        break;
    }

    const normal = computeSectionPlaneNormal(preset, rotation, false);

    setSectionConfig({
      enabled: true,
      name: 'Piano di Sezione α-α',
      label: 'α',
      origin,
      normal,
      rotation,
      orientationPreset: preset,
      viewMode: 'cut_away',
      showPlaneHelper: true,
      showCutAwayPart: false,
      showSectionSurface: true,
      showHatching: true,
      hatchAngleDeg: 45,
      hatchSpacingMm: 3,
      flipCutSide: false,
      color: '#F43F5E',
      opacity: 0.35,
      showPlaneIntersections: true,
      showSectionConstructionLines: true,
    });

    // All'attivazione della sezione, imposta automaticamente «Sezione tecnica» nella Vista 2D
    setRenderSettings((prev) => ({
      ...prev,
      visualStyle: 'technical_section',
      faceColorsMode: false,
    }));
  };

  // Comando principale «Attiva/Disattiva piano di sezione» (Requisito 11)
  const handleToggleSectionPlane = () => {
    pushHistorySnapshot();
    if (!sectionConfig) {
      // Prima attivazione: crea piano orizzontale di default che intersechi i solidi
      handleCreateSectionPlane('horizontal');
    } else {
      const willEnable = !sectionConfig.enabled;
      // Riattivazione / Disattivazione: preserva l'ultima configurazione valida impostata dall'utente
      setSectionConfig((prev) => (prev ? { ...prev, enabled: willEnable } : null));
      if (willEnable) {
        // All'attivazione della sezione, imposta automaticamente «Sezione tecnica» nella Vista 2D
        setRenderSettings((prev) => ({
          ...prev,
          visualStyle: 'technical_section',
          faceColorsMode: false,
        }));
      }
    }
  };

  const handleUpdateSectionConfig = (patch: Partial<SectionPlaneConfig>) => {
    if (patch.enabled === true && (!sectionConfig || !sectionConfig.enabled)) {
      setRenderSettings((prev) => ({
        ...prev,
        visualStyle: 'technical_section',
        faceColorsMode: false,
      }));
    }
    setSectionConfig((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...patch };
      if (
        patch.orientationPreset !== undefined ||
        patch.rotation !== undefined ||
        patch.flipCutSide !== undefined
      ) {
        updated.normal = computeSectionPlaneNormal(
          updated.orientationPreset,
          updated.rotation,
          updated.flipCutSide
        );
      }
      return updated;
    });
  };

  const handleDeleteSectionPlane = () => {
    pushHistorySnapshot();
    setSectionConfig((prev) => (prev ? { ...prev, enabled: false } : null));
  };

  // Gestione Progetto Completo (.mongelab / JSON) - Requisito 5.1
  const handleOpenProject = async () => {
    try {
      const res = await openProjectFromFile();
      if (!res) return;
      const { project, filename, fileHandle } = res;
      setSolids(project.solids || []);
      setSelectedSolidId(project.selectedSolidId ?? project.solids?.[0]?.id ?? null);
      if (project.triedroConfig) {
        setTriedroConfig(project.triedroConfig);
      }
      if (project.renderSettings) {
        setRenderSettings(project.renderSettings);
      }
      setSectionConfig(project.sectionConfig || null);

      const resolvedMode = project.workspaceMode
        ? project.workspaceMode === 'studente'
          ? '3d'
          : project.workspaceMode
        : '3d';
      if (project.workspaceMode) {
        setWorkspaceMode(resolvedMode);
      }

      const defaultExam = getDefaultExamWorksheetConfig(
        project.renderSettings?.sheetTitle ||
          project.projectName ||
          'Proiezioni ortogonali nel triedro di Monge'
      );
      if (project.examConfig && typeof project.examConfig === 'object') {
        setExamConfig({
          ...defaultExam,
          ...project.examConfig,
          isActive: resolvedMode === 'verifica',
        });
      } else {
        // Retrocompatibilità con tavole salvate con versioni precedenti prive di examConfig
        setExamConfig({
          ...defaultExam,
          isActive: resolvedMode === 'verifica',
        });
      }

      if (project.splitRatio) {
        setSplitRatio(project.splitRatio);
      }
      const cleanName = filename.replace(/\.(mongelab|json)$/i, '');
      setCurrentProjectName(cleanName);
      setCurrentFileHandle(fileHandle || null);
    } catch (err) {
      console.error('Errore durante apertura progetto:', err);
      setExportErrorMessage('Impossibile aprire il file di progetto selezionato.');
    }
  };

  const handleSaveProject = async () => {
    try {
      const projectData: MongeLabProjectData = {
        format: 'mongelab-project',
        version: '1.6',
        savedAt: new Date().toISOString(),
        projectName: currentProjectName || 'progetto_mongelab',
        solids,
        selectedSolidId,
        triedroConfig,
        renderSettings,
        sectionConfig,
        workspaceMode,
        examConfig,
        splitRatio,
      };
      const res = await saveProjectToFile(projectData, {
        existingHandle: currentFileHandle,
      });
      if (res.success) {
        if (res.fileHandle) {
          setCurrentFileHandle(res.fileHandle);
        }
        const cleanName = res.filename.replace(/\.(mongelab|json)$/i, '');
        setCurrentProjectName(cleanName);
      }
    } catch (err) {
      console.error('Errore salvataggio progetto:', err);
      setExportErrorMessage('Impossibile completare il salvataggio del progetto.');
    }
  };

  const handleSaveProjectAs = async () => {
    try {
      const projectData: MongeLabProjectData = {
        format: 'mongelab-project',
        version: '1.6',
        savedAt: new Date().toISOString(),
        projectName: currentProjectName || 'progetto_mongelab',
        solids,
        selectedSolidId,
        triedroConfig,
        renderSettings,
        sectionConfig,
        workspaceMode,
        examConfig,
        splitRatio,
      };
      const res = await saveProjectToFile(projectData, {
        forceSaveAs: true,
      });
      if (res.success) {
        if (res.fileHandle) {
          setCurrentFileHandle(res.fileHandle);
        }
        const cleanName = res.filename.replace(/\.(mongelab|json)$/i, '');
        setCurrentProjectName(cleanName);
      }
    } catch (err) {
      console.error('Errore salvataggio con nome progetto:', err);
      setExportErrorMessage('Impossibile completare il salvataggio con nome del progetto.');
    }
  };

  const handleGenerate2DSectionSheet = () => {
    if (!sectionConfig) {
      handleCreateSectionPlane('inclined');
    }
    handleUpdateSectionConfig({
      viewMode: 'technical',
      showHatching: true,
      showSectionSurface: true,
    });
    setRenderSettings((prev) => ({
      ...prev,
      sheetTitle: `Sezione A-A — ${solids[0]?.name ?? 'Solidi nel Triedro'}`,
    }));
    handleSwitchWorkspaceMode('2d');
  };

  // Mathematically compute the 2D Orthographic Projection from the 3D scene (with dynamic section)
  const projectionResult = useMemo(() => {
    return generateOrthographicProjection(solids, triedroConfig.size, sectionConfig ?? undefined);
  }, [solids, triedroConfig.size, sectionConfig]);

  // Handlers for managing solids in the 3D Triedro
  const handleAddFamilySolid = (family: 'prism' | 'pyramid' | 'rotation' | 'custom') => {
    pushHistorySnapshot();
    const index = solids.length;
    const color = SOLID_PALETTE[index % SOLID_PALETTE.length];
    const offsetStep = (index % 3) * 28 - 20;
    const posX = Math.max(40, Math.min(160, 100 + offsetStep));
    const posY = Math.max(40, Math.min(160, 95 - offsetStep));

    let newSolid: SolidInstance;

    switch (family) {
      case 'prism': {
        newSolid = {
          id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: `Prisma ${index + 1}`,
          category: 'prism',
          subtype: 'prism_hexagonal',
          color,
          visible: true,
          params: {
            sides: 6,
            baseSide: 35,
            radius: 35,
            height: 75,
            apexOffsetX: 0,
            apexOffsetY: 0,
          },
          transform: {
            position: { x: posX, y: posY, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
          },
        };
        break;
      }
      case 'pyramid': {
        newSolid = {
          id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: `Piramide ${index + 1}`,
          category: 'pyramid',
          subtype: 'pyramid_quadrangular',
          color,
          visible: true,
          params: {
            sides: 4,
            baseSide: 50,
            radius: 35,
            height: 80,
            apexOffsetX: 0,
            apexOffsetY: 0,
          },
          transform: {
            position: { x: posX, y: posY, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
          },
        };
        break;
      }
      case 'rotation': {
        newSolid = {
          id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: `Cilindro ${index + 1}`,
          category: 'rotation',
          subtype: 'cylinder',
          color,
          visible: true,
          params: {
            sides: 72,
            baseSide: 10,
            radius: 28,
            height: 75,
            apexOffsetX: 0,
            apexOffsetY: 0,
          },
          transform: {
            position: { x: posX, y: posY, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
          },
        };
        break;
      }
      case 'custom': {
        newSolid = {
          id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: `Forma a Piacere ${index + 1}`,
          category: 'custom',
          subtype: 'custom_polyhedron',
          color,
          visible: true,
          params: {
            sides: 4,
            baseSide: 50,
            baseWidth: 60,
            baseDepth: 50,
            radius: 30,
            height: 70,
            apexOffsetX: 0,
            apexOffsetY: 0,
          },
          customMesh: createDefaultCustomMesh(60, 50, 70),
          transform: {
            position: { x: posX, y: posY, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
          },
        };
        break;
      }
    }

    setSolids((prev) => [...prev, newSolid]);
    setSelectedSolidId(newSolid.id);
    setShowInspectorFlyout(true);
    setActivePresetId(null);
  };

  const handleAddSolid = (subtype: SolidSubtype) => {
    const entry = SOLID_CATALOG.find((c) => c.subtype === subtype);
    if (!entry) return;

    pushHistorySnapshot();
    const index = solids.length;
    const color = SOLID_PALETTE[index % SOLID_PALETTE.length];
    // Stagger position slightly so newly added solids don't overlap identically
    const offsetStep = (index % 3) * 28 - 20;
    const newSolid: SolidInstance = {
      id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${entry.label} ${index + 1}`,
      category: entry.category,
      subtype: entry.subtype,
      color,
      visible: true,
      params: { ...entry.defaultParams },
      transform: {
        position: {
          x: Math.max(40, Math.min(160, 100 + offsetStep)),
          y: Math.max(40, Math.min(160, 95 - offsetStep)),
          z: 0,
        },
        rotation: { x: 0, y: 0, z: 0 },
      },
    };

    setSolids((prev) => [...prev, newSolid]);
    setSelectedSolidId(newSolid.id);
    setShowInspectorFlyout(true);
    setActivePresetId(null);
  };

  const handleDuplicateSolid = (id: string) => {
    const orig = solids.find((s) => s.id === id);
    if (!orig) return;
    pushHistorySnapshot();
    const copy: SolidInstance = {
      ...orig,
      id: `solid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${orig.name} (Copia)`,
      color: SOLID_PALETTE[solids.length % SOLID_PALETTE.length],
      params: { ...orig.params },
      transform: {
        position: {
          x: Math.min(triedroConfig.size - 25, orig.transform.position.x + 25),
          y: Math.min(triedroConfig.size - 25, orig.transform.position.y + 20),
          z: orig.transform.position.z,
        },
        rotation: { ...orig.transform.rotation },
      },
    };
    setSolids((prev) => [...prev, copy]);
    setSelectedSolidId(copy.id);
    setActivePresetId(null);
  };

  const handleDeleteSolid = (id: string) => {
    pushHistorySnapshot();
    setSolids((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (selectedSolidId === id) {
        setSelectedSolidId(null);
      }
      return next;
    });
    setActivePresetId(null);
  };

  // Scorciatoie da tastiera CAD: Undo (Ctrl+Z), Redo (Ctrl+Y / Ctrl+Shift+Z), Delete (CANC)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Undo: Ctrl+Z / Cmd+Z (senza shift)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Redo: Ctrl+Y / Cmd+Y o Ctrl+Shift+Z / Cmd+Shift+Z
      if (
        ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z'))
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Eliminazione diretta del solido selezionato nella vista 3D con tasto CANC (Delete)
      if (e.key === 'Delete' || e.code === 'Delete') {
        if (workspaceMode === '3d' && selectedSolidId) {
          e.preventDefault();
          handleDeleteSolid(selectedSolidId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [workspaceMode, selectedSolidId, handleUndo, handleRedo]);

  const handleToggleSolidVisibility = (id: string) => {
    setSolids((prev) =>
      prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s))
    );
  };

  const handleUpdateSolidName = (id: string, name: string) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => (s.id === id ? { ...s, name } : s))
    );
  };

  const handleUpdateSolidColor = (id: string, color: string) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => (s.id === id ? { ...s, color } : s))
    );
  };

  const handleUpdateSolidParams = (
    id: string,
    patch: Partial<SolidParameters>
  ) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const updatedParams = { ...s.params, ...patch };
        return {
          ...s,
          params: updatedParams,
          // Se l'utente applica successivamente una modifica dimensionale non uniforme,
          // aggiorna coerentemente il modello e il fattore di scala (Requisito 3.4)
          baseParams: { ...updatedParams },
          uniformScale: 1.0,
        };
      })
    );
    setActivePresetId(null);
  };

  const handleScaleSolid = (solidId: string, scaleFactor: number) => {
    pushHistorySnapshot();
    const factor = Math.max(0.1, Math.min(3.5, Number(scaleFactor)));
    setSolids((prev) => {
      const targetSolid = prev.find((s) => s.id === solidId);
      if (!targetSolid) return prev;

      const base = targetSolid.baseParams || { ...targetSolid.params };
      const newParams: SolidParameters = {
        ...base,
        baseSide: Math.max(5, Math.round(base.baseSide * factor)),
        baseWidth:
          base.baseWidth != null
            ? Math.max(5, Math.round(base.baseWidth * factor))
            : undefined,
        baseDepth:
          base.baseDepth != null
            ? Math.max(5, Math.round(base.baseDepth * factor))
            : undefined,
        radius: Math.max(4, Math.round(base.radius * factor)),
        height: Math.max(5, Math.round(base.height * factor)),
        apexOffsetX: Math.round(base.apexOffsetX * factor),
        apexOffsetY: Math.round(base.apexOffsetY * factor),
        sides: base.sides,
        useRectangularBase: base.useRectangularBase,
      };

      let newCustomMesh = targetSolid.customMesh;
      let baseMesh = targetSolid.baseCustomMesh;
      if (targetSolid.category === 'custom' || targetSolid.customMesh) {
        if (!baseMesh && targetSolid.customMesh) {
          baseMesh = JSON.parse(JSON.stringify(targetSolid.customMesh));
        }
        if (baseMesh) {
          newCustomMesh = {
            ...baseMesh,
            vertices: baseMesh.vertices.map((v) => ({
              x: Math.round(v.x * factor),
              y: Math.round(v.y * factor),
              z: Math.round(v.z * factor),
            })),
          };
        }
      }

      const updatedTarget: SolidInstance = {
        ...targetSolid,
        params: newParams,
        customMesh: newCustomMesh,
        baseParams: base,
        baseCustomMesh: baseMesh,
        uniformScale: Number(factor.toFixed(2)),
      };

      // Requisito 2: Rilevamento automatico e spostamento dei solidi a contatto
      return applyScaleWithContactAdjustment(prev, solidId, updatedTarget);
    });
    setActivePresetId(null);
  };

  const handleUpdateSolidSubtype = (
    id: string,
    subtype: SolidSubtype,
    patch?: Partial<SolidParameters>
  ) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        let category: SolidCategory = s.category;
        if (subtype === 'cylinder' || subtype === 'cone') {
          category = 'rotation';
        } else if (subtype.startsWith('prism_')) {
          category = 'prism';
        } else if (subtype.startsWith('pyramid_')) {
          category = 'pyramid';
        } else if (subtype === 'custom_polyhedron') {
          category = 'custom';
        }
        return {
          ...s,
          subtype,
          category,
          params: {
            ...s.params,
            ...(patch ?? {}),
          },
        };
      })
    );
    setActivePresetId(null);
  };

  const handleUpdateCustomVertex = (
    solidId: string,
    vertexIndex: number,
    newLocalPos: Vec3
  ) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== solidId) return s;
        const mesh = s.customMesh
          ? { ...s.customMesh, vertices: [...s.customMesh.vertices] }
          : createDefaultCustomMesh(
              s.params.baseWidth || 60,
              s.params.baseDepth || 50,
              s.params.height || 70
            );
        if (vertexIndex >= 0 && vertexIndex < mesh.vertices.length) {
          mesh.vertices[vertexIndex] = { ...newLocalPos };
        }
        return { ...s, customMesh: mesh };
      })
    );
    setActivePresetId(null);
  };

  const handleSelectCustomVertex = (
    solidId: string,
    vertexIndex: number | null
  ) => {
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== solidId) return s;
        if (!s.customMesh) return s;
        return {
          ...s,
          customMesh: {
            ...s.customMesh,
            selectedVertexIndex: vertexIndex,
          },
        };
      })
    );
  };

  const handleAddCustomVertex = (solidId: string) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== solidId) return s;
        const currentMesh = s.customMesh || createDefaultCustomMesh();
        const updated = addApexToCustomMesh(currentMesh);
        return { ...s, customMesh: updated };
      })
    );
    setActivePresetId(null);
  };

  const handleDeleteCustomVertex = (solidId: string, vertexIndex: number) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== solidId) return s;
        if (!s.customMesh) return s;
        const updated = removeVertexFromCustomMesh(s.customMesh, vertexIndex);
        return { ...s, customMesh: updated };
      })
    );
    setActivePresetId(null);
  };

  const handleResetCustomMesh = (solidId: string) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) => {
        if (s.id !== solidId) return s;
        return {
          ...s,
          customMesh: createDefaultCustomMesh(
            s.params.baseWidth || 60,
            s.params.baseDepth || 50,
            s.params.height || 70
          ),
        };
      })
    );
    setActivePresetId(null);
  };

  const handleUpdateSolidPosition = (id: string, pos: Vec3) => {
    setSolids((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, transform: { ...s.transform, position: pos } }
          : s
      )
    );
    setActivePresetId(null);
  };

  const handleUpdateSolidRotation = (id: string, rot: Vec3) => {
    pushHistorySnapshot();
    setSolids((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, transform: { ...s.transform, rotation: rot } }
          : s
      )
    );
    setActivePresetId(null);
  };

  const handleStackSolidOnTopOf = (
    targetSolidId: string,
    baseSolidId: string
  ) => {
    const baseSolid = solids.find((s) => s.id === baseSolidId);
    if (!baseSolid) return;
    pushHistorySnapshot();
    const newPos: Vec3 = {
      x: baseSolid.transform.position.x,
      y: baseSolid.transform.position.y,
      z: Math.round(baseSolid.transform.position.z + baseSolid.params.height),
    };
    handleUpdateSolidPosition(targetSolidId, newPos);
  };

  const handleSelectPreset = (preset: ScenePreset) => {
    pushHistorySnapshot();
    const cloned = preset.solids.map((s) => ({
      ...s,
      params: { ...s.params },
      transform: {
        position: { ...s.transform.position },
        rotation: { ...s.transform.rotation },
      },
    }));
    setSolids(cloned);
    setSelectedSolidId(cloned[0]?.id ?? null);
    setActivePresetId(preset.id);
    setRenderSettings((prev) => ({ ...prev, sheetTitle: preset.title }));
  };

  const handleClearScene = () => {
    pushHistorySnapshot();
    setSolids([]);
    setSelectedSolidId(null);
    setActivePresetId(null);
    setRenderSettings((prev) => ({
      ...prev,
      showSymmetryAxes: false,
      showSectionedPart: true,
      sheetTitle: 'Costruzione Libera nel Triedro',
    }));
  };

  const handleImportSolids = (
    importedSolids: SolidInstance[],
    title?: string
  ) => {
    setSolids(importedSolids);
    setSelectedSolidId(importedSolids[0]?.id ?? null);
    setActivePresetId(null);
    if (title) {
      setRenderSettings((prev) => ({ ...prev, sheetTitle: title }));
    }
  };

  return (
    <div className="flex flex-col w-screen h-screen bg-slate-50 text-slate-900 overflow-hidden">
      {/* BARRA SUPERIORE UNICA COMPATTA: BRAND, MENU CAD E PULSANTI NAVIGAZIONE */}
      <CadMenuBarAndToolbar
        workspaceMode={workspaceMode}
        onSetWorkspaceMode={handleSwitchWorkspaceMode}
        onNewVerifica={handleNewVerifica}
        solids={solids}
        selectedSolidId={selectedSolidId}
        onSelectSolid={setSelectedSolidId}
        onAddSolid={handleAddSolid}
        onAddFamilySolid={handleAddFamilySolid}
        onDuplicateSolid={handleDuplicateSolid}
        onDeleteSolid={handleDeleteSolid}
        onToggleSolidVisibility={handleToggleSolidVisibility}
        onOpenOutliner={() => setShowOutlinerFlyout(true)}
        onOpenCatalog={() => setShowCatalogFlyout(true)}
        onOpenInspector={(tab) => {
          setInspectorInitialTab(tab || 'dims');
          setShowInspectorFlyout(true);
        }}
        onOpenSectionPanel={() => setShowSectionPanel(true)}
        onOpenPresetsModal={() => setModalMode('presets')}
        onOpenGuideModal={() => setModalMode('guide')}
        onClearScene={handleClearScene}
        triedroConfig={triedroConfig}
        onUpdateTriedroConfig={(patch) =>
          setTriedroConfig((prev) => ({ ...prev, ...patch }))
        }
        renderSettings={renderSettings}
        onUpdateRenderSettings={(patch) =>
          setRenderSettings((prev) => ({ ...prev, ...patch }))
        }
        sectionConfig={sectionConfig}
        onUpdateSectionConfig={handleUpdateSectionConfig}
        onCreateSectionPlane={handleCreateSectionPlane}
        onDeleteSectionPlane={handleDeleteSectionPlane}
        onGenerate2DSectionSheet={handleGenerate2DSectionSheet}
        onExportPNG={() =>
          exportOrthographicPNG(projectionResult, renderSettings, solids)
        }
        onExportSVG={() => {
          const svgEl = document.getElementById(
            'monge-orthographic-sheet-svg'
          ) as SVGSVGElement | null;
          exportOrthographicSVG(svgEl, renderSettings.sheetTitle);
        }}
        onExportPDF={async () => {
          try {
            await exportOrthographicPDF(projectionResult, renderSettings, null, solids);
          } catch (err) {
            console.error('Errore durante esportazione PDF:', err);
            setExportErrorMessage(
              "Impossibile completare l'esportazione in PDF. Verifica le impostazioni e riprova."
            );
          }
        }}
        onExportJPEG={async () => {
          try {
            await exportOrthographicJPEG(projectionResult, renderSettings, solids);
          } catch (err) {
            console.error('Errore durante esportazione JPEG:', err);
            setExportErrorMessage(
              "Impossibile completare l'esportazione in JPEG. Verifica le impostazioni e riprova."
            );
          }
        }}
        onExportDXF={() => {
          try {
            exportOrthographicDXF(projectionResult, renderSettings);
          } catch (err) {
            console.error('Errore durante esportazione DXF:', err);
            setExportErrorMessage(
              "Impossibile completare l'esportazione in DXF. Verifica le impostazioni e riprova."
            );
          }
        }}
        onExportScenePNG={async () => {
          try {
            const name = solids[0]?.name ? `monge_3d_${solids[0].name}` : 'monge_scena_3d';
            await exportScene3DPNG(name);
          } catch (err) {
            console.error('Errore durante esportazione 3D in PNG:', err);
            setExportErrorMessage("Impossibile esportare l'immagine 3D in PNG. Riprova.");
          }
        }}
        onExportSceneJPEG={async () => {
          try {
            const name = solids[0]?.name ? `monge_3d_${solids[0].name}` : 'monge_scena_3d';
            await exportScene3DJPEG(name, triedroConfig.backgroundColor || '#F1F5F9');
          } catch (err) {
            console.error('Errore durante esportazione 3D in JPEG:', err);
            setExportErrorMessage("Impossibile esportare l'immagine 3D in JPEG. Riprova.");
          }
        }}
        onExportScenePDF={async () => {
          try {
            const name = solids[0]?.name ? `monge_3d_${solids[0].name}` : 'monge_scena_3d';
            await exportScene3DPDF(name);
          } catch (err) {
            console.error('Errore durante esportazione 3D in PDF:', err);
            setExportErrorMessage("Impossibile esportare l'immagine 3D in PDF. Riprova.");
          }
        }}
        onSetCameraView3D={(view) => {
          setCameraPresetTrigger({ view, token: Date.now() });
        }}
        onOpenViewSettings={() => setShowViewSettingsModal(true)}
        onStartUnfold3D={() => {
          setWorkspaceMode('3d');
          setIsObserverMode(false);
          setIsTrueSectionAnimationMode(false);
          setIsUnfoldMode(true);
        }}
        onStartTrueSectionAnimation3D={() => {
          const hasSec = Boolean(
            sectionConfig?.enabled && projectionResult.sectionResult?.hasIntersection
          );
          if (!hasSec) {
            setAppNotification({
              title: 'Sezione non attiva',
              message: "Attiva prima una sezione sul solido per visualizzarne l'animazione.",
              type: 'warning',
            });
            return;
          }
          setWorkspaceMode('3d');
          setIsUnfoldMode(false);
          setIsObserverMode(false);
          setIsTrueSectionAnimationMode(true);
        }}
        hasSection3D={Boolean(
          sectionConfig?.enabled && projectionResult.sectionResult?.hasIntersection
        )}
        onStartObserverMode={() => {
          setWorkspaceMode('3d');
          setIsUnfoldMode(false);
          setIsTrueSectionAnimationMode(false);
          setIsObserverMode(true);
        }}
        zoom2D={zoom2D}
        onZoomIn2D={() =>
          setZoom2D((z) => Math.min(4, Number((z + 0.15).toFixed(2))))
        }
        onZoomOut2D={() =>
          setZoom2D((z) => Math.max(0.3, Number((z - 0.15).toFixed(2))))
        }
        onToggleSheetCustomization={() =>
          setIsSheetCustomizationOpen((v) => !v)
        }
        isSheetCustomizationOpen={isSheetCustomizationOpen}
        is2DPreviewClosed={is2DClosed}
        onToggle2DPreview={handleToggle2D}
        onOpenLineWeightsModal={handleOpenLineWeights}
        onOpenLetteringModal={handleOpenLettering}
        onOpenHatchModal={() => setShowHatchModal(true)}
        hasSection2D={Boolean(
          sectionConfig?.enabled && projectionResult.sectionResult?.hasIntersection
        )}
        onOpenProject={handleOpenProject}
        onSaveProject={handleSaveProject}
        onSaveProjectAs={handleSaveProjectAs}
        onToggleSectionPlane={handleToggleSectionPlane}
        onOpenInfoWindow={() => setShowInfoWindow(true)}
        isInfoWindowOpen={showInfoWindow}
        isPWAInstallable={isPWAInstallable}
        isPWAInstalled={isPWAInstalled}
        onOpenPWAInstall={() => setShowPWAModal(true)}
        onOpenExamModal={handleOpenExamModal}
        isExamModeActive={examConfig.isActive}
        onOpenPromptGenerator={() => setShowPromptGenerator(true)}
        onStartZoomVista2D={() => {
          handleSwitchWorkspaceMode('2d');
          setIsZoomVistaMode(true);
        }}
        isZoomVistaMode={isZoomVistaMode}
      />

      {/* MAIN WORKSPACE BODY: LE DUE VISTE PRINCIPALI (3D vs 2D) */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
        {/* VISTA 3D: VIEWPORT 3D PRINCIPALE + ANTEPRIMA TAVOLA 2D LATERALE CON DIVISORE RIDIMENSIONABILE */}
        {workspaceMode === '3d' && (
          <div
            ref={splitContainerRef}
            className="flex-1 flex flex-col lg:flex-row w-full h-full min-w-0 min-h-0 overflow-hidden select-none relative"
          >
            {/* Viewport 3D Principale (occupa tutto lo spazio se 2D è chiusa, oppure la porzione splitRatio) */}
            <div
              style={{
                width: is2DClosed
                  ? '100%'
                  : isLgScreen
                  ? `${splitRatio * 100}%`
                  : '100%',
                height: is2DClosed
                  ? isLgScreen
                    ? '100%'
                    : 'calc(100% - 28px)'
                  : isLgScreen
                  ? '100%'
                  : `${splitRatio * 100}%`,
                flex: is2DClosed ? '1 1 0%' : 'none',
              }}
              className="min-w-0 min-h-0 relative overflow-hidden shrink-0"
            >
              <TriedroViewport3D
                solids={solids}
                selectedSolidId={selectedSolidId}
                onSelectSolid={setSelectedSolidId}
                onUpdateSolidPosition={handleUpdateSolidPosition}
                triedroConfig={triedroConfig}
                onUpdateTriedroConfig={(patch) =>
                  setTriedroConfig((prev) => ({ ...prev, ...patch }))
                }
                projectionResult={projectionResult}
                onAddSolid={handleAddSolid}
                onDuplicateSolid={handleDuplicateSolid}
                onDeleteSolid={handleDeleteSolid}
                onToggleSolidVisibility={handleToggleSolidVisibility}
                onUpdateSolidName={handleUpdateSolidName}
                onUpdateSolidColor={handleUpdateSolidColor}
                onUpdateSolidParams={handleUpdateSolidParams}
                onUpdateSolidSubtype={handleUpdateSolidSubtype}
                onUpdateCustomVertex={handleUpdateCustomVertex}
                onSelectCustomVertex={handleSelectCustomVertex}
                onAddCustomVertex={handleAddCustomVertex}
                onDeleteCustomVertex={handleDeleteCustomVertex}
                onResetCustomMesh={handleResetCustomMesh}
                onUpdateSolidRotation={handleUpdateSolidRotation}
                onStackSolidOnTopOf={handleStackSolidOnTopOf}
                isSplitView={!is2DClosed}
                sectionConfig={sectionConfig}
                sectionResult={projectionResult.sectionResult}
                onUpdateSectionConfig={handleUpdateSectionConfig}
                onCreateSectionPlane={handleCreateSectionPlane}
                onDeleteSectionPlane={handleDeleteSectionPlane}
                onGenerate2DSectionSheet={handleGenerate2DSectionSheet}
                showCatalog={showCatalogFlyout}
                onCloseCatalog={() => setShowCatalogFlyout(false)}
                showOutliner={showOutlinerFlyout}
                onCloseOutliner={() => setShowOutlinerFlyout(false)}
                showInspector={showInspectorFlyout}
                onCloseInspector={() => setShowInspectorFlyout(false)}
                onScaleSolid={handleScaleSolid}
                inspectorInitialTab={inspectorInitialTab}
                showSectionPanel={showSectionPanel}
                onCloseSectionPanel={() => setShowSectionPanel(false)}
                cameraPresetTrigger={cameraPresetTrigger}
                isUnfoldMode={isUnfoldMode}
                onCloseUnfoldMode={() => setIsUnfoldMode(false)}
                isTrueSectionAnimationMode={isTrueSectionAnimationMode}
                onCloseTrueSectionAnimationMode={() => setIsTrueSectionAnimationMode(false)}
                isObserverMode={isObserverMode}
                onCloseObserverMode={() => setIsObserverMode(false)}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              />

              {/* Comando dedicato galleggiante per ripristinare la Vista 2D quando è completamente chiusa */}
              {is2DClosed && (
                <div className="absolute top-3 right-4 z-20 flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleRestore2D}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900/90 hover:bg-sky-600 text-white text-xs font-semibold rounded-lg shadow-xl border border-sky-500/40 backdrop-blur-md transition-all hover:scale-105 cursor-pointer group"
                    title="Riapri l'anteprima 2D delle proiezioni ortogonali"
                  >
                    <Columns2 className="w-3.5 h-3.5 text-sky-400 group-hover:text-white transition-colors" />
                    <span>Riapri Vista 2D</span>
                  </button>
                </div>
              )}
            </div>

            {/* Divisore Interattivo Ridimensionabile */}
            <div
              onPointerDown={handleSplitDividerPointerDown}
              onClick={is2DClosed ? handleRestore2D : undefined}
              onDoubleClick={is2DClosed ? handleRestore2D : () => setSplitRatio(0.667)}
              style={{ touchAction: 'none' }}
              className={`group relative flex items-center justify-center transition-colors z-30 shrink-0 ${
                is2DClosed
                  ? 'bg-slate-800 hover:bg-sky-600 active:bg-sky-700 cursor-pointer w-full h-8 lg:w-4 lg:h-full hover:shadow-lg border-t lg:border-t-0 lg:border-l border-slate-700/80'
                  : 'bg-slate-300 hover:bg-sky-500 active:bg-sky-600 cursor-row-resize lg:cursor-col-resize w-full h-3.5 lg:w-3.5 lg:h-full'
              }`}
              title={
                is2DClosed
                  ? 'Vista 2D chiusa. Clicca per riaprire la tavola 2D'
                  : "Trascina per ridimensionare Vista 3D e Vista 2D. Trascina verso destra/il basso per chiudere la vista 2D. Doppio clic per ripristinare 2:1"
              }
            >
              {/* Maniglia di presa ergonomica */}
              {is2DClosed ? (
                <>
                  <div className="hidden lg:flex items-center justify-center rounded-full bg-white shadow-md border p-1 border-slate-400 group-hover:border-white group-hover:scale-110">
                    <ChevronLeft className="w-3 h-3 text-slate-700 group-hover:text-sky-600" />
                  </div>
                  <div className="flex lg:hidden items-center gap-1.5 text-xs text-slate-300 group-hover:text-white font-medium select-none px-3">
                    <ChevronUp className="w-3.5 h-3.5 text-sky-400 group-hover:text-white animate-bounce" />
                    <span>Riapri Anteprima Tavola 2D</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center rounded-full bg-white shadow-md border p-0.5 border-slate-300 group-hover:border-sky-400 group-hover:scale-110">
                  <GripVertical className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-600 hidden lg:block" />
                  <GripHorizontal className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-600 lg:hidden" />
                </div>
              )}

              {/* Indicatore visivo della percentuale live durante il drag */}
              {isResizingSplit && (
                <div className="absolute top-12 left-1/2 -translate-x-1/2 px-2.5 py-1 bg-slate-900 text-white text-[11px] font-mono rounded-md shadow-2xl whitespace-nowrap z-50 pointer-events-none border border-white/20">
                  {is2DClosed
                    ? 'Vista 2D Chiusa · 100% Vista 3D'
                    : `3D ${Math.round(splitRatio * 100)}% · 2D ${Math.round(
                        (1 - splitRatio) * 100
                      )}%`}
                </div>
              )}
            </div>

            {/* Anteprima Tavola 2D Laterale (mostrata solo quando lo spazio non è azzerato) */}
            {!is2DClosed && (
              <div
                style={{
                  width: isLgScreen ? `calc(100% - ${splitRatio * 100}%)` : '100%',
                  height: isLgScreen ? '100%' : `calc(100% - ${splitRatio * 100}% - 10px)`,
                  flex: '1 1 0%',
                }}
                className="min-w-0 min-h-[140px] relative overflow-hidden bg-slate-100 flex flex-col"
              >
                {/* Barra superiore compatta dell'anteprima 2D: esclusivamente selettore modalità (A), pulsante Lettere (B), pulsante Chiudi (C) */}
                <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-900 text-white text-[11px] shrink-0 border-b border-slate-800 select-none">
                  <div className="flex items-center gap-2">
                    {/* A. Selettore della modalità di visualizzazione */}
                    <div className="flex items-center gap-1">
                      <select
                        value={
                          renderSettings.visualStyle === 'technical_section'
                            ? 'technical_section'
                            : renderSettings.faceColorsMode ||
                              renderSettings.visualStyle === 'face_colors'
                            ? 'face_colors'
                            : renderSettings.visualStyle === 'technical_bw'
                            ? 'technical_bw'
                            : renderSettings.visualStyle === 'blueprint'
                            ? 'blueprint'
                            : 'standard'
                        }
                        onChange={(e) => {
                          const style = e.target.value as SheetVisualStyle;
                          const isFace = style === 'face_colors';
                          setRenderSettings((prev) => ({
                            ...prev,
                            visualStyle: style,
                            faceColorsMode: isFace,
                          }));
                          setTriedroConfig((prev) => ({
                            ...prev,
                            faceColorsMode: isFace,
                          }));
                        }}
                        className="bg-slate-800 text-slate-200 text-[11px] font-medium px-2 py-0.5 rounded border border-slate-700 hover:border-slate-600 focus:outline-hidden focus:ring-1 focus:ring-sky-500 cursor-pointer transition-colors"
                        title="Modalità grafica dell'anteprima tavola 2D"
                        aria-label="Modalità di visualizzazione"
                      >
                        <option value="technical_section">Sezione tecnica</option>
                        <option value="technical_bw">Bianco e nero</option>
                        <option value="face_colors">Facce colorate</option>
                        <option value="blueprint">Blue printing</option>
                        <option value="standard">Standard</option>
                      </select>
                    </div>

                    {/* B. Pulsante «Lettere» (interruttore ON/OFF) */}
                    <button
                      type="button"
                      onClick={() =>
                        setRenderSettings((prev) => ({
                          ...prev,
                          showVertexLabels: !prev.showVertexLabels,
                        }))
                      }
                      className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer select-none ${
                        renderSettings.showVertexLabels
                          ? 'bg-sky-600 text-white font-semibold shadow-xs ring-1 ring-sky-400/40'
                          : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700'
                      }`}
                      title={
                        renderSettings.showVertexLabels
                          ? 'Lettere vertici: ON (clicca per nasconderle)'
                          : 'Lettere vertici: OFF (clicca per mostrarle)'
                      }
                      aria-pressed={renderSettings.showVertexLabels}
                    >
                      <Type className="w-3.5 h-3.5 shrink-0" />
                      <span>Lettere</span>
                      {renderSettings.showVertexLabels && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      )}
                    </button>
                  </div>

                  {/* C. Pulsante «Chiudi» */}
                  <button
                    type="button"
                    onClick={() => {
                      setLastOpenSplitRatio(
                        splitRatio < 0.94 ? splitRatio : 0.667
                      );
                      setSplitRatio(1.0);
                    }}
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer border border-transparent hover:border-slate-700"
                    title="Chiudi riquadro anteprima tavola 2D"
                    aria-label="Chiudi"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Chiudi</span>
                  </button>
                </div>

                {/* Canvas 2D in anteprima sincronizzata in tempo reale */}
                <div className="flex-1 min-h-0 relative">
                  <OrthographicCanvas2D
                    projection={projectionResult}
                    settings={renderSettings}
                    onUpdateSettings={(patch) =>
                      setRenderSettings((prev) => ({ ...prev, ...patch }))
                    }
                    selectedSolidId={selectedSolidId}
                    onSelectSolid={setSelectedSolidId}
                    solids={solids}
                    compactMode={true}
                    hideInnerToolbar={true}
                    sectionConfig={sectionConfig}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* VISTA 2D: TAVOLA COMPLETA DELLE PROIEZIONI ORTOGONALI A SCHERMO INTERO */}
        {workspaceMode === '2d' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
            {/* Pannello di personalizzazione cartiglio e foglio (se aperto) */}
            {isSheetCustomizationOpen && (
              <SheetCustomizationPanel
                settings={renderSettings}
                onUpdateSettings={(patch) =>
                  setRenderSettings((prev) => ({ ...prev, ...patch }))
                }
                onClose={() => setIsSheetCustomizationOpen(false)}
              />
            )}

            {/* Canvas 2D a pieno schermo con rendering normato e Colori Facce */}
            <div className="flex-1 min-w-0 h-full overflow-hidden relative">
              <OrthographicCanvas2D
                projection={projectionResult}
                settings={renderSettings}
                onUpdateSettings={(patch) =>
                  setRenderSettings((prev) => ({ ...prev, ...patch }))
                }
                selectedSolidId={selectedSolidId}
                onSelectSolid={setSelectedSolidId}
                solids={solids}
                compactMode={false}
                hideInnerToolbar={true}
                onToggleCustomization={() =>
                  setIsSheetCustomizationOpen((v) => !v)
                }
                isCustomizationOpen={isSheetCustomizationOpen}
                examConfig={{ ...examConfig, isActive: false }}
                onOpenExamModal={handleOpenExamModal}
                onDeactivateExam={handleDeactivateExam}
                sectionConfig={sectionConfig}
                isZoomVistaMode={isZoomVistaMode}
                onCloseZoomVistaMode={() => setIsZoomVistaMode(false)}
              />
            </div>
          </div>
        )}

        {/* VISTA AUTONOMA «VERIFICA» (Requisito 1: allo stesso livello di Vista 3D e Vista 2D) */}
        {workspaceMode === 'verifica' && (
          <CadVerificaView
            config={examConfig}
            onUpdateConfig={(patch) =>
              setExamConfig((prev) => ({ ...prev, ...patch }))
            }
            projection={projectionResult}
            solids={solids}
            settings={renderSettings}
            sectionConfig={sectionConfig}
            onNavigateTo3D={() => handleSwitchWorkspaceMode('3d')}
            onNavigateTo2D={() => handleSwitchWorkspaceMode('2d')}
            onNewVerifica={handleNewVerifica}
            onError={(msg) => setExportErrorMessage(msg)}
          />
        )}
      </main>

      {/* BARRA INFERIORE FISSA CAD 3D: VISIBILE ESCLUSIVAMENTE IN MODALITÀ 3D */}
      {workspaceMode === '3d' && (
        <CadBottomBar
          workspaceMode={workspaceMode}
          triedroConfig={triedroConfig}
          onUpdateTriedroConfig={(patch) =>
            setTriedroConfig((prev) => ({ ...prev, ...patch }))
          }
          solids={solids}
          selectedSolidId={selectedSolidId}
          renderSettings={renderSettings}
          onUpdateRenderSettings={(patch) =>
            setRenderSettings((prev) => ({ ...prev, ...patch }))
          }
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
        />
      )}

      {/* BARRA INFERIORE FISSA CAD 2D: VISIBILE ESCLUSIVAMENTE IN MODALITÀ 2D */}
      {workspaceMode === '2d' && (
        <CadBottomBar2D
          renderSettings={renderSettings}
          onUpdateRenderSettings={(patch) =>
            setRenderSettings((prev) => ({ ...prev, ...patch }))
          }
          triedroConfig={triedroConfig}
          onUpdateTriedroConfig={(patch) =>
            setTriedroConfig((prev) => ({ ...prev, ...patch }))
          }
          examConfig={examConfig}
          onOpenExamModal={handleOpenExamModal}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
        />
      )}

      {/* Didactic Presets & Method Guide Modal */}
      <DidacticDrawerModal
        mode={modalMode}
        onClose={() => setModalMode(null)}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onClearScene={handleClearScene}
        solids={solids}
        onImportSolids={handleImportSolids}
        renderSettings={renderSettings}
        onUpdateRenderSettings={(patch) =>
          setRenderSettings((prev) => ({ ...prev, ...patch }))
        }
      />

      {/* 3D Viewport Settings Modal */}
      <CadViewSettingsModal
        isOpen={showViewSettingsModal}
        onClose={() => setShowViewSettingsModal(false)}
        triedroConfig={triedroConfig}
        onUpdateTriedroConfig={(patch) =>
          setTriedroConfig((prev) => ({ ...prev, ...patch }))
        }
      />

      {/* Finestra flottante Spessori Linee Tavola 2D */}
      <Cad2DLineWeightsModal
        isOpen={showLineWeightsModal}
        onClose={() => setShowLineWeightsModal(false)}
        lineWeights={renderSettings.lineWeights}
        showSectionContours={renderSettings.showSectionContours !== false}
        onToggleSectionContours={() =>
          setRenderSettings((prev) => ({
            ...prev,
            showSectionContours: prev.showSectionContours === false,
          }))
        }
        showSectionTraces={renderSettings.showSectionTraces !== false}
        onToggleSectionTraces={() =>
          setRenderSettings((prev) => ({
            ...prev,
            showSectionTraces: prev.showSectionTraces === false,
          }))
        }
        isFront={frontFloatingPanel === 'lineWeights'}
        onFocus={() => setFrontFloatingPanel('lineWeights')}
        onUpdateLineWeights={(patch) =>
          setRenderSettings((prev) => ({
            ...prev,
            lineWeights: {
              ...(prev.lineWeights ?? DEFAULT_LINE_WEIGHTS),
              ...patch,
            },
          }))
        }
      />

      {/* Finestra flottante Tipografia Testi Vertici 2D */}
      <Cad2DLetteringModal
        isOpen={showLetteringModal}
        onClose={() => setShowLetteringModal(false)}
        typography={renderSettings.vertexTypography}
        isFront={frontFloatingPanel === 'lettering'}
        onFocus={() => setFrontFloatingPanel('lettering')}
        onUpdateTypography={(patch) =>
          setRenderSettings((prev) => ({
            ...prev,
            vertexTypography: {
              ...(prev.vertexTypography ?? DEFAULT_VERTEX_TYPOGRAPHY),
              ...patch,
            },
          }))
        }
      />

      {/* Modale Tratteggio Superfici Sezionate 2D */}
      <Cad2DHatchModal
        isOpen={showHatchModal}
        onClose={() => setShowHatchModal(false)}
        hasSection={Boolean(
          sectionConfig?.enabled && projectionResult.sectionResult?.hasIntersection
        )}
        hatchAngleDeg={sectionConfig?.hatchAngleDeg ?? 45}
        hatchLineWidth={
          renderSettings.hatchLineWidth ?? sectionConfig?.hatchLineWidth ?? 0.25
        }
        hatchSpacingMm={sectionConfig?.hatchSpacingMm ?? 3.0}
        onUpdateSectionHatch={(patch) => {
          if (
            patch.hatchAngleDeg !== undefined ||
            patch.hatchSpacingMm !== undefined
          ) {
            handleUpdateSectionConfig({
              ...(patch.hatchAngleDeg !== undefined
                ? { hatchAngleDeg: patch.hatchAngleDeg }
                : {}),
              ...(patch.hatchSpacingMm !== undefined
                ? { hatchSpacingMm: patch.hatchSpacingMm }
                : {}),
            });
          }
          if (patch.hatchLineWidth !== undefined) {
            setRenderSettings((prev) => ({
              ...prev,
              hatchLineWidth: patch.hatchLineWidth,
            }));
          }
        }}
      />

      {/* Finestra flottante «Dimmi cosa devi disegnare»: Generazione automatica da traccia naturale */}
      <CadPromptGeneratorModal
        isOpen={showPromptGenerator}
        onClose={() => setShowPromptGenerator(false)}
        triedroSize={triedroConfig.size}
        onApplyScene={({ solids, sectionConfig, sheetTitle, switchTo2D }) => {
          pushHistorySnapshot();
          setSolids(solids);
          if (solids.length > 0) {
            setSelectedSolidId(solids[0].id);
          }
          setSectionConfig(sectionConfig);
          setRenderSettings((prev) => ({
            ...prev,
            sheetTitle: sheetTitle || prev.sheetTitle,
            visualStyle: sectionConfig ? 'technical_section' : prev.visualStyle,
          }));
          if (switchTo2D) {
            handleSwitchWorkspaceMode('2d');
          }
        }}
        isFront={frontFloatingPanel === 'promptGenerator'}
        onFocus={() => setFrontFloatingPanel('promptGenerator')}
      />

      {/* Finestra INFO: Guida al Metodo di Monge e Informazioni Applicazione con Aggiornamento esclusivo */}
      <CadInfoWindow
        isOpen={showInfoWindow}
        onClose={() => setShowInfoWindow(false)}
        onCheckForUpdate={checkForPWAUpdate}
        onApplyUpdate={applyPWAUpdate}
        isOnline={isPWAOnline}
        needRefresh={needPWARefresh}
      />

      {/* Finestra Modale di Installazione PWA (Multi-piattaforma: Windows, macOS, iOS Safari, Android) */}
      <PWAInstallModal
        isOpen={showPWAModal}
        onClose={() => setShowPWAModal(false)}
        isInstallable={isPWAInstallable}
        isInstalled={isPWAInstalled}
        isIOS={isPWAIOS}
        onInstall={promptPWAInstall}
      />

      {/* Indicatore discreto stato di connettività offline */}
      {!isPWAOnline && (
        <div
          role="status"
          className="fixed bottom-12 left-6 z-[10001] max-w-md bg-slate-900/95 border border-amber-500/70 text-amber-200 p-2.5 px-3.5 rounded-xl shadow-2xl backdrop-blur-md flex items-center gap-2.5 text-xs animate-in fade-in slide-in-from-bottom-2"
        >
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <span className="text-[11px]">
            <strong>Modalità Offline:</strong> tutte le funzioni di geometria 3D, proiezioni 2D ed esportazioni operano normalmente in locale.
          </span>
        </div>
      )}

      {/* Notifica didattica in-app (es. avviso sezione non attiva per animazione) */}
      {appNotification && (
        <div
          role="status"
          className="fixed bottom-12 right-6 z-50 max-w-md bg-slate-900/95 border border-amber-500/80 text-white p-3.5 rounded-lg shadow-2xl backdrop-blur-md flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4"
        >
          <div className="w-2.5 h-2.5 rounded-full bg-amber-400 mt-1 shrink-0 animate-ping" />
          <div className="flex-1 text-xs">
            <div className="font-semibold text-amber-300 mb-0.5">
              {appNotification.title}
            </div>
            <p className="text-slate-300 leading-relaxed">{appNotification.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setAppNotification(null)}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
            aria-label="Chiudi notifica"
          >
            ✕
          </button>
        </div>
      )}

      {/* Notifica di errore esportazione */}
      {exportErrorMessage && (
        <div
          role="alert"
          className="fixed bottom-12 right-6 z-50 max-w-md bg-slate-900 border border-rose-500/80 text-white p-3.5 rounded-lg shadow-2xl backdrop-blur-md flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4"
        >
          <div className="w-2 h-2 rounded-full bg-rose-500 mt-1.5 shrink-0" />
          <div className="flex-1 text-xs">
            <div className="font-semibold text-rose-300 mb-0.5">
              Errore durante l'esportazione
            </div>
            <p className="text-slate-300 leading-relaxed">{exportErrorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setExportErrorMessage(null)}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-white/10 cursor-pointer transition-colors"
            aria-label="Chiudi messaggio di errore"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
