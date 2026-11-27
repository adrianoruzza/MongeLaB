import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  Boxes,
  Check,
  Columns2,
  Compass,
  Copy,
  Cylinder,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  FolderOpen,
  GraduationCap,
  Grid,
  Image,
  Info,
  Layers,
  Maximize,
  Maximize2,
  Minus,
  Palette,
  PenTool,
  Pyramid,
  Rotate3d,
  Save,
  Scissors,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Type,
  UserCheck,
} from 'lucide-react';
import {
  ProjectionRenderSettings,
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SolidInstance,
  SolidSubtype,
  TriedroConfig,
  getSheetFormatSpec,
} from '../types/geometry';
import { TriedroLogo } from './TriedroLogo';
import {
  LetterAIcon,
  HiddenLinesIcon,
  ConstructionLinesIcon,
  SymmetryAxisIcon,
  CompassArcsIcon,
  Line45Icon,
  DimensionsIcon,
  TitleBlockIcon,
} from './TechnicalIcons2D';

// Dedicated floating portal layer for drop-down menus
// Renders directly into document.body at z-[9999] to prevent clipping by overflow containers
// and guarantee priority above 3D/2D viewports, WebGL, SVG, splitters and toolbars.
interface CadMenuPortalProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  widthClass?: string;
  className?: string;
  children: React.ReactNode;
}

const CadMenuPortal: React.FC<CadMenuPortalProps> = ({
  isOpen,
  anchorEl,
  onClose,
  widthClass = 'w-68',
  className = '',
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  const calculateStyle = useCallback((): React.CSSProperties | null => {
    if (!anchorEl || typeof window === 'undefined') return null;
    const rect = anchorEl.getBoundingClientRect();
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;
    const padding = 8;

    // Use measured dimensions if available, otherwise sensible defaults
    const menuWidth = menuRef.current?.offsetWidth || 270;
    const menuHeight = menuRef.current?.offsetHeight || 260;

    // 1. Horizontal positioning with viewport boundary collision prevention
    let left = rect.left;
    if (left + menuWidth > windowWidth - padding) {
      left = Math.max(padding, windowWidth - menuWidth - padding);
    }
    if (left < padding) {
      left = padding;
    }

    // 2. Vertical positioning: space availability check
    const spaceBelow = windowHeight - rect.bottom - padding;
    const spaceAbove = rect.top - padding;

    // If space below cannot fit the menu (or is cramped < 180px) and there's more space above, open upwards
    const opensUpward = (spaceBelow < menuHeight || spaceBelow < 180) && spaceAbove > spaceBelow;

    if (opensUpward) {
      const maxHeight = Math.min(spaceAbove - 4, 520);
      return {
        position: 'fixed',
        zIndex: 9999,
        bottom: `${windowHeight - rect.top + 2}px`,
        left: `${left}px`,
        maxHeight: `${Math.max(140, maxHeight)}px`,
      };
    } else {
      const maxHeight = Math.min(spaceBelow - 4, 560);
      return {
        position: 'fixed',
        zIndex: 9999,
        top: `${rect.bottom + 2}px`,
        left: `${left}px`,
        maxHeight: `${Math.max(140, maxHeight)}px`,
      };
    }
  }, [anchorEl]);

  const [positionStyle, setPositionStyle] = useState<React.CSSProperties | null>(() => {
    return calculateStyle();
  });

  const updatePosition = useCallback(() => {
    const nextStyle = calculateStyle();
    if (nextStyle) {
      setPositionStyle(nextStyle);
    }
  }, [calculateStyle]);

  useLayoutEffect(() => {
    if (isOpen && anchorEl) {
      updatePosition();
    }
  }, [isOpen, anchorEl, updatePosition]);

  useEffect(() => {
    if (isOpen && anchorEl) {
      updatePosition();
    }
  }, [isOpen, anchorEl, updatePosition, children]);

  useEffect(() => {
    if (!isOpen) return;

    const handleUpdate = () => {
      updatePosition();
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Clicked inside this menu or any menu portal element: keep open so command executes
      if (
        menuRef.current?.contains(target) ||
        target.closest?.('[data-cad-menu-portal]')
      ) {
        return;
      }
      // Clicked the trigger button: button's own click handler handles toggle
      if (anchorEl && anchorEl.contains(target)) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorEl, onClose, updatePosition]);

  if (!isOpen || !anchorEl || typeof document === 'undefined') return null;

  const currentStyle = positionStyle || calculateStyle() || {
    position: 'fixed',
    zIndex: 9999,
    top: 36,
    left: 8,
  };

  return createPortal(
    <div
      ref={menuRef}
      data-cad-menu-portal="true"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        ...currentStyle,
        maxWidth: 'calc(100vw - 16px)',
        pointerEvents: 'auto',
      }}
      className={`bg-slate-900 border border-slate-700/90 rounded-md shadow-2xl shadow-black/80 py-1 text-slate-200 text-xs select-none overflow-y-auto animate-in fade-in-50 zoom-in-95 duration-100 ring-1 ring-white/10 ${widthClass} ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};

interface CadMenuBarAndToolbarProps {
  workspaceMode: '3d' | '2d' | 'verifica';
  onSetWorkspaceMode: (mode: '3d' | '2d' | 'verifica') => void;
  onNewVerifica?: () => void;
  solids: SolidInstance[];
  selectedSolidId: string | null;
  onSelectSolid: (id: string | null) => void;
  onAddSolid: (subtype: SolidSubtype) => void;
  onAddFamilySolid?: (family: 'prism' | 'pyramid' | 'rotation' | 'custom') => void;
  onDuplicateSolid: (id: string) => void;
  onDeleteSolid: (id: string) => void;
  onToggleSolidVisibility?: (id: string) => void;
  onOpenOutliner: () => void;
  onOpenCatalog: () => void;
  onOpenInspector: (tab?: 'dims' | 'transform' | 'scale') => void;
  onOpenSectionPanel: () => void;
  onOpenPresetsModal: () => void;
  onOpenGuideModal: () => void;
  onOpenPromptGenerator?: () => void;
  onClearScene: () => void;
  triedroConfig: TriedroConfig;
  onUpdateTriedroConfig: (patch: Partial<TriedroConfig>) => void;
  renderSettings: ProjectionRenderSettings;
  onUpdateRenderSettings: (patch: Partial<ProjectionRenderSettings>) => void;
  sectionConfig: SectionPlaneConfig | null;
  onUpdateSectionConfig: (patch: Partial<SectionPlaneConfig>) => void;
  onCreateSectionPlane: (preset?: SectionPlaneOrientation) => void;
  onDeleteSectionPlane: () => void;
  onGenerate2DSectionSheet: () => void;
  onExportPNG: () => void;
  onExportSVG?: () => void;
  onExportPDF?: () => void;
  onExportJPEG?: () => void;
  onExportDXF?: () => void;
  onExportScenePNG?: () => void;
  onExportSceneJPEG?: () => void;
  onExportScenePDF?: () => void;
  onSetCameraView3D?: (view: 'iso' | 'PV' | 'PO' | 'PL') => void;
  onOpenViewSettings?: () => void;
  onStartUnfold3D?: () => void;
  onStartTrueSectionAnimation3D?: () => void;
  hasSection3D?: boolean;
  onStartObserverMode?: () => void;
  onResetView2D?: () => void;
  zoom2D?: number;
  onZoomIn2D?: () => void;
  onZoomOut2D?: () => void;
  onToggleSheetCustomization?: () => void;
  isSheetCustomizationOpen?: boolean;
  is2DPreviewClosed?: boolean;
  onToggle2DPreview?: () => void;
  onOpenLineWeightsModal?: () => void;
  onOpenLetteringModal?: () => void;
  onOpenHatchModal?: () => void;
  hasSection2D?: boolean;
  onOpenProject?: () => void;
  onSaveProject?: () => void;
  onSaveProjectAs?: () => void;
  onOpenInfoWindow?: () => void;
  isInfoWindowOpen?: boolean;
  onToggleSectionPlane?: () => void;
  isPWAInstallable?: boolean;
  isPWAInstalled?: boolean;
  onOpenPWAInstall?: () => void;
  onOpenExamModal?: () => void;
  isExamModeActive?: boolean;
  onStartZoomVista2D?: () => void;
  isZoomVistaMode?: boolean;
}

export const CadMenuBarAndToolbar: React.FC<CadMenuBarAndToolbarProps> = ({
  workspaceMode,
  onSetWorkspaceMode,
  solids,
  selectedSolidId,
  onSelectSolid,
  onAddSolid,
  onAddFamilySolid,
  onDuplicateSolid,
  onDeleteSolid,
  onToggleSolidVisibility,
  onOpenOutliner,
  onOpenCatalog,
  onOpenInspector,
  onOpenSectionPanel,
  onOpenPresetsModal,
  onOpenGuideModal,
  onOpenPromptGenerator,
  onClearScene,
  triedroConfig,
  onUpdateTriedroConfig,
  renderSettings,
  onUpdateRenderSettings,
  sectionConfig,
  onUpdateSectionConfig,
  onCreateSectionPlane,
  onDeleteSectionPlane,
  onGenerate2DSectionSheet,
  onExportPNG,
  onExportSVG,
  onExportPDF,
  onExportJPEG,
  onExportDXF,
  onExportScenePNG,
  onExportSceneJPEG,
  onExportScenePDF,
  onSetCameraView3D,
  onOpenViewSettings,
  onStartUnfold3D,
  onStartTrueSectionAnimation3D,
  hasSection3D = false,
  onStartObserverMode,
  onResetView2D,
  zoom2D = 1,
  onZoomIn2D,
  onZoomOut2D,
  onToggleSheetCustomization,
  isSheetCustomizationOpen = false,
  is2DPreviewClosed = false,
  onToggle2DPreview,
  onOpenLineWeightsModal,
  onOpenLetteringModal,
  onOpenHatchModal,
  hasSection2D = false,
  onOpenProject,
  onSaveProject,
  onSaveProjectAs,
  onOpenInfoWindow,
  isInfoWindowOpen = false,
  onToggleSectionPlane,
  isPWAInstallable = false,
  isPWAInstalled = false,
  onOpenPWAInstall,
  onOpenExamModal,
  isExamModeActive = false,
  onStartZoomVista2D,
  isZoomVistaMode = false,
}) => {
  // Active drop-down menu ID
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const setButtonRef = useCallback(
    (id: string) => (el: HTMLButtonElement | null) => {
      buttonRefs.current[id] = el;
    },
    []
  );

  // Close menus on outside click or global Escape
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDropdowns();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const selectedSolid = solids.find((s) => s.id === selectedSolidId);
  const sheetSpec = getSheetFormatSpec(renderSettings.sheetFormat ?? 'A4_landscape');
  const isFaceColorsActive =
    renderSettings.visualStyle === 'face_colors' ||
    triedroConfig.faceColorsMode === true;

  const activeVisualStyle:
    | 'technical_section'
    | 'face_colors'
    | 'technical_bw'
    | 'standard'
    | 'blueprint'
    | 'wireframe'
    | 'semi_transparent' =
    renderSettings.visualStyle === 'technical_section'
      ? 'technical_section'
      : renderSettings.visualStyle === 'face_colors'
      ? 'face_colors'
      : renderSettings.visualStyle === 'technical_bw'
      ? 'technical_bw'
      : renderSettings.visualStyle === 'blueprint'
      ? 'blueprint'
      : renderSettings.visualStyle === 'wireframe'
      ? 'wireframe'
      : renderSettings.visualStyle === 'semi_transparent'
      ? 'semi_transparent'
      : 'standard';

  const isSectionPresent = Boolean(
    hasSection2D || (sectionConfig && sectionConfig.enabled)
  );

  const handleSelectVisualStyle = (
    style:
      | 'technical_section'
      | 'face_colors'
      | 'technical_bw'
      | 'standard'
      | 'blueprint'
      | 'wireframe'
      | 'semi_transparent'
  ) => {
    const isFace = style === 'face_colors';
    onUpdateTriedroConfig({
      faceColorsMode: isFace,
      visualStyle: style,
    });
    onUpdateRenderSettings({
      visualStyle: style,
      faceColorsMode: isFace,
    });
  };

  const toggleFaceColors = () => {
    const nextState = !isFaceColorsActive;
    handleSelectVisualStyle(nextState ? 'face_colors' : 'standard');
  };

  const handleMenuClick = (menuId: string) => {
    setOpenMenu((prev) => (prev === menuId ? null : menuId));
  };

  const handleMenuHover = (menuId: string) => {
    if (openMenu !== null && openMenu !== menuId) {
      setOpenMenu(menuId);
    }
  };

  const closeDropdowns = () => {
    setOpenMenu(null);
  };

  return (
    <header
      ref={menuBarRef}
      className="flex flex-col md:flex-row md:items-center md:justify-between bg-slate-950 border-b border-white/10 text-xs text-slate-200 select-none shrink-0 z-30 w-full"
    >
      {/* 1. SEZIONE MENU PRINCIPALI: TUTTI I COMANDI IN UN'UNICA RIGA COMPATTA */}
      <div className="flex items-center w-full md:w-auto px-1 sm:px-3 py-0.5 sm:py-1 gap-x-0.5 sm:gap-x-1.5 min-w-0 overflow-x-auto scrollbar-none">
        {/* Logo CAD M nel Triedro: su smartphone solo icona, su desktop con scritta MongeLab */}
        <div
          onClick={() => onSetWorkspaceMode('3d')}
          className="flex items-center gap-1 sm:gap-2 pr-0.5 shrink-0 cursor-pointer group"
          title="MongeLab · Laboratorio CAD di Disegno Tecnico e Proiezioni Ortogonali"
        >
          <div className="w-5.5 h-5.5 sm:w-7 sm:h-7 rounded bg-slate-900 border border-slate-700/80 flex items-center justify-center p-0.5 shadow-xs group-hover:border-sky-500/70 transition-colors">
            <TriedroLogo className="w-4 h-4 sm:w-5.5 sm:h-5.5" />
          </div>
          <span className="hidden md:inline font-display font-bold text-xs sm:text-sm tracking-tight text-white group-hover:text-sky-300 transition-colors">
            MongeLab
          </span>
        </div>

        {/* Separatore verticale minimale su desktop */}
        <div className="hidden md:block h-4 w-px bg-white/15 mx-0.5 shrink-0" />

        {/* Elenco comandi menu: contenuti in un'unica riga compatta con comandi a sinistra e scorciatoie a destra */}
        <nav className="flex items-center gap-0.5 sm:gap-1 text-[11px] font-sans flex-1 md:flex-initial min-w-0" aria-label="Menu comandi principali">
            {workspaceMode === '3d' ? (
              /* ====== MENUS VISTA 3D ====== */
              <>
              {/* MENU FILE */}
              <div className="relative">
                <button
                  ref={setButtonRef('file3d')}
                  type="button"
                  onClick={() => handleMenuClick('file3d')}
                  onMouseEnter={() => handleMenuHover('file3d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'file3d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  FILE
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'file3d'}
                  anchorEl={buttonRefs.current['file3d']}
                  onClose={closeDropdowns}
                  widthClass="w-68"
                >
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenProject?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-medium"
                    title="Apri un progetto di lavoro MongeLab precedentemente salvato"
                  >
                    <span className="flex items-center gap-2">
                      <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                      <span>Apri</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">.mongelab</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSaveProject?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-medium"
                    title="Salva le modifiche al progetto corrente"
                  >
                    <span className="flex items-center gap-2">
                      <Save className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Salva</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSaveProjectAs?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-medium"
                    title="Crea e salva una nuova copia del progetto completo con un altro nome"
                  >
                    <span className="flex items-center gap-2">
                      <Copy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Salva con nome</span>
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onClearScene();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-slate-400" />
                      <span>Nuova Scena (Svuota Tutto)</span>
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onExportScenePNG) {
                        onExportScenePNG();
                      } else {
                        onExportPNG();
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title="Esporta un'immagine raster PNG della scena 3D corrente"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Esporta in PNG</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onExportSceneJPEG) {
                        onExportSceneJPEG();
                      } else if (onExportJPEG) {
                        onExportJPEG();
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title="Esporta un'immagine raster JPEG ad alta definizione della scena 3D corrente"
                  >
                    <span className="flex items-center gap-2">
                      <Image className="w-3.5 h-3.5 text-sky-400" />
                      <span>Esporta in JPEG</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onExportScenePDF) {
                        onExportScenePDF();
                      } else if (onExportPDF) {
                        onExportPDF();
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title="Genera un documento PDF contenente l'inquadratura 3D corrente"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-rose-400" />
                      <span>Esporta in PDF</span>
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* MENU VISUALIZZA */}
              <div className="relative">
                <button
                  ref={setButtonRef('view3d')}
                  type="button"
                  onClick={() => handleMenuClick('view3d')}
                  onMouseEnter={() => handleMenuHover('view3d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'view3d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  VISUALIZZA
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'view3d'}
                  anchorEl={buttonRefs.current['view3d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSetCameraView3D?.('iso');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 text-sky-400" />
                      <span>Vista 3D</span>
                    </span>
                    <span className="text-[10px] text-slate-400">3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSetCameraView3D?.('PO');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      <span>Vista dall&apos;Alto (P.O. - Pianta)</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">PO</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSetCameraView3D?.('PV');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      <span>Vista Frontale (P.V. - Prospetto)</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">PV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSetCameraView3D?.('PL');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      <span>Vista Laterale Sinistra (P.L. - Profilo)</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">PL</span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onStartUnfold3D?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-semibold text-amber-300 hover:text-white group"
                  >
                    <span className="flex items-center gap-2">
                      <Film className="w-3.5 h-3.5 text-amber-400 group-hover:text-white" />
                      <span>Sviluppo 3D</span>
                    </span>
                    <span className="text-[10px] bg-amber-500/20 text-amber-300 group-hover:bg-white/20 group-hover:text-white px-1.5 py-0.5 rounded font-mono">
                      Animazione
                    </span>
                  </button>
                  {/* Animaz. Vera Forma Sezione (posizionato immediatamente sotto Sviluppo 3D) */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onStartTrueSectionAnimation3D?.();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left font-semibold group ${
                      hasSection3D
                        ? 'hover:bg-sky-600 hover:text-white text-rose-300 hover:text-white'
                        : 'text-slate-400 hover:bg-white/5 opacity-70'
                    }`}
                    title={
                      hasSection3D
                        ? 'Animazione didattica combinata: Sviluppo 3D + Ribaltamento piano secante per la Vera Forma'
                        : 'Attiva prima una sezione sul solido per visualizzarne l\'animazione'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Rotate3d className={`w-3.5 h-3.5 ${hasSection3D ? 'text-rose-400 group-hover:text-white' : 'text-slate-400'}`} />
                      <span>Animaz. Vera Forma Sezione</span>
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        hasSection3D
                          ? 'bg-rose-500/20 text-rose-300 group-hover:bg-white/20 group-hover:text-white'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      Didattica
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onStartObserverMode?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-semibold text-sky-300 hover:text-white group"
                  >
                    <span className="flex items-center gap-2">
                      <UserCheck className="w-3.5 h-3.5 text-sky-400 group-hover:text-white" />
                      <span>Modalità osservatore</span>
                    </span>
                    <span className="text-[10px] bg-sky-500/20 text-sky-300 group-hover:bg-white/20 group-hover:text-white px-1.5 py-0.5 rounded font-mono">
                      Didattica
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  {/* I 5 CONTROLLI ON/OFF DEGLI ELEMENTI SCENA 3D (MENU SEMPRE APERTO DURANTE LE SELEZIONI) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({ showPO: !triedroConfig.showPO });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Piano orizzontale</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.showPO
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.showPO ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({ showPV: !triedroConfig.showPV });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Piano verticale</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.showPV
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.showPV ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({ showPL: !triedroConfig.showPL });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Piano laterale</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.showPL
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.showPL ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({ showGrid: !triedroConfig.showGrid });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Griglia del triedro</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.showGrid
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.showGrid ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({
                        show3DProjectorRays: !triedroConfig.show3DProjectorRays,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Raggi proiettanti 3D</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.show3DProjectorRays
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.show3DProjectorRays ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  {/* Quote dimensionali 3D (Requisito 1) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTriedroConfig({
                        showDimensions: !triedroConfig.showDimensions,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600/30 transition-colors cursor-pointer text-left group"
                  >
                    <span className="font-medium text-slate-200 group-hover:text-white">Quote dimensionali</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        triedroConfig.showDimensions
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {triedroConfig.showDimensions ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    Modalità Visualizzazione Solidi
                  </div>
                  {/* 1. Facce colorate */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('face_colors');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'face_colors'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Palette className="w-3.5 h-3.5 text-amber-400" />
                      <span>Facce colorate</span>
                    </span>
                    {activeVisualStyle === 'face_colors' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  {/* 2. Standard */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('standard');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'standard'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Standard</span>
                    </span>
                    {activeVisualStyle === 'standard' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  {/* 3. Bianco e nero */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('technical_bw');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'technical_bw'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sun className="w-3.5 h-3.5 text-slate-300" />
                      <span>Bianco e nero</span>
                    </span>
                    {activeVisualStyle === 'technical_bw' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  {/* 4. Blue printing */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('blueprint');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'blueprint'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-sky-400" />
                      <span>Blue printing</span>
                    </span>
                    {activeVisualStyle === 'blueprint' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  {/* 5. Wireframe */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('wireframe');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'wireframe'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Box className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Wireframe</span>
                    </span>
                    {activeVisualStyle === 'wireframe' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  {/* 6. Semitrasparente */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      handleSelectVisualStyle('semi_transparent');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'semi_transparent'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Semitrasparente</span>
                    </span>
                    {activeVisualStyle === 'semi_transparent' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>

                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onToggle2DPreview?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-medium"
                  >
                    <span className="flex items-center gap-2">
                      <Columns2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Anteprima Tavola 2D (Affiancata)</span>
                    </span>
                    {!is2DPreviewClosed && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenViewSettings?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-sky-300 hover:text-white font-medium"
                  >
                    <span className="flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-sky-400" />
                      <span>Modifica impostazioni vista 3D</span>
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* MENU INSERISCI */}
              <div className="relative">
                <button
                  ref={setButtonRef('insert3d')}
                  type="button"
                  onClick={() => handleMenuClick('insert3d')}
                  onMouseEnter={() => handleMenuHover('insert3d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'insert3d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  INSERISCI
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'insert3d'}
                  anchorEl={buttonRefs.current['insert3d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  {/* Dimmi cosa devi disegnare: Generazione automatica da traccia testuale */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenPromptGenerator?.();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group border-b border-white/10"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-amber-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Sparkles className="w-4 h-4 text-amber-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white flex items-center gap-1.5">
                          <span>Dimmi cosa devi disegnare</span>
                        </div>
                        <div className="text-[10px] text-slate-400 group-hover:text-amber-100">
                          Genera tavola da traccia naturale
                        </div>
                      </div>
                    </span>
                  </button>

                  {/* Libreria Forme Geometriche */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenCatalog();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-indigo-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Boxes className="w-4 h-4 text-indigo-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Libreria forme geometriche...</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-indigo-100">Catalogo completo dei solidi</div>
                      </div>
                    </span>
                  </button>

                  {/* Preimpostazioni della scena */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenPresetsModal();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-amber-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Layers className="w-4 h-4 text-amber-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Preimpostazioni della scena...</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-amber-100">Composizioni ed esercizi guidati</div>
                      </div>
                    </span>
                  </button>

                  <div className="h-px bg-white/10 my-1" />

                  {/* 1. PRISMA */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onAddFamilySolid) {
                        onAddFamilySolid('prism');
                      } else {
                        onAddSolid('prism_hexagonal');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-sky-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Box className="w-4 h-4 text-sky-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Prisma</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-sky-100">Base poligonale a N lati</div>
                      </div>
                    </span>
                  </button>

                  {/* 2. PIRAMIDE */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onAddFamilySolid) {
                        onAddFamilySolid('pyramid');
                      } else {
                        onAddSolid('pyramid_quadrangular');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-amber-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Pyramid className="w-4 h-4 text-amber-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Piramide</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-amber-100">Base poligonale con cuspide</div>
                      </div>
                    </span>
                  </button>

                  {/* 3. SOLIDO DI ROTAZIONE */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onAddFamilySolid) {
                        onAddFamilySolid('rotation');
                      } else {
                        onAddSolid('cylinder');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-emerald-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Cylinder className="w-4 h-4 text-emerald-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Solido di rotazione</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-emerald-100">Cilindro / cono a simmetria assiale</div>
                      </div>
                    </span>
                  </button>

                  {/* 4. FORMA A PIACERE */}
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onAddFamilySolid) {
                        onAddFamilySolid('custom');
                      } else {
                        onAddSolid('custom_polyhedron');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left group"
                  >
                    <span className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded bg-purple-500/20 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                        <Sparkles className="w-4 h-4 text-purple-400 group-hover:text-white" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs leading-tight text-white">Forma a piacere</div>
                        <div className="text-[10px] text-slate-400 group-hover:text-purple-100">Poliedro 3D a geometria libera</div>
                      </div>
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* MENU MODIFICA */}
              <div className="relative">
                <button
                  ref={setButtonRef('edit3d')}
                  type="button"
                  onClick={() => handleMenuClick('edit3d')}
                  onMouseEnter={() => handleMenuHover('edit3d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'edit3d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  MODIFICA
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'edit3d'}
                  anchorEl={buttonRefs.current['edit3d']}
                  onClose={closeDropdowns}
                  widthClass="w-64"
                >
                  {/* Proprietà solido (Requisito 1: Scala solido rimosso da Modifica, accessibile in Proprietà solido) */}
                  <button
                    type="button"
                    disabled={!selectedSolid}
                    onClick={() => {
                      closeDropdowns();
                      onOpenInspector('dims');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed group"
                  >
                    <span className="flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-sky-400 group-hover:text-white" />
                      <span>Proprietà solido</span>
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenOutliner();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-sky-400" />
                      <span>Gestione Solidi</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSolid}
                    onClick={() => {
                      closeDropdowns();
                      if (selectedSolidId) onDuplicateSolid(selectedSolidId);
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="flex items-center gap-2">
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>Duplica Solido</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Ctrl+D</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSolid}
                    onClick={() => {
                      closeDropdowns();
                      if (selectedSolidId) onDeleteSolid(selectedSolidId);
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-red-600 hover:text-white transition-colors cursor-pointer text-left disabled:opacity-40 disabled:cursor-not-allowed text-red-300"
                  >
                    <span className="flex items-center gap-2">
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Elimina Solido</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Canc</span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSelectSolid(null);
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>Deseleziona Tutto</span>
                    <span className="text-[10px] text-slate-400">Esc</span>
                  </button>
                </CadMenuPortal>
              </div>



              {/* MENU SEZIONE */}
              <div className="relative">
                <button
                  ref={setButtonRef('section3d')}
                  type="button"
                  onClick={() => handleMenuClick('section3d')}
                  onMouseEnter={() => handleMenuHover('section3d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'section3d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  SEZIONE
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'section3d'}
                  anchorEl={buttonRefs.current['section3d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      if (onToggleSectionPlane) {
                        onToggleSectionPlane();
                      } else if (sectionConfig?.enabled) {
                        onDeleteSectionPlane();
                      } else {
                        onCreateSectionPlane('horizontal');
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left font-semibold group"
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-pink-400" />
                      <span>Attiva/Disattiva piano di sezione</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        sectionConfig?.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {sectionConfig?.enabled ? 'ATTIVO' : 'DISATTIVO'}
                    </span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onCreateSectionPlane('horizontal');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>Sezione Orizzontale (parallela a P.O.)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onCreateSectionPlane('vertical_front');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>Sezione Frontale (parallela a P.V.)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onCreateSectionPlane('vertical_profile');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>Sezione Laterale (parallela a P.L.)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onCreateSectionPlane('inclined');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>Sezione Inclinata (30°)</span>
                  </button>
                  <div className="h-px bg-white/10 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onOpenSectionPanel();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-pink-300"
                  >
                    <span className="flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Pannello Controllo Sezione...</span>
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* GRUPPO INFO E MODELLI: spostati tutto a destra su mobile (ml-auto) */}
              <div className="flex items-center gap-0.5 sm:gap-1 ml-auto md:ml-0 shrink-0">
                {/* PULSANTE INFO NELLA BARRA SUPERIORE (icona su smartphone, icona + testo su desktop) */}
                <button
                  type="button"
                  onClick={() => {
                    closeDropdowns();
                    onOpenInfoWindow?.();
                  }}
                  className={`p-1 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center gap-1 ${
                    isInfoWindowOpen
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                  title="Informazioni sull'applicazione e Guida al Metodo di Monge"
                  aria-label="Informazioni"
                >
                  <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="hidden md:inline">INFO</span>
                </button>

                {/* Pulsante rapido Modelli (solo icona su smartphone, visibile sulla stessa riga a destra) */}
                <button
                  type="button"
                  onClick={onOpenPresetsModal}
                  className="p-1 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex md:hidden items-center justify-center gap-1 text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15"
                  title="Composizioni didattiche ed esercizi geometrici guidati"
                  aria-label="Modelli e composizioni"
                >
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </button>
              </div>

            </>
          ) : (
            /* ====== MENUS VISTA 2D ====== */
            <>
              {/* MENU FILE 2D */}
              <div className="relative">
                <button
                  ref={setButtonRef('file2d')}
                  type="button"
                  onClick={() => handleMenuClick('file2d')}
                  onMouseEnter={() => handleMenuHover('file2d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'file2d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  FILE
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'file2d'}
                  anchorEl={buttonRefs.current['file2d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  {/* Sezione Esportazione Tavola Tecnica 2D */}
                  <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    Esporta Tavola Tecnica
                  </div>

                  {onExportPDF && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns();
                        onExportPDF();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-rose-300 font-medium"
                      title="Esporta la tavola tecnica in formato PDF (vettoriale per stampa A4/A3)"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-rose-400" />
                        <span>Esporta in PDF</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">PDF</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onExportPNG();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-emerald-300 font-medium"
                    title="Esporta la tavola tecnica in formato PNG ad alta risoluzione"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Esporta in PNG</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">PNG</span>
                  </button>

                  {onExportJPEG && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns();
                        onExportJPEG();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-amber-300 font-medium"
                      title="Esporta la tavola tecnica in formato JPEG ad alta risoluzione (300 DPI)"
                    >
                      <span className="flex items-center gap-2">
                        <Image className="w-3.5 h-3.5 text-amber-400" />
                        <span>Esporta in JPEG</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">JPG</span>
                    </button>
                  )}

                  {onExportDXF && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns();
                        onExportDXF();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-cyan-300 font-medium"
                      title="Esporta le proiezioni ortogonali in formato DXF per software CAD (AutoCAD, LibreCAD, QCAD)"
                    >
                      <span className="flex items-center gap-2">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Esporta in DXF</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">CAD</span>
                    </button>
                  )}

                  {onExportSVG && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns();
                        onExportSVG();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-sky-300 font-medium"
                      title="Esporta il tracciato vettoriale della tavola tecnica in formato SVG (in scala reale)"
                    >
                      <span className="flex items-center gap-2">
                        <FileCode2 className="w-3.5 h-3.5 text-sky-400" />
                        <span>Esporta in SVG</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">SVG</span>
                    </button>
                  )}

                  <div className="h-px bg-white/10 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onSetWorkspaceMode('3d');
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Box className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Torna alla Vista 3D</span>
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* MENU VISUALIZZA 2D */}
              <div className="relative">
                <button
                  ref={setButtonRef('view2d')}
                  type="button"
                  onClick={() => handleMenuClick('view2d')}
                  onMouseEnter={() => handleMenuHover('view2d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'view2d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  VISUALIZZA
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'view2d'}
                  anchorEl={buttonRefs.current['view2d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  {/* 1. Modalità di Visualizzazione della Tavola 2D */}
                  <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    Modalità di Visualizzazione
                  </div>

                  {/* S. Sezione tecnica */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectVisualStyle('technical_section');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'technical_section'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-rose-400" />
                      <span>Sezione tecnica</span>
                    </span>
                    {activeVisualStyle === 'technical_section' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* A. Facce colorate */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectVisualStyle('face_colors');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'face_colors'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Palette className="w-3.5 h-3.5 text-amber-400" />
                      <span>Facce colorate</span>
                    </span>
                    {activeVisualStyle === 'face_colors' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* B. Bianco e nero */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectVisualStyle('technical_bw');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'technical_bw'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sun className="w-3.5 h-3.5 text-slate-300" />
                      <span>Bianco e nero</span>
                    </span>
                    {activeVisualStyle === 'technical_bw' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* C. Standard */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectVisualStyle('standard');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'standard'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Standard</span>
                    </span>
                    {activeVisualStyle === 'standard' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* D. Blue printing */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectVisualStyle('blueprint');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      activeVisualStyle === 'blueprint'
                        ? 'bg-sky-600/30 text-sky-200 font-medium'
                        : 'hover:bg-sky-600 hover:text-white text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Eye className="w-3.5 h-3.5 text-sky-400" />
                      <span>Blue printing</span>
                    </span>
                    {activeVisualStyle === 'blueprint' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="h-px bg-white/10 my-1" />

                  {/* Comando «Vera forma della sezione» con Interruttore ON/OFF */}
                  <button
                    type="button"
                    disabled={!isSectionPresent}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isSectionPresent) return;
                      onUpdateRenderSettings({
                        showTrueSectionShape: !renderSettings.showTrueSectionShape,
                      });
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors text-left ${
                      isSectionPresent
                        ? 'hover:bg-sky-600 hover:text-white cursor-pointer'
                        : 'opacity-40 cursor-not-allowed text-slate-500'
                    }`}
                    title={
                      !isSectionPresent
                        ? 'Disponibile solo quando nella composizione è presente una sezione generata da un piano secante'
                        : renderSettings.showTrueSectionShape
                        ? 'Nascondi la vera forma della sezione ribaltata'
                        : 'Mostra la vera forma della sezione (ribaltamento del piano secante in vera grandezza)'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Compass className={`w-3.5 h-3.5 ${isSectionPresent ? 'text-indigo-400' : 'text-slate-500'}`} />
                      <span>Vera forma della sezione</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        !isSectionPresent
                          ? 'bg-slate-800 text-slate-500 border border-slate-700'
                          : renderSettings.showTrueSectionShape
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {isSectionPresent && renderSettings.showTrueSectionShape ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Comando «Porzione di solido sezionata» con Interruttore ON/OFF uniforme */}
                  <button
                    type="button"
                    disabled={!isSectionPresent}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isSectionPresent) return;
                      onUpdateRenderSettings({
                        showSectionedPart: !renderSettings.showSectionedPart,
                      });
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors text-left ${
                      isSectionPresent
                        ? 'hover:bg-sky-600 hover:text-white cursor-pointer'
                        : 'opacity-40 cursor-not-allowed text-slate-500'
                    }`}
                    title={
                      !isSectionPresent
                        ? 'Disponibile solo quando è attiva una sezione nella vista 2D'
                        : renderSettings.showSectionedPart
                        ? 'Nascondi la porzione di solido sezionata'
                        : 'Visualizza la porzione del solido interessata dal taglio con linee leggere e discrete'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className={`w-3.5 h-3.5 ${isSectionPresent ? 'text-rose-400' : 'text-slate-500'}`} />
                      <span>Porzione di solido sezionata</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        !isSectionPresent
                          ? 'bg-slate-800 text-slate-500 border border-slate-700'
                          : renderSettings.showSectionedPart
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {isSectionPresent && renderSettings.showSectionedPart ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 2. Griglia Millimetrica 2D con Interruttore ON/OFF */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({ showGrid2D: !renderSettings.showGrid2D });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showGrid2D
                        ? 'Disattiva griglia millimetrica 2D e linee di confine'
                        : 'Attiva griglia millimetrica 2D e linee di confine'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Grid className="w-3.5 h-3.5 text-slate-400" />
                      <span>Griglia millimetrica 2D</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showGrid2D
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showGrid2D ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 1. Comando «Lettere» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showVertexLabels: !renderSettings.showVertexLabels,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showVertexLabels
                        ? 'Nascondi le lettere identificative dei vertici nelle proiezioni ortogonali'
                        : 'Mostra le lettere identificative dei vertici nelle proiezioni ortogonali'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <LetterAIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Lettere</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showVertexLabels
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showVertexLabels ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 2. Comando «Linee nascoste» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showHiddenLines: !renderSettings.showHiddenLines,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showHiddenLines
                        ? 'Nascondi gli spigoli nascosti a tratto tratteggiato'
                        : 'Mostra gli spigoli nascosti a tratto tratteggiato'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <HiddenLinesIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Linee nascoste</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showHiddenLines
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showHiddenLines ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 3. Comando «Linee di costruzione» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showConstructionLines: !renderSettings.showConstructionLines,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showConstructionLines
                        ? 'Nascondi le linee di proiezione e costruzione'
                        : 'Mostra le linee di proiezione e costruzione'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <ConstructionLinesIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Linee di costruzione</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showConstructionLines
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showConstructionLines ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 4. Comando «Assi di simmetria» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showSymmetryAxes: !renderSettings.showSymmetryAxes,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showSymmetryAxes
                        ? 'Nascondi gli assi di simmetria tratto-punto'
                        : 'Mostra gli assi di simmetria tratto-punto'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <SymmetryAxisIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Assi di simmetria</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showSymmetryAxes
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showSymmetryAxes ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 5. Comando «Arco di compasso» */}
                  {(() => {
                    const isLine45On = Boolean(renderSettings.showLine45);
                    const isCompassOn =
                      Boolean(renderSettings.showCompassArcs) && !isLine45On;
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextCompassOn = !isCompassOn;
                          onUpdateRenderSettings({
                            showCompassArcs: nextCompassOn,
                            ...(nextCompassOn ? { showLine45: false } : {}),
                          });
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                        title={
                          isCompassOn
                            ? 'Nascondi gli archi di compasso nel piano di ribaltamento'
                            : 'Mostra gli archi di compasso nel piano di ribaltamento (disattiva la retta a 45°)'
                        }
                      >
                        <span className="flex items-center gap-2">
                          <CompassArcsIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Arco di compasso</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                            isCompassOn
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-700 text-slate-400 border border-slate-600'
                          }`}
                        >
                          {isCompassOn ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })()}

                  {/* 6. Comando «Retta a 45°» */}
                  {(() => {
                    const isLine45On = Boolean(renderSettings.showLine45);
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextLine45On = !isLine45On;
                          onUpdateRenderSettings({
                            showLine45: nextLine45On,
                            ...(nextLine45On ? { showCompassArcs: false } : {}),
                          });
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                        title={
                          isLine45On
                            ? 'Nascondi la retta a 45° nel piano di ribaltamento'
                            : "Mostra le rette a 45° nel piano di ribaltamento (disattiva l'arco di compasso)"
                        }
                      >
                        <span className="flex items-center gap-2">
                          <Line45Icon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Retta a 45°</span>
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                            isLine45On
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-700 text-slate-400 border border-slate-600'
                          }`}
                        >
                          {isLine45On ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })()}

                  {/* 7. Comando «Mostra quote millimetriche» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showDimensions: !renderSettings.showDimensions,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showDimensions
                        ? 'Nascondi le quote millimetriche'
                        : 'Mostra le quote millimetriche'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <DimensionsIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Mostra quote millimetriche</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showDimensions
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showDimensions ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* 8. Comando «Mostra cartiglio normato» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showTitleBlock: !renderSettings.showTitleBlock,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showTitleBlock
                        ? 'Nascondi il cartiglio normato'
                        : 'Mostra il cartiglio normato'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <TitleBlockIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Mostra cartiglio normato</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showTitleBlock
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showTitleBlock ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Comando «Contorni della sezione» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showSectionContours: renderSettings.showSectionContours === false,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showSectionContours !== false
                        ? 'Nascondi i contorni della sezione sui solidi sezionati'
                        : 'Mostra i contorni della sezione sui solidi sezionati'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-rose-400" />
                      <span>Contorni della sezione</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showSectionContours !== false
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showSectionContours !== false ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Comando «Traccia del piano di sezione» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        showSectionTraces: renderSettings.showSectionTraces === false,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.showSectionTraces !== false
                        ? 'Nascondi la traccia del piano di sezione e le frecce di direzione'
                        : 'Mostra la traccia del piano di sezione e le frecce di direzione'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Minus className="w-3.5 h-3.5 text-red-400" />
                      <span>Traccia del piano di sezione</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.showSectionTraces !== false
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.showSectionTraces !== false ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Comando «Anteprima composizione 3D» nel riquadro di ribaltamento */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRenderSettings({
                        show3DCompositionPreview: !renderSettings.show3DCompositionPreview,
                      });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title={
                      renderSettings.show3DCompositionPreview
                        ? 'Nascondi la rappresentazione 3D della composizione nel riquadro di ribaltamento'
                        : 'Mostra la rappresentazione 3D della composizione nel riquadro di ribaltamento'
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Box className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Anteprima composizione 3D</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded transition-colors ${
                        renderSettings.show3DCompositionPreview
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-700 text-slate-400 border border-slate-600'
                      }`}
                    >
                      {renderSettings.show3DCompositionPreview ? 'ON' : 'OFF'}
                    </span>
                  </button>

                </CadMenuPortal>
              </div>

              {/* MENU STRUMENTI 2D */}
              <div className="relative">
                <button
                  ref={setButtonRef('tools2d')}
                  type="button"
                  onClick={() => handleMenuClick('tools2d')}
                  onMouseEnter={() => handleMenuHover('tools2d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'tools2d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  STRUMENTI
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'tools2d'}
                  anchorEl={buttonRefs.current['tools2d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  {/* Comando «Zoom vista» (Requisiti 1 e 2) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDropdowns();
                      onStartZoomVista2D?.();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 transition-colors cursor-pointer text-left ${
                      isZoomVistaMode
                        ? 'bg-sky-600 text-white font-semibold shadow-xs'
                        : 'hover:bg-sky-600 hover:text-white text-sky-300 font-medium'
                    }`}
                    title="Regola l'inquadratura, lo zoom e la posizione del disegno all'interno della squadratura del foglio"
                  >
                    <span className="flex items-center gap-2">
                      <Maximize2 className={`w-3.5 h-3.5 ${isZoomVistaMode ? 'text-white' : 'text-sky-400'}`} />
                      <span>Zoom vista</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isZoomVistaMode
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      Inquadratura
                    </span>
                  </button>

                  <div className="h-px bg-white/10 my-1" />

                  {/* 1. Comando «Linee» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDropdowns();
                      onOpenLineWeightsModal?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title="Configura gli spessori di linee di costruzione, contorni, separazione piani, linea di terra e sezione"
                  >
                    <span className="flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                      <span>Linee</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">Spessori</span>
                  </button>

                  {/* 2. Comando «Testi» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDropdowns();
                      onOpenLetteringModal?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                    title="Personalizza altezza e font dei testi associati ai vertici delle figure"
                  >
                    <span className="flex items-center gap-2">
                      <Type className="w-3.5 h-3.5 text-amber-400" />
                      <span>Testi</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">Font & Altezza</span>
                  </button>

                  {/* 3. Comando «Tratteggi» */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeDropdowns();
                      onOpenHatchModal?.();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left text-slate-300"
                    title="Personalizza inclinazione, spessore e spaziatura del tratteggio di sezione"
                  >
                    <span className="flex items-center gap-2">
                      <PenTool className="w-3.5 h-3.5 text-rose-400" />
                      <span>Tratteggi</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {hasSection2D ? 'Sezione' : 'Opzioni'}
                    </span>
                  </button>
                </CadMenuPortal>
              </div>

              {/* MENU TAVOLA */}
              <div className="relative">
                <button
                  ref={setButtonRef('sheet2d')}
                  type="button"
                  onClick={() => handleMenuClick('sheet2d')}
                  onMouseEnter={() => handleMenuHover('sheet2d')}
                  className={`px-1 py-0.5 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center ${
                    openMenu === 'sheet2d'
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                >
                  TAVOLA
                </button>
                <CadMenuPortal
                  isOpen={openMenu === 'sheet2d'}
                  anchorEl={buttonRefs.current['sheet2d']}
                  onClose={closeDropdowns}
                  widthClass="w-72"
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Formato Foglio (ISO 5457)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onUpdateRenderSettings({ sheetFormat: 'A4_landscape' });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>A4 Orizzontale (297 × 210 mm)</span>
                    {renderSettings.sheetFormat === 'A4_landscape' && (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onUpdateRenderSettings({ sheetFormat: 'A4_portrait' });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>A4 Verticale (210 × 297 mm)</span>
                    {renderSettings.sheetFormat === 'A4_portrait' && (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdowns();
                      onUpdateRenderSettings({ sheetFormat: 'A3_landscape' });
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-sky-600 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <span>A3 Orizzontale (420 × 297 mm)</span>
                    {renderSettings.sheetFormat === 'A3_landscape' && (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                </CadMenuPortal>
              </div>

              {/* GRUPPO INFO E MODELLI in vista 2D: spostati tutto a destra su mobile (ml-auto) */}
              <div className="flex items-center gap-0.5 sm:gap-1 ml-auto md:ml-0 shrink-0">
                {/* PULSANTE INFO in vista 2D (icona su smartphone, icona + testo su desktop) */}
                <button
                  type="button"
                  onClick={() => {
                    closeDropdowns();
                    onOpenInfoWindow?.();
                  }}
                  className={`p-1 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex items-center justify-center gap-1 ${
                    isInfoWindowOpen
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15'
                  }`}
                  title="Informazioni sull'applicazione e Guida al Metodo di Monge"
                  aria-label="Informazioni"
                >
                  <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="hidden md:inline">INFO</span>
                </button>

                {/* Pulsante rapido Modelli (solo icona su smartphone, visibile sulla stessa riga a destra) */}
                <button
                  type="button"
                  onClick={onOpenPresetsModal}
                  className="p-1 sm:px-2.5 sm:py-1 rounded text-[9.5px] min-[360px]:text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer min-h-[24px] sm:min-h-[26px] flex md:hidden items-center justify-center gap-1 text-slate-300 hover:text-white hover:bg-white/10 active:bg-white/15"
                  title="Composizioni didattiche ed esercizi geometrici guidati"
                  aria-label="Modelli e composizioni"
                >
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </button>
              </div>

            </>
          )}
        </nav>
      </div>

    {/* 2. SECONDA RIGA: PULSANTI DELLE VISTE COMPATTI PER SMARTPHONE (md:hidden) */}
    <div className="w-full px-1.5 py-0.5 bg-slate-900/95 border-t border-white/10 md:hidden flex items-center">
      <div
        className="grid grid-cols-3 gap-1 w-full p-0.5 bg-slate-950/80 rounded border border-white/10 shadow-inner"
        role="tablist"
        aria-label="Selettore vista"
      >
        <button
          type="button"
          role="tab"
          aria-selected={workspaceMode === '3d'}
          onClick={() => onSetWorkspaceMode('3d')}
          className={`flex items-center justify-center gap-1 py-1 px-1 min-h-[26px] rounded text-[10.5px] font-semibold transition-all cursor-pointer active:scale-95 ${
            workspaceMode === '3d'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white active:bg-white/10'
          }`}
          title="Vista 3D Principale (Triedro + Anteprima 2D)"
        >
          <Box className="w-3 h-3 shrink-0" />
          <span className="truncate">Vista 3D</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceMode === '2d'}
          onClick={() => onSetWorkspaceMode('2d')}
          className={`flex items-center justify-center gap-1 py-1 px-1 min-h-[26px] rounded text-[10.5px] font-semibold transition-all cursor-pointer active:scale-95 ${
            workspaceMode === '2d'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white active:bg-white/10'
          }`}
          title="Vista 2D Tavola Completa delle proiezioni ortogonali"
        >
          <FileSpreadsheet className="w-3 h-3 shrink-0" />
          <span className="truncate">Vista 2D</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceMode === 'verifica'}
          onClick={() => onSetWorkspaceMode('verifica')}
          className={`flex items-center justify-center gap-1 py-1 px-1 min-h-[26px] rounded text-[10.5px] font-semibold transition-all cursor-pointer active:scale-95 ${
            workspaceMode === 'verifica'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white active:bg-white/10'
          }`}
          title="Vista Verifica scolastica (preparazione, impaginazione ed esportazione PDF)"
        >
          <GraduationCap className="w-3 h-3 shrink-0" />
          <span className="truncate">Verifica</span>
        </button>
      </div>
    </div>

    {/* LATO DESTRO SU DESKTOP (hidden md:flex): PULSANTI VISTA 3D, VISTA 2D, VERIFICA, COMPOSIZIONI */}
    <div className="hidden md:flex items-center gap-1.5 shrink-0 pl-2 pr-3 py-1">
      {/* Gruppo Viste Principali: Vista 3D / Vista 2D / Verifica */}
      <div className="flex items-center p-0.5 bg-slate-900 rounded-lg border border-white/10 shadow-inner">
        <button
          type="button"
          onClick={() => onSetWorkspaceMode('3d')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
            workspaceMode === '3d'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title="Vista 3D Principale (Triedro + Anteprima 2D)"
        >
          <Box className="w-3.5 h-3.5" />
          <span>Vista 3D</span>
        </button>
        <button
          type="button"
          onClick={() => onSetWorkspaceMode('2d')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
            workspaceMode === '2d'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title="Vista 2D Tavola Completa delle proiezioni ortogonali"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Vista 2D</span>
        </button>
        <button
          type="button"
          onClick={() => onSetWorkspaceMode('verifica')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
            workspaceMode === 'verifica'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
          title="Vista Verifica scolastica (preparazione, impaginazione ed esportazione PDF)"
        >
          <GraduationCap className="w-3.5 h-3.5" />
          <span>Verifica</span>
        </button>
      </div>

      <div className="h-4 w-px bg-white/15 mx-0.5 shrink-0" />

      {/* Pulsante Composizioni */}
      <button
        type="button"
        onClick={onOpenPresetsModal}
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
        title="Composizioni didattiche ed esercizi geometrici guidati"
      >
        <Layers className="w-3.5 h-3.5 text-sky-400" />
        <span className="hidden sm:inline">Composizioni</span>
      </button>

      {/* Pulsante Installa PWA (visibile solo se non installata) */}
      {!isPWAInstalled && onOpenPWAInstall && (
        <button
          type="button"
          onClick={onOpenPWAInstall}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:text-white bg-sky-950/70 hover:bg-sky-900 border border-sky-500/40 hover:border-sky-400 rounded-lg transition-all cursor-pointer shadow-xs"
          title="Installa MongeLab sul tuo dispositivo (PC, tablet o smartphone) per l'uso autonomo e offline"
        >
          <Download className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden sm:inline">Installa App</span>
        </button>
      )}
    </div>
    </header>
  );
};
