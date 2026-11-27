import React, { useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  X,
  Film,
  Eye,
  Compass,
} from 'lucide-react';

interface CadUnfoldAnimationPanelProps {
  isOpen: boolean;
  isPlaying: boolean;
  progress: number; // 0 to 1
  onPlay: () => void;
  onPause: () => void;
  onSeek: (progress: number) => void;
  onRestart: () => void;
  onClose: () => void;
  onSetCameraView?: (view: 'front' | 'iso') => void;
}

/**
 * Barra orizzontale compatta di controllo per la modalità «Sviluppo 3D».
 * Ancorata nella parte inferiore dell'area di lavoro (immediatamente sopra la barra inferiore CAD fissa).
 * Raggruppa i controlli (Play/Pausa, Cursore temporale, Riavvia, Viste Telecamera, Chiudi) in un'unica sequenza
 * essenziale senza testi ridondanti.
 */
export const CadUnfoldAnimationPanel: React.FC<CadUnfoldAnimationPanelProps> = ({
  isOpen,
  isPlaying,
  progress,
  onPlay,
  onPause,
  onSeek,
  onRestart,
  onClose,
  onSetCameraView,
}) => {
  const isDraggingRef = useRef(false);
  const wasPlayingBeforeDragRef = useRef(false);

  if (!isOpen) return null;

  const pct = Math.round(progress * 100);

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
      aria-label="Barra di controllo Sviluppo 3D"
    >
      <div className="flex items-center justify-between px-3 py-1.5 gap-2 sm:gap-3 overflow-x-auto no-scrollbar min-h-[38px]">
        {/* GRUPPO SINISTRA: IDENTIFICATORE MODALITÀ & COMANDI DI RIPRODUZIONE */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 text-amber-400 font-medium shrink-0"
            title="Modalità Sviluppo 3D del Triedro"
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] font-bold font-mono tracking-wider hidden md:inline text-amber-300">
              SVILUPPO 3D
            </span>
          </div>

          <div className="h-4 w-px bg-white/15 shrink-0" />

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
            onClick={onRestart}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer shrink-0"
            title="Riavvia animazione dall'inizio (0%)"
            aria-label="Riavvia"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* GRUPPO CENTRO: CURSORE TEMPORALE CONTINUO & PERCENTUALE */}
        <div className="flex-1 flex items-center gap-2 min-w-[140px] max-w-2xl mx-1 sm:mx-3">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="text-[10px] font-mono text-slate-400 hover:text-amber-400 transition-colors cursor-pointer shrink-0"
            title="Vai alla posizione iniziale (0% - Triedro 3D ortogonale)"
          >
            0%
          </button>

          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onPointerDown={handleSliderPointerDown}
              onPointerUp={handleSliderPointerUp}
              onChange={handleSliderChange}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400 hover:accent-amber-300 focus:outline-none transition-all"
              style={{
                background: `linear-gradient(to right, #f59e0b 0%, #38bdf8 ${
                  progress * 100
                }%, #334155 ${progress * 100}%, #334155 100%)`,
              }}
              title="Trascina il cursore lungo la linea temporale dell'animazione"
              aria-label="Cursore temporale di sviluppo"
            />
          </div>

          <button
            type="button"
            onClick={() => onSeek(1)}
            className="text-[10px] font-mono text-slate-400 hover:text-sky-400 transition-colors cursor-pointer shrink-0"
            title="Vai alla posizione finale (100% - Tavola di Monge 2D)"
          >
            100%
          </button>

          <span className="text-[11px] font-mono text-amber-300 min-w-[34px] text-right tabular-nums font-semibold shrink-0">
            {pct}%
          </span>
        </div>

        {/* GRUPPO DESTRA: SCORCIATOIE VISTA TELECAMERA & CHIUSURA MODALITÀ */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onSetCameraView && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onSetCameraView('front')}
                className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs rounded-md border border-white/10 transition-colors cursor-pointer"
                title="Vista Frontale (Tavola di Monge)"
              >
                <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="hidden lg:inline text-[11px]">Frontale</span>
              </button>
              <button
                type="button"
                onClick={() => onSetCameraView('iso')}
                className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs rounded-md border border-white/10 transition-colors cursor-pointer"
                title="Vista 3D (Assonometria)"
              >
                <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden lg:inline text-[11px]">Vista 3D</span>
              </button>
            </div>
          )}

          <div className="h-4 w-px bg-white/15 shrink-0 mx-0.5" />

          {/* Chiudi modalità Sviluppo 3D */}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-md transition-colors cursor-pointer shrink-0"
            title="Chiudi modalità Sviluppo 3D (Esc)"
            aria-label="Chiudi Sviluppo 3D"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
