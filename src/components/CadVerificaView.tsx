import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Download,
  Printer,
  FilePlus2,
  FileText,
  Columns2,
  Layers,
  Sliders,
  Scissors,
  Check,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  GraduationCap,
} from 'lucide-react';
import { ExamWorksheetConfig } from '../types/examWorksheet';
import {
  OrthographicProjectionResult,
  ProjectionRenderSettings,
  SectionPlaneConfig,
  SolidInstance,
} from '../types/geometry';
import { ExamWorksheetSVG } from './ExamWorksheetSVG';
import { exportExamWorksheetPDF, printExamWorksheet } from '../engine/examExporter';

interface CadVerificaViewProps {
  config: ExamWorksheetConfig;
  onUpdateConfig: (patch: Partial<ExamWorksheetConfig>) => void;
  projection: OrthographicProjectionResult;
  solids: SolidInstance[];
  settings: ProjectionRenderSettings;
  sectionConfig?: SectionPlaneConfig | null;
  onNavigateTo3D: () => void;
  onNavigateTo2D: () => void;
  onNewVerifica: () => void;
  onError?: (msg: string) => void;
}

export const CadVerificaView: React.FC<CadVerificaViewProps> = ({
  config,
  onUpdateConfig,
  projection,
  solids,
  settings,
  sectionConfig,
  onNavigateTo3D: _onNavigateTo3D,
  onNavigateTo2D: _onNavigateTo2D,
  onNewVerifica,
  onError,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [zoom, setZoom] = useState(1.0);

  // Accordion compatti per le sezioni di configurazione
  const [openSections, setOpenSections] = useState({
    ident: true,
    layout: true,
    views: true,
    elements: true,
  });

  const toggleSection = (sec: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }));
  };

  const previewViewportRef = useRef<HTMLDivElement>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [localTitleHeight, setLocalTitleHeight] = useState<number | null>(null);

  // Espansione automatica verticale del campo «Titolo della traccia» per evitare tagli su più righe
  const syncTitleTextareaHeight = useCallback(() => {
    const el = titleTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const contentH = el.scrollHeight;
    const baseMin = config.titleBoxHeight ?? 52;
    const targetH = Math.max(52, baseMin, contentH);
    el.style.height = `${targetH}px`;
  }, [config.titleBoxHeight]);

  useEffect(() => {
    if (localTitleHeight === null) {
      syncTitleTextareaHeight();
    }
  }, [config.title, config.titleBoxHeight, openSections.ident, localTitleHeight, syncTitleTextareaHeight]);

  const handleTitleBorderResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = titleTextareaRef.current;
    if (!el) return;
    const startY = e.clientY;
    const startHeight = el.getBoundingClientRect().height;
    let latestH = startHeight;

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      // Non scende sotto una soglia minima né nasconde il contenuto esistente
      el.style.height = 'auto';
      const minContentH = Math.max(52, el.scrollHeight);
      const nextH = Math.round(Math.max(minContentH, Math.min(420, startHeight + dy)));
      el.style.height = `${nextH}px`;
      latestH = nextH;
      setLocalTitleHeight(nextH);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setLocalTitleHeight(null);
      onUpdateConfig({ titleBoxHeight: latestH });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ startX: number; startY: number; initPanX: number; initPanY: number } | null>(null);

  // Requisito 3: Spostamento del foglio nell'anteprima tramite clic e trascinamento (Click & Drag)
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return; // solo tasto sinistro
    // Non attivare il pan del foglio se l'utente sta interagendo con la finestra 3D interna
    const targetEl = e.target as Element | null;
    if (targetEl?.closest?.('.exam-axonometry-3d-box')) {
      return;
    }
    setIsPanning(true);
    panStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initPanX: pan.x,
      initPanY: pan.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.startX;
    const dy = e.clientY - panStartRef.current.startY;
    setPan({
      x: panStartRef.current.initPanX + dx,
      y: panStartRef.current.initPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignora
      }
    }
  };

  // Requisito 6: Zoom con rotellina del mouse sopra l'anteprima
  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Impedisce lo scorrimento involontario della pagina sottostante
      e.preventDefault();

      // Se il cursore è sopra il modello 3D interno, lascia gestire lo zoom al modello 3D
      const targetEl = e.target as Element | null;
      if (targetEl?.closest?.('.exam-3d-viewport-body')) {
        return;
      }

      e.stopPropagation();

      const delta = -e.deltaY;
      const factor = delta > 0 ? 1.08 : 0.92;
      setZoom((prev) => {
        const next = prev * factor;
        return Math.min(3.0, Math.max(0.4, Number(next.toFixed(2))));
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Adatta foglio all'area utile dell'anteprima e ricentra la vista
  const handleFitZoom = useCallback(() => {
    setPan({ x: 0, y: 0 });
    const el = previewViewportRef.current;
    if (!el) {
      setZoom(1.0);
      return;
    }
    const availW = el.clientWidth - 48;
    const availH = el.clientHeight - 48;
    if (availW <= 0 || availH <= 0) {
      setZoom(1.0);
      return;
    }
    // Dimensioni A4 verticale in px (rapporto 210 x 297, scala base di riferimento ~3.4 px/mm)
    const baseW = 210 * 3.4; // ~714px
    const baseH = 297 * 3.4; // ~1010px
    const scaleW = availW / baseW;
    const scaleH = availH / baseH;
    const bestScale = Math.min(scaleW, scaleH);
    setZoom(Math.min(2.5, Math.max(0.45, Number(bestScale.toFixed(2)))));
  }, []);

  const handleResetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  // Funzione rapida "Mostra tutto"
  const handleShowAll = () => {
    onUpdateConfig({
      showPO: true,
      showPV: true,
      showPL: true,
      showVisibleEdges: true,
      showHiddenLines: true,
      showConstructionLines: true,
      showVertexLabels: true,
      showSymmetryAxes: true,
      showSectionTraces: true,
      showSectionContours: true,
      showDimensions: true,
      showCompassArcs: true,
    });
  };

  // Funzione rapida "Nascondi tutto"
  const handleHideAll = () => {
    onUpdateConfig({
      showVisibleEdges: false,
      showHiddenLines: false,
      showConstructionLines: false,
      showVertexLabels: false,
      showSymmetryAxes: false,
      showSectionTraces: false,
      showSectionContours: false,
      showDimensions: false,
    });
  };

  // Esportazione PDF vettoriale per la stampa
  const handleExportPDF = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const svg = document.getElementById('exam-worksheet-svg') as SVGSVGElement | null;
      await exportExamWorksheetPDF(config, svg);
    } catch (err: any) {
      console.error('Errore durante la generazione del PDF:', err);
      const msg = err?.message || 'Impossibile esportare il file PDF per la stampa della verifica.';
      onError?.(msg);
    } finally {
      setIsExporting(false);
    }
  };

  // Stampa diretta da browser
  const handlePrint = () => {
    try {
      const svg = document.getElementById('exam-worksheet-svg') as SVGSVGElement | null;
      printExamWorksheet(svg);
    } catch (err: any) {
      console.error('Errore durante la stampa:', err);
      onError?.(err?.message || 'Impossibile avviare la stampa della verifica.');
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row w-full h-full min-w-0 min-h-0 overflow-hidden bg-slate-950 text-slate-100 select-none">
      {/* 1. PANNELLO LATERALE COMPATTO A SINISTRA (Requisito 2) */}
      <aside className="w-full md:w-80 lg:w-84 xl:w-88 shrink-0 bg-slate-900 border-r border-white/10 flex flex-col h-full z-10 shadow-xl overflow-hidden">
        {/* Intestazione Pannello con Comandi Primari */}
        <div className="p-2.5 bg-slate-950/80 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-md bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <GraduationCap className="w-3.5 h-3.5" />
            </div>
            <div className="truncate">
              <h2 className="text-xs font-bold text-white tracking-tight flex items-center gap-1.5">
                <span>Verifica</span>
                <span className="text-[9px] font-mono font-semibold px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  A4
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Nuova verifica */}
            <button
              type="button"
              onClick={onNewVerifica}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Nuova verifica (crea una nuova traccia con classe e data vuote)"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>
            {/* Stampa */}
            <button
              type="button"
              onClick={handlePrint}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Stampa diretta dal browser"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
            {/* Esporta PDF */}
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExporting}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-all shadow-xs cursor-pointer flex items-center gap-1 disabled:opacity-50"
              title="Esporta PDF per la stampa in alta risoluzione vettoriale"
            >
              {isExporting ? (
                <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Download className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">Esporta PDF</span>
            </button>
          </div>
        </div>

        {/* Corpo Scrollabile del Pannello Laterale Compatto */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
          {/* SEZIONE 1: DATI IDENTIFICATIVI DELLA VERIFICA (Requisito 4) */}
          <div className="rounded-lg border border-white/10 bg-slate-950/50 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('ident')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-850 hover:bg-slate-800 text-left font-semibold text-slate-200 transition-colors cursor-pointer text-[11px]"
            >
              <div className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-sky-400" />
                <span>Dati identificativi</span>
              </div>
              {openSections.ident ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {openSections.ident && (
              <div className="p-2 space-y-2 text-[11px]">
                {/* 1. Studente (compilazione manuale o testo digitato) */}
                <div>
                  <label className="block text-[10px] font-medium text-slate-400 mb-0.5">
                    Studente:
                  </label>
                  <input
                    type="text"
                    value={config.studentName}
                    onChange={(e) => onUpdateConfig({ studentName: e.target.value })}
                    className="w-full px-2 py-1 bg-slate-900 border border-slate-700/80 rounded text-white focus:outline-hidden focus:border-sky-500 text-xs"
                    placeholder="Lascia vuoto per compilazione manuale"
                  />
                </div>

                {/* 2. Classe e Data (vuoti alla creazione di una nuova verifica) */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-400 mb-0.5">
                      Classe:
                    </label>
                    <input
                      type="text"
                      value={config.className}
                      onChange={(e) => onUpdateConfig({ className: e.target.value })}
                      className="w-full px-2 py-1 bg-slate-900 border border-slate-700/80 rounded text-white focus:outline-hidden focus:border-sky-500 text-xs"
                      placeholder="Es: 2ª A"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-400 mb-0.5">
                      Data:
                    </label>
                    <input
                      type="text"
                      value={config.date}
                      onChange={(e) => onUpdateConfig({ date: e.target.value })}
                      className="w-full px-2 py-1 bg-slate-900 border border-slate-700/80 rounded text-white focus:outline-hidden focus:border-sky-500 text-xs font-mono"
                      placeholder="GG/MM/AAAA"
                    />
                  </div>
                </div>

                {/* SEPARATORE GRAFICO (Requisito 4): linea orizzontale continua sottile grigio chiaro */}
                <div className="w-full pt-1 pb-1">
                  <div className="w-full h-px bg-slate-600/60" />
                </div>

                {/* 3. Titolo della traccia sottostante (espandibile automaticamente e trascinando il bordo inferiore) */}
                <div>
                  <label className="block text-[10px] font-medium text-slate-400 mb-0.5">
                    Titolo della traccia:
                  </label>
                  <div className="relative flex flex-col rounded border border-slate-700/80 bg-slate-900 focus-within:border-sky-500 overflow-hidden">
                    <textarea
                      ref={titleTextareaRef}
                      value={config.title}
                      onChange={(e) => onUpdateConfig({ title: e.target.value })}
                      rows={2}
                      wrap="soft"
                      style={{
                        minHeight: `${Math.max(52, config.titleBoxHeight ?? 52)}px`,
                        height:
                          localTitleHeight !== null
                            ? `${localTitleHeight}px`
                            : undefined,
                      }}
                      className="w-full px-2 py-1.5 bg-transparent text-white placeholder-slate-500 focus:outline-hidden text-xs leading-relaxed resize-none whitespace-pre-wrap break-words overflow-hidden"
                      placeholder="Titolo dell'esercizio della verifica..."
                    />
                    {/* Maniglia inferiore per espandere/ridimensionare manualmente il campo */}
                    <div
                      onPointerDown={handleTitleBorderResizeStart}
                      title="Trascina verso il basso per espandere il campo Titolo della traccia"
                      className="h-2.5 w-full bg-slate-800/70 hover:bg-sky-500/20 border-t border-slate-700/60 flex items-center justify-center cursor-ns-resize transition-colors shrink-0"
                    >
                      <span className="w-7 h-0.5 rounded-full bg-slate-500/80" />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SEZIONE 2: MODALITÀ DI IMPAGINAZIONE A4 (Requisito 9) */}
          <div className="rounded-lg border border-white/10 bg-slate-950/50 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('layout')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-850 hover:bg-slate-800 text-left font-semibold text-slate-200 transition-colors cursor-pointer text-[11px]"
            >
              <div className="flex items-center gap-1.5">
                <Columns2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Impaginazione A4</span>
              </div>
              {openSections.layout ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {openSections.layout && (
              <div className="p-2 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ layoutMode: 'single' })}
                    className={`p-1.5 rounded-md border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      config.layoutMode === 'single'
                        ? 'bg-sky-950/60 border-sky-500 text-white ring-1 ring-sky-500'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[11px]">1 Traccia</span>
                      {config.layoutMode === 'single' && <Check className="w-3 h-3 text-sky-400" />}
                    </div>
                    <span className="text-[9px] text-slate-400 leading-tight">Intero foglio A4</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ layoutMode: 'double' })}
                    className={`p-1.5 rounded-md border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      config.layoutMode === 'double'
                        ? 'bg-amber-950/60 border-amber-500 text-white ring-1 ring-amber-500'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 font-semibold text-[11px]">
                        <span>2 Tracce</span>
                        <Scissors className="w-2.5 h-2.5 text-amber-400" />
                      </div>
                      {config.layoutMode === 'double' && <Check className="w-3 h-3 text-amber-400" />}
                    </div>
                    <span className="text-[9px] text-slate-400 leading-tight">Con linea di taglio</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* SEZIONE 3: VISTE E PIANI DI PROIEZIONE */}
          <div className="rounded-lg border border-white/10 bg-slate-950/50 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('views')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-850 hover:bg-slate-800 text-left font-semibold text-slate-200 transition-colors cursor-pointer text-[11px]"
            >
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span>Viste e Piani</span>
              </div>
              {openSections.views ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {openSections.views && (
              <div className="p-2 space-y-1 text-[11px]">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex items-center gap-1.5 p-1.5 rounded bg-slate-900 border border-white/5 hover:border-white/20 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={config.showPO}
                      onChange={(e) => onUpdateConfig({ showPO: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-slate-200 truncate">P.O.</span>
                      <span className="text-[9px] text-slate-400 truncate">Dall&apos;alto</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-1.5 p-1.5 rounded bg-slate-900 border border-white/5 hover:border-white/20 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={config.showPV}
                      onChange={(e) => onUpdateConfig({ showPV: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-slate-200 truncate">P.V.</span>
                      <span className="text-[9px] text-slate-400 truncate">Frontale</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-1.5 p-1.5 rounded bg-slate-900 border border-white/5 hover:border-white/20 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={config.showPL}
                      onChange={(e) => onUpdateConfig({ showPL: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-slate-200 truncate">P.L.</span>
                      <span className="text-[9px] text-slate-400 truncate">Laterale</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-1.5 p-1.5 rounded bg-slate-900 border border-white/5 hover:border-white/20 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={config.show3DView}
                      onChange={(e) => onUpdateConfig({ show3DView: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-slate-200 truncate">Vista 3D</span>
                      <span className="text-[9px] text-slate-400 truncate">Assonometria</span>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* SEZIONE 4: ELEMENTI GRAFICI DELLA TRACCIA (Requisito 5: controllo vertici punti notevoli rimosso) */}
          <div className="rounded-lg border border-white/10 bg-slate-950/50 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('elements')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-850 hover:bg-slate-800 text-left font-semibold text-slate-200 transition-colors cursor-pointer text-[11px]"
            >
              <div className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-purple-400" />
                <span>Elementi grafici</span>
              </div>
              {openSections.elements ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {openSections.elements && (
              <div className="p-2 space-y-1.5 text-[11px]">
                {/* Controlli rapidi Mostra / Nascondi tutto */}
                <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-white/10">
                  <span className="text-[10px] text-slate-400 font-medium">Controlli rapidi:</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleShowAll}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer text-[9px] flex items-center gap-1"
                    >
                      <Eye className="w-2.5 h-2.5 text-emerald-400" />
                      <span>Mostra tutto</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleHideAll}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer text-[9px] flex items-center gap-1"
                    >
                      <EyeOff className="w-2.5 h-2.5 text-rose-400" />
                      <span>Nascondi tutto</span>
                    </button>
                  </div>
                </div>

                {/* Singoli elementi attivabili */}
                <div className="space-y-1">
                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Spigoli visibili</span>
                    <input
                      type="checkbox"
                      checked={config.showVisibleEdges}
                      onChange={(e) => onUpdateConfig({ showVisibleEdges: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Linee nascoste (tratteggio)</span>
                    <input
                      type="checkbox"
                      checked={config.showHiddenLines}
                      onChange={(e) => onUpdateConfig({ showHiddenLines: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Linee di costruzione e proiettanti</span>
                    <input
                      type="checkbox"
                      checked={config.showConstructionLines}
                      onChange={(e) => onUpdateConfig({ showConstructionLines: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  {/* NOTE: «Vertici punti notevoli» è stato rimosso per Requisito 5 */}

                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Lettere identificative vertici (A&apos;, A&apos;&apos;, A&apos;&apos;&apos;)</span>
                    <input
                      type="checkbox"
                      checked={config.showVertexLabels}
                      onChange={(e) => onUpdateConfig({ showVertexLabels: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Assi di simmetria</span>
                    <input
                      type="checkbox"
                      checked={config.showSymmetryAxes}
                      onChange={(e) => onUpdateConfig({ showSymmetryAxes: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                    <span className="text-slate-200">Quote dimensionali</span>
                    <input
                      type="checkbox"
                      checked={config.showDimensions}
                      onChange={(e) => onUpdateConfig({ showDimensions: e.target.checked })}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </label>

                  {projection.sectionResult?.hasIntersection && (
                    <>
                      <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                        <span className="text-slate-200">Tracce del piano di sezione</span>
                        <input
                          type="checkbox"
                          checked={config.showSectionTraces}
                          onChange={(e) => onUpdateConfig({ showSectionTraces: e.target.checked })}
                          className="rounded accent-sky-600 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between p-1 rounded hover:bg-white/5 cursor-pointer">
                        <span className="text-slate-200">Contorni e tratteggio sezione</span>
                        <input
                          type="checkbox"
                          checked={config.showSectionContours}
                          onChange={(e) => onUpdateConfig({ showSectionContours: e.target.checked })}
                          className="rounded accent-sky-600 cursor-pointer"
                        />
                      </label>
                    </>
                  )}
                </div>

                {/* Ribaltamento 4° quadrante */}
                {config.showConstructionLines && (
                  <div className="pt-1.5 border-t border-white/10 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Ribaltamento 4° quadrante:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ showCompassArcs: true, showLine45: false })}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                          config.showCompassArcs && !config.showLine45
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        Arco
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ showCompassArcs: false, showLine45: true })}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                          config.showLine45
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        45°
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* 2. ANTEPRIMA DI STAMPA PERMANENTE E ZOOMABILE A DESTRA (Requisiti 3 e 6) */}
      <section className="flex-1 h-full min-w-0 min-h-0 bg-slate-950 flex flex-col overflow-hidden relative">
        {/* Barra superiore dell'anteprima permanente */}
        <div className="px-3 py-1.5 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white text-xs">Anteprima reale di stampa</span>
            <span className="text-[10px] text-amber-400 font-mono bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded">
              {config.layoutMode === 'double' ? 'A4 Verticale · 2 Tracce con linea di taglio' : 'A4 Verticale · 1 Traccia intera'}
            </span>
          </div>

          {/* Controlli Zoom Anteprima (Requisito 6) */}
          <div className="flex items-center gap-1 bg-slate-900 border border-white/10 rounded-md p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
              className="p-1 text-slate-300 hover:text-white rounded hover:bg-white/10 cursor-pointer"
              title="Riduci zoom (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="text-[10px] font-mono px-1.5 py-0.5 text-slate-300 hover:text-white cursor-pointer rounded hover:bg-white/5"
              title="Reimposta zoom a 100% e ricentra"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.1).toFixed(2))))}
              className="p-1 text-slate-300 hover:text-white rounded hover:bg-white/10 cursor-pointer"
              title="Aumenta zoom (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3 bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={handleFitZoom}
              className="p-1 text-slate-300 hover:text-white rounded hover:bg-white/10 cursor-pointer flex items-center gap-1 text-[10px] px-1.5"
              title="Adatta foglio all'area utile dello schermo e ricentra"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Adatta</span>
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="p-1 text-slate-300 hover:text-white rounded hover:bg-white/10 cursor-pointer"
              title="Ripristina scala iniziale (1:1) e posizione centrata"
            >
              <RotateCcw className="w-3 h-3 text-slate-400 hover:text-white" />
            </button>
          </div>
        </div>

        {/* Viewport dell'anteprima con zoom e spostamento tramite click & drag (Requisiti 3 e 6) */}
        <div
          ref={previewViewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`flex-1 w-full h-full min-w-0 min-h-0 overflow-hidden p-4 flex items-center justify-center bg-slate-950 relative select-none ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(255, 255, 255, 0.05) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            touchAction: 'none',
          }}
          title="Fai clic e trascina per spostare il foglio · Usa la rotellina per lo zoom"
        >
          {/* Foglio A4 centrato, proporzionato, zoomabile con rotellina e trascinabile (Requisito 3) */}
          <div
            className="shadow-2xl shadow-black ring-1 ring-slate-800 bg-white shrink-0 my-auto will-change-transform"
            style={{
              width: `${210 * 3.4 * zoom}px`,
              height: `${297 * 3.4 * zoom}px`,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0px)`,
              transition: isPanning ? 'none' : 'transform 75ms ease-out',
            }}
          >
            <ExamWorksheetSVG
              id="exam-worksheet-svg"
              config={config}
              projection={projection}
              solids={solids}
              settings={settings}
              sectionConfig={sectionConfig}
              interactive3D={true}
              onUpdateConfig={onUpdateConfig}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
