import React, { useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  X,
  Eye,
  Compass,
  Rotate3d,
  Layers,
  FastForward,
} from 'lucide-react';

export interface CadTrueSectionAnimationPanelProps {
  isOpen: boolean;
  isPlaying: boolean;
  /**
   * Valore di progresso complessivo normalizzato:
   * 0.0 -> Inizio Fase 1 (Sviluppo 3D piani triedro)
   * 1.0 -> Fine Fase 1 / Inizio Fase 2 (Ribaltamento piano secante e Vera Forma)
   * 2.0 -> Fine Fase 2 / Inizio Fase 3 (Composizione della Tavola 2D tecnica A4)
   * 3.0 -> Fine Fase 3 (Tavola tecnica 2D completa di proiezioni e vera forma)
   */
  progress: number;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (progress: number) => void;
  onRestartAll: () => void;
  onRestartPhase2: () => void;
  onClose: () => void;
  onSetCameraView?: (view: 'front' | 'iso') => void;
}

/**
 * Barra orizzontale di controllo per l'animazione didattica combinata
 * «Animazione Vera Forma Sezione» (Fase 1: Sviluppo 3D + Fase 2: Ribaltamento piano secante + Fase 3: Composizione Tavola 2D).
 * Ancorata nella parte inferiore della Vista 3D.
 */
export const CadTrueSectionAnimationPanel: React.FC<CadTrueSectionAnimationPanelProps> = ({
  isOpen,
  isPlaying,
  progress,
  onPlay,
  onPause,
  onSeek,
  onRestartAll,
  onRestartPhase2,
  onClose,
  onSetCameraView,
}) => {
  const isDraggingRef = useRef(false);
  const wasPlayingBeforeDragRef = useRef(false);

  if (!isOpen) return null;

  const isPhase1 = progress < 1.0;
  const isPhase2 = progress >= 1.0 && progress < 2.0;
  const isPhase3 = progress >= 2.0;
  const totalPct = Math.min(100, Math.round((progress / 3.0) * 100));

  const handleSliderPointerDown = () => {
    isDraggingRef.current = true;
    wasPlayingBeforeDragRef.current = isPlaying;
    if (isPlaying) {
      onPause();
    }
  };

  const handleSliderPointerUp = () => {
    isDraggingRef.current = false;
    if (wasPlayingBeforeDragRef.current) {
      onPlay();
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    onSeek(val);
  };

  return (
    <div
      className="w-full shrink-0 z-20 bg-slate-900 border-t border-slate-800 text-slate-100 select-none shadow-md"
      role="region"
      aria-label="Barra di controllo Animazione Vera Forma Sezione"
    >
      <div className="flex items-center justify-between px-3 py-1.5 gap-2 sm:gap-3 overflow-x-auto no-scrollbar min-h-[38px]">
        {/* GRUPPO SINISTRA: COMANDI PLAY/PAUSA, RIAVVIA E SOLO FASE 2 */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Singolo pulsante Play / Pausa */}
          <button
            type="button"
            onClick={isPlaying ? onPause : onPlay}
            className={`flex items-center justify-center p-1.5 px-2.5 rounded-md transition-all cursor-pointer shadow-xs gap-1.5 font-medium text-xs active:scale-95 ${
              isPlaying
                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
            title={isPlaying ? 'Metti in pausa (Spazio)' : 'Avvia riproduzione (Spazio)'}
            aria-label={isPlaying ? 'Pausa' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>

          {/* Riavvia dall'inizio */}
          <button
            type="button"
            onClick={onRestartAll}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer shrink-0"
            title="Riavvia animazione dall'inizio (Fase 1: Sviluppo + Fase 2: Ribaltamento + Fase 3: Tavola 2D)"
            aria-label="Riavvia"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
          </button>

          {/* Riavvia direttamente dalla Fase 2 (Ribaltamento) */}
          <button
            type="button"
            onClick={onRestartPhase2}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded-md border transition-all cursor-pointer shrink-0 ${
              isPhase2
                ? 'bg-rose-900/60 hover:bg-rose-800 text-rose-200 border-rose-500/40 ring-1 ring-rose-400/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-white/10'
            }`}
            title="Avvia direttamente la Fase 2 (Ribaltamento della sezione)"
            aria-label="Avvia Fase 2"
          >
            <FastForward className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden sm:inline text-[11px] font-medium">Solo Fase 2</span>
          </button>
        </div>

        {/* GRUPPO CENTRO: CURSORE TEMPORALE CONTINUO & PERCENTUALE */}
        <div className="flex-1 flex items-center gap-2 min-w-[140px] max-w-2xl mx-1 sm:mx-3">
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min={0}
              max={3}
              step={0.005}
              value={progress}
              onPointerDown={handleSliderPointerDown}
              onPointerUp={handleSliderPointerUp}
              onChange={handleSliderChange}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-violet-400 hover:accent-violet-300 focus:outline-none transition-all"
              style={{
                background:
                  progress <= 1.0
                    ? `linear-gradient(to right, #f59e0b 0%, #38bdf8 ${(progress / 3) * 100}%, #334155 ${(progress / 3) * 100}%, #334155 100%)`
                    : progress <= 2.0
                    ? `linear-gradient(to right, #f59e0b 0%, #38bdf8 33.3%, #f43f5e 33.3%, #fb7185 ${(progress / 3) * 100}%, #334155 ${(progress / 3) * 100}%, #334155 100%)`
                    : `linear-gradient(to right, #f59e0b 0%, #38bdf8 33.3%, #f43f5e 33.3%, #fb7185 66.7%, #8b5cf6 66.7%, #c084fc ${(progress / 3) * 100}%, #334155 ${(progress / 3) * 100}%, #334155 100%)`,
              }}
              title="Trascina il cursore lungo la sequenza dell'animazione a 3 fasi"
              aria-label="Cursore temporale dell'animazione"
            />
          </div>

          <span className="text-[11px] font-mono text-violet-300 min-w-[34px] text-right tabular-nums font-semibold shrink-0">
            {totalPct}%
          </span>
        </div>

        {/* GRUPPO DESTRA: VISTA TELECAMERA 3D & PULSANTE CHIUDI (X) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onSetCameraView && (
            <button
              type="button"
              onClick={() => onSetCameraView('iso')}
              className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs rounded-md border border-white/10 transition-colors cursor-pointer"
              title="Vista 3D (Assonometria didattica)"
            >
              <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden lg:inline text-[11px]">Vista 3D</span>
            </button>
          )}

          <div className="h-4 w-px bg-white/15 shrink-0 mx-0.5" />

          {/* Chiudi modalità Animazione Vera Forma (X) */}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-md transition-colors cursor-pointer shrink-0"
            title="Chiudi animazione Vera Forma (Esc)"
            aria-label="Chiudi animazione"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
