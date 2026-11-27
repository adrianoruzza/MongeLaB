import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, Check, GraduationCap, Undo, Redo } from 'lucide-react';
import {
  ProjectionRenderSettings,
  SheetFormat,
  TriedroConfig,
  getSheetFormatSpec,
} from '../types/geometry';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import { LineColorModeIcon } from './LineColorModeIcon';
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

export interface CadBottomBar2DProps {
  renderSettings: ProjectionRenderSettings;
  onUpdateRenderSettings: (patch: Partial<ProjectionRenderSettings>) => void;
  triedroConfig: TriedroConfig;
  onUpdateTriedroConfig: (patch: Partial<TriedroConfig>) => void;
  examConfig?: ExamWorksheetConfig;
  onOpenExamModal?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export const CadBottomBar2D: React.FC<CadBottomBar2DProps> = ({
  renderSettings,
  onUpdateRenderSettings,
  triedroConfig: _triedroConfig,
  onUpdateTriedroConfig,
  examConfig,
  onOpenExamModal,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<{
    bottom: number;
    left: number;
  }>({ bottom: 42, left: 16 });

  // Calcolo dinamico della posizione del menu a tendina sopra il pulsante
  const updateMenuPosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 224; // w-56 = 14rem = 224px
    const bottom = Math.max(8, window.innerHeight - rect.top + 6);
    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuWidth - 8);
    }
    if (left < 8) {
      left = 8;
    }
    setMenuPosition({ bottom, left });
  }, []);

  const handleToggleColorMenu = () => {
    if (!isColorMenuOpen) {
      updateMenuPosition();
    }
    setIsColorMenuOpen((prev) => !prev);
  };

  // Gestione chiusura esterna, tasto Escape e ricalcolo su resize/scroll
  useEffect(() => {
    if (!isColorMenuOpen) return;

    updateMenuPosition();

    const handlePointerDownOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setIsColorMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsColorMenuOpen(false);
      }
    };

    const handleReposition = () => {
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('touchstart', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('touchstart', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isColorMenuOpen, updateMenuPosition]);

  // Stati dei comandi ON/OFF collegati a renderSettings
  const isVertexLabelsOn = Boolean(renderSettings.showVertexLabels);
  const isHiddenLinesOn = Boolean(renderSettings.showHiddenLines);
  const isConstructionLinesOn = Boolean(renderSettings.showConstructionLines);
  const isSymmetryAxesOn = Boolean(renderSettings.showSymmetryAxes);

  // Mutua esclusione rigorosa tra Arco di compasso e Retta a 45°
  const isLine45On = Boolean(renderSettings.showLine45);
  const isCompassArcsOn =
    Boolean(renderSettings.showCompassArcs) && !isLine45On;

  const isDimensionsOn = Boolean(renderSettings.showDimensions);
  const isTitleBlockOn = Boolean(renderSettings.showTitleBlock);

  // Modalità colore e stile visuale attivo
  const activeMode: 'technical_section' | 'face_colors' | 'technical_bw' | 'standard' | 'blueprint' =
    renderSettings.visualStyle === 'technical_section'
      ? 'technical_section'
      : renderSettings.faceColorsMode || renderSettings.visualStyle === 'face_colors'
      ? 'face_colors'
      : renderSettings.visualStyle === 'technical_bw'
      ? 'technical_bw'
      : renderSettings.visualStyle === 'blueprint'
      ? 'blueprint'
      : 'standard';

  const colorModeOptions: {
    id: 'technical_section' | 'face_colors' | 'technical_bw' | 'standard' | 'blueprint';
    label: string;
    sub: string;
    colorDot: string;
  }[] = [
    {
      id: 'technical_section',
      label: 'Sezione tecnica',
      sub: 'Parti sezionate a spessore ridotto e contorni ordinari',
      colorDot: '#f43f5e',
    },
    {
      id: 'face_colors',
      label: 'Facce colorate',
      sub: 'Superfici didattiche piene colorate',
      colorDot: '#f59e0b',
    },
    {
      id: 'technical_bw',
      label: 'Bianco e nero',
      sub: 'Disegno monocromatico per stampa tecnica',
      colorDot: '#e2e8f0',
    },
    {
      id: 'standard',
      label: 'Standard',
      sub: 'Contorni con i colori dei solidi',
      colorDot: '#10b981',
    },
    {
      id: 'blueprint',
      label: 'Blue printing',
      sub: 'Stile cianografia su carta blu',
      colorDot: '#38bdf8',
    },
  ];

  const currentModeOption =
    colorModeOptions.find((opt) => opt.id === activeMode) ??
    colorModeOptions[0];

  const handleSelectColorMode = (
    mode: 'technical_section' | 'face_colors' | 'technical_bw' | 'standard' | 'blueprint'
  ) => {
    const isFace = mode === 'face_colors';
    onUpdateRenderSettings({
      visualStyle: mode,
      faceColorsMode: isFace,
    });
    onUpdateTriedroConfig({
      faceColorsMode: isFace,
    });
  };

  // Sigla sintetica del formato foglio (A4, A3, A2, A1, A0...)
  const formatSigla = (() => {
    const rawFmt = (renderSettings.sheetFormat ?? 'A4_landscape') as SheetFormat;
    if (rawFmt.startsWith('A4')) return 'A4';
    if (rawFmt.startsWith('A3')) return 'A3';
    if (rawFmt.startsWith('A2')) return 'A2';
    if (rawFmt.startsWith('A1')) return 'A1';
    if (rawFmt.startsWith('A0')) return 'A0';
    if (rawFmt === 'square') return 'Libero';
    return rawFmt.toUpperCase();
  })();

  const sheetSpec = getSheetFormatSpec(
    (renderSettings.sheetFormat ?? 'A4_landscape') as SheetFormat
  );

  return (
    <footer
      className="w-full shrink-0 z-30 bg-slate-900 border-t border-slate-800 text-white select-none text-xs"
      role="toolbar"
      aria-label="Barra comandi inferiore fissa CAD 2D"
    >
      <div className="flex items-center justify-between px-2 sm:px-3 py-1 gap-1 sm:gap-2 overflow-x-auto no-scrollbar min-h-[38px] sm:min-h-[36px]">
        {/* GRUPPO SINISTRA: 8 PULSANTI ESCLUSIVAMENTE ICONICI + SEPARATORE + SELETTORE STILE LINEE */}
        <div className="flex items-center gap-1 shrink-0">
          {/* 1. Lettere dei vertici (Lettera maiuscola «A») */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showVertexLabels: !isVertexLabelsOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isVertexLabelsOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Lettere: mostra o nascondi le lettere dei vertici (A, B, C...)"
            aria-pressed={isVertexLabelsOn}
            aria-label="Lettere vertici"
          >
            <LetterAIcon className="w-4 h-4" />
          </button>

          {/* 2. Linee nascoste (tratto tratteggiato) */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showHiddenLines: !isHiddenLinesOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isHiddenLinesOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Linee nascoste: spigoli nascosti a tratto tratteggiato"
            aria-pressed={isHiddenLinesOn}
            aria-label="Linee nascoste"
          >
            <HiddenLinesIcon className="w-4 h-4" />
          </button>

          {/* 3. Linee di costruzione (linea sottile e leggera) */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showConstructionLines: !isConstructionLinesOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isConstructionLinesOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Linee di costruzione: linee di proiezione e richiamo tra i piani"
            aria-pressed={isConstructionLinesOn}
            aria-label="Linee di costruzione"
          >
            <ConstructionLinesIcon className="w-4 h-4" />
          </button>

          {/* 4. Assi di simmetria (linea tratto-punto distinta) */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showSymmetryAxes: !isSymmetryAxesOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isSymmetryAxesOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Assi di simmetria: assi mediani e di simmetria dei solidi a tratto-punto"
            aria-pressed={isSymmetryAxesOn}
            aria-label="Assi di simmetria"
          >
            <SymmetryAxisIcon className="w-4 h-4" />
          </button>

          {/* 5. Arco di compasso (due archi concentrici per ribaltamento - Mutua esclusione con Retta a 45°) */}
          <button
            type="button"
            onClick={() => {
              const nextCompassOn = !isCompassArcsOn;
              onUpdateRenderSettings({
                showCompassArcs: nextCompassOn,
                ...(nextCompassOn ? { showLine45: false } : {}),
              });
            }}
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isCompassArcsOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Arco di compasso: ribaltamento con archi concentrici (disattiva la retta a 45°)"
            aria-pressed={isCompassArcsOn}
            aria-label="Arco di compasso"
          >
            <CompassArcsIcon className="w-4 h-4" />
          </button>

          {/* 6. Retta a 45° (retta inclinata a 45° - Mutua esclusione con Arco di compasso) */}
          <button
            type="button"
            onClick={() => {
              const nextLine45On = !isLine45On;
              onUpdateRenderSettings({
                showLine45: nextLine45On,
                ...(nextLine45On ? { showCompassArcs: false } : {}),
              });
            }}
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isLine45On
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Retta a 45°: ribaltamento con retta a 45° (disattiva l'arco di compasso)"
            aria-pressed={isLine45On}
            aria-label="Retta a 45°"
          >
            <Line45Icon className="w-4 h-4" />
          </button>

          {/* 7. Mostra quote millimetriche (frecce dimensionali e quota) */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showDimensions: !isDimensionsOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isDimensionsOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Mostra quote millimetriche: quote dimensionali su PV, PO e PL"
            aria-pressed={isDimensionsOn}
            aria-label="Mostra quote millimetriche"
          >
            <DimensionsIcon className="w-4 h-4" />
          </button>

          {/* 8. Mostra cartiglio normato (simbolo stilizzato del riquadro cartiglio) */}
          <button
            type="button"
            onClick={() =>
              onUpdateRenderSettings({
                showTitleBlock: !isTitleBlockOn,
              })
            }
            className={`w-8 h-8 sm:w-7 sm:h-7 min-w-[32px] sm:min-w-[28px] flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
              isTitleBlockOn
                ? 'bg-sky-600 text-white shadow-xs font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            title="Mostra cartiglio normato: visualizza o nascondi il cartiglio tecnico"
            aria-pressed={isTitleBlockOn}
            aria-label="Mostra cartiglio normato"
          >
            <TitleBlockIcon className="w-4 h-4" />
          </button>

          {/* SEPARATORE VERTICALE */}
          <div className="h-4 w-px bg-white/20 shrink-0 mx-0.5 sm:mx-1" />

          {/* COMANDO MODALITÀ COLORE DELLE LINEE COMPATTO CON ICONA DEDICATA */}
          <div className="shrink-0 flex items-center">
            <button
              ref={buttonRef}
              type="button"
              onClick={handleToggleColorMenu}
              className={`h-8 sm:h-7 px-2 sm:px-1.5 min-w-[32px] sm:min-w-[28px] flex items-center gap-1 rounded-md transition-colors cursor-pointer shrink-0 active:scale-95 ${
                isColorMenuOpen
                  ? 'bg-white/20 text-white ring-1 ring-white/30'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
              title={`Stile e colore linee: ${currentModeOption.label}. Clicca per selezionare modalità`}
              aria-label={`Stile linee: ${currentModeOption.label}`}
              aria-haspopup="true"
              aria-expanded={isColorMenuOpen}
            >
              <LineColorModeIcon mode={activeMode} className="w-3.5 h-3.5" />
              <ChevronUp
                className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${
                  isColorMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* SEPARATORE VERTICALE */}
          <div className="h-4 w-px bg-white/20 shrink-0 mx-0.5 sm:mx-1" />

          {/* PULSANTI UNDO E REDO */}
          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Annulla e ripristina modifiche">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className={`flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 min-w-[32px] sm:min-w-0 rounded-md text-xs font-medium transition-colors ${
                canUndo
                  ? 'text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer shadow-xs active:scale-95'
                  : 'text-slate-600 cursor-not-allowed opacity-40'
              }`}
              title={canUndo ? 'Annulla ultima modifica (Ctrl+Z)' : 'Nessuna operazione da annullare'}
              aria-label="Annulla operazione (Undo)"
            >
              <Undo className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className={`flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 min-w-[32px] sm:min-w-0 rounded-md text-xs font-medium transition-colors ${
                canRedo
                  ? 'text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer shadow-xs active:scale-95'
                  : 'text-slate-600 cursor-not-allowed opacity-40'
              }`}
              title={canRedo ? 'Ripristina modifica annullata (Ctrl+Y)' : 'Nessuna operazione da ripristinare'}
              aria-label="Ripristina operazione (Redo)"
            >
              <Redo className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Redo</span>
            </button>
          </div>
        </div>

        {/* PARTE DESTRA: INFORMAZIONI SULLA TAVOLA (FORMATO FOGLIO E STATO VERIFICA SE ATTIVO) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {examConfig?.isActive && (
            <button
              type="button"
              onClick={onOpenExamModal}
              className="px-2 py-1 sm:py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-[10px] sm:text-[11px] border border-amber-500/40 flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Modalità «Verifica» attiva. Clicca per passare alla vista Verifica"
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden xs:inline">Verifica: {examConfig.layoutMode === 'double' ? '2 Tracce' : '1 Traccia'}</span>
              <span className="xs:hidden">Verifica</span>
            </button>
          )}

          <div
            className="px-1.5 sm:px-2 py-1 sm:py-0.5 rounded bg-white/10 text-slate-200 font-mono text-[10px] sm:text-[11px] font-bold tracking-wider border border-white/10"
            title={`Formato tavola normato: ${sheetSpec.name} (${sheetSpec.widthMm} × ${sheetSpec.heightMm} mm)`}
          >
            {examConfig?.isActive ? 'A4 VERTICALE' : formatSigla}
          </div>
        </div>
      </div>

      {/* POPUP SELETTORE MODALITÀ RENDERIZZATO TRAMITE PORTALE IN PRIMO PIANO SULLA TAVOLA */}
      {isColorMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            role="menu"
            aria-label="Opzioni colore e stile delle linee"
            style={{
              position: 'fixed',
              bottom: `${menuPosition.bottom}px`,
              left: `${menuPosition.left}px`,
              maxWidth: 'calc(100vw - 16px)',
            }}
            className="z-50 w-56 p-1.5 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-lg shadow-2xl text-xs space-y-0.5 animate-in fade-in slide-in-from-bottom-2 duration-150 select-none text-white pointer-events-auto"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800 mb-1 flex items-center justify-between">
              <span>Colore delle linee</span>
              <LineColorModeIcon mode={activeMode} className="w-3 h-3" />
            </div>
            {colorModeOptions.map((opt) => {
              const isSelected = activeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleSelectColorMode(opt.id);
                    setIsColorMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors cursor-pointer text-left ${
                    isSelected
                      ? 'bg-sky-600 text-white font-medium shadow-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/30"
                      style={{ backgroundColor: opt.colorDot }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs leading-none truncate">
                        {opt.label}
                      </p>
                      <p className="text-[10px] opacity-75 truncate mt-0.5">
                        {opt.sub}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </footer>
  );
};
