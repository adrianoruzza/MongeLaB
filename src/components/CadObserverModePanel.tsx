import React, { useEffect } from 'react';
import {
  UserCheck,
  X,
  Compass,
  Eye,
  ArrowDownCircle,
  Square,
  ArrowRightCircle,
} from 'lucide-react';

export type ObserverPlane = 'PO' | 'PV' | 'PL';

interface CadObserverModePanelProps {
  isOpen: boolean;
  selectedPlane: ObserverPlane;
  onSelectPlane: (plane: ObserverPlane) => void;
  onClose: () => void;
  isCameraAligned?: boolean;
  onToggleCameraAlign?: () => void;
}

/**
 * Barra orizzontale compatta di controllo per la «Modalità osservatore».
 * Ancorata nella parte inferiore dell'area di lavoro 3D (immediatamente sopra la barra inferiore CAD fissa).
 * Fornisce selezione immediata tra Piano Orizzontale (PO), Piano Verticale (PV) e Piano Laterale (PL),
 * con comando di chiusura rapida (Esc) e allineamento telecamera.
 */
export const CadObserverModePanel: React.FC<CadObserverModePanelProps> = ({
  isOpen,
  selectedPlane,
  onSelectPlane,
  onClose,
  isCameraAligned = false,
  onToggleCameraAlign,
}) => {
  // Gestione scorciatoie tastiera: Esc per chiudere, 1=PO, 2=PV, 3=PL
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignora se l'utente sta digitando in un campo input o textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === '1') {
        e.preventDefault();
        onSelectPlane('PO');
      } else if (e.key === '2') {
        e.preventDefault();
        onSelectPlane('PV');
      } else if (e.key === '3') {
        e.preventDefault();
        onSelectPlane('PL');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onSelectPlane]);

  if (!isOpen) return null;

  return (
    <div
      className="w-full shrink-0 z-20 bg-slate-900 border-t border-slate-800 text-slate-100 select-none shadow-md animate-in fade-in duration-200"
      role="region"
      aria-label="Barra di controllo Modalità osservatore"
    >
      <div className="flex items-center justify-between px-3 py-1.5 gap-2 sm:gap-3 overflow-x-auto no-scrollbar min-h-[38px]">
        {/* GRUPPO SINISTRA: IDENTIFICATORE MODALITÀ OSSERVATORE */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 text-sky-400 font-medium shrink-0"
            title="Modalità Didattica Osservatore nel Triedro"
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0 text-sky-400" />
            <span className="text-[11px] font-bold font-mono tracking-wider text-sky-300">
              MODALITÀ OSSERVATORE
            </span>
          </div>

          <div className="h-4 w-px bg-white/15 shrink-0 hidden sm:block" />

          <span className="text-[10px] text-slate-400 hidden xl:inline font-mono">
            Punto di vista e raggi proiettanti
          </span>
        </div>

        {/* GRUPPO CENTRO: I TRE PULSANTI DEI PIANI DI PROIEZIONE (PO, PV, PL) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* 1. Piano Orizzontale (PO) - Vista dall'alto */}
          <button
            type="button"
            onClick={() => onSelectPlane('PO')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer border ${
              selectedPlane === 'PO'
                ? 'bg-emerald-950/80 text-white border-emerald-500 ring-1 ring-emerald-400/50 shadow-xs'
                : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 border-slate-700/70'
            }`}
            title="Piano Orizzontale (P.O.) — Osservazione dall'alto (Tasto 1)"
            aria-pressed={selectedPlane === 'PO'}
          >
            <ArrowDownCircle
              className={`w-3.5 h-3.5 shrink-0 ${
                selectedPlane === 'PO' ? 'text-emerald-400' : 'text-slate-400'
              }`}
            />
            <span className="font-semibold text-[11px]">Piano orizzontale (PO)</span>
            <span
              className={`text-[9px] px-1 py-0.2 rounded font-mono font-bold ${
                selectedPlane === 'PO'
                  ? 'bg-emerald-500/30 text-emerald-200'
                  : 'bg-slate-900 text-slate-400'
              }`}
            >
              Dall'alto
            </span>
          </button>

          {/* 2. Piano Verticale (PV) - Vista frontale */}
          <button
            type="button"
            onClick={() => onSelectPlane('PV')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer border ${
              selectedPlane === 'PV'
                ? 'bg-sky-950/80 text-white border-sky-500 ring-1 ring-sky-400/50 shadow-xs'
                : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 border-slate-700/70'
            }`}
            title="Piano Verticale (P.V.) — Osservazione frontale (Tasto 2)"
            aria-pressed={selectedPlane === 'PV'}
          >
            <Square
              className={`w-3.5 h-3.5 shrink-0 ${
                selectedPlane === 'PV' ? 'text-sky-400' : 'text-slate-400'
              }`}
            />
            <span className="font-semibold text-[11px]">Piano verticale (PV)</span>
            <span
              className={`text-[9px] px-1 py-0.2 rounded font-mono font-bold ${
                selectedPlane === 'PV'
                  ? 'bg-sky-500/30 text-sky-200'
                  : 'bg-slate-900 text-slate-400'
              }`}
            >
              Frontale
            </span>
          </button>

          {/* 3. Piano Laterale (PL) - Vista laterale */}
          <button
            type="button"
            onClick={() => onSelectPlane('PL')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer border ${
              selectedPlane === 'PL'
                ? 'bg-amber-950/80 text-white border-amber-500 ring-1 ring-amber-400/50 shadow-xs'
                : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 border-slate-700/70'
            }`}
            title="Piano Laterale (P.L.) — Osservazione laterale sinistra (Tasto 3)"
            aria-pressed={selectedPlane === 'PL'}
          >
            <ArrowRightCircle
              className={`w-3.5 h-3.5 shrink-0 ${
                selectedPlane === 'PL' ? 'text-amber-400' : 'text-slate-400'
              }`}
            />
            <span className="font-semibold text-[11px]">Piano laterale (PL)</span>
            <span
              className={`text-[9px] px-1 py-0.2 rounded font-mono font-bold ${
                selectedPlane === 'PL'
                  ? 'bg-amber-500/30 text-amber-200'
                  : 'bg-slate-900 text-slate-400'
              }`}
            >
              Laterale
            </span>
          </button>
        </div>

        {/* GRUPPO DESTRA: ALLINEAMENTO TELECAMERA & CHIUDI MODALITÀ */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleCameraAlign && (
            <button
              type="button"
              onClick={onToggleCameraAlign}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                isCameraAligned
                  ? 'bg-sky-600 hover:bg-sky-500 text-white border-sky-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-white/10'
              }`}
              title={
                isCameraAligned
                  ? "Ripristina vista 3D assonometrica libera"
                  : "Allinea la telecamera 3D lungo lo sguardo dell'osservatore"
              }
            >
              {isCameraAligned ? (
                <>
                  <Compass className="w-3.5 h-3.5 text-white shrink-0" />
                  <span className="hidden md:inline text-[11px]">Vista 3D</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="hidden md:inline text-[11px]">Vista osservatore</span>
                </>
              )}
            </button>
          )}

          <div className="h-4 w-px bg-white/15 shrink-0 mx-0.5" />

          {/* Chiudi modalità osservatore */}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 p-1.5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-md transition-colors cursor-pointer shrink-0"
            title="Chiudi modalità osservatore (Esc)"
            aria-label="Chiudi modalità osservatore"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
