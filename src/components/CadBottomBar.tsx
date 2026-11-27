import React, { useState } from 'react';
import {
  ArrowUpDown,
  Compass,
  Magnet,
  Move,
  Redo,
  Undo,
} from 'lucide-react';
import {
  ProjectionRenderSettings,
  SolidInstance,
  TriedroConfig,
} from '../types/geometry';
import { MAGNETIC_SNAP_DEFAULT_TOLERANCE } from '../engine/magneticSnapEngine';

interface CadBottomBarProps {
  workspaceMode: '3d' | '2d';
  triedroConfig: TriedroConfig;
  onUpdateTriedroConfig: (patch: Partial<TriedroConfig>) => void;
  solids: SolidInstance[];
  selectedSolidId: string | null;
  renderSettings?: ProjectionRenderSettings;
  onUpdateRenderSettings?: (patch: Partial<ProjectionRenderSettings>) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

/**
 * Icona personalizzata per il comando di trasparenza dei solidi 3D:
 * Rappresenta una piramide divisa visivamente in due metà:
 * - Metà sinistra: nitida, piena e opaca (fill solido ad alta opacità)
 * - Metà destra: trasparente, con contorni visibili ed effetto di trasparenza riconoscibile
 */
const PyramidTransparencyIcon: React.FC<{ className?: string }> = ({
  className = 'w-3.5 h-3.5',
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Metà sinistra: piena, nitida e opaca */}
    <path
      d="M 12 3 L 3 19 L 12 21 Z"
      fill="currentColor"
      fillOpacity="0.9"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    {/* Metà destra: trasparente con contorni visibili ed effetto trasparenza */}
    <path
      d="M 12 3 L 21 19 L 12 21 Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    {/* Tratteggio/linea interna per comunicare immediatamente la trasparenza geometrica */}
    <line
      x1="12"
      y1="11.5"
      x2="17.5"
      y2="19.8"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeDasharray="2 1.5"
      strokeOpacity="0.75"
    />
  </svg>
);

export const CadBottomBar: React.FC<CadBottomBarProps> = ({
  workspaceMode,
  triedroConfig,
  onUpdateTriedroConfig,
  solids,
  selectedSolidId,
  renderSettings,
  onUpdateRenderSettings,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  // Requisito 3: La barra inferiore è specifica dei comandi 3D ed è visibile esclusivamente in modalità 3D
  if (workspaceMode !== '3d') {
    return null;
  }

  const selectedSolid = solids.find((s) => s.id === selectedSolidId);
  const isMagneticSnapActive = triedroConfig.enableMagneticSnap ?? true;
  const snapTolerance =
    triedroConfig.snapTolerance ?? MAGNETIC_SNAP_DEFAULT_TOLERANCE;

  // Trasparenza solidi: da 0% (opaco) a 100% (trasparente)
  const configTransparency = Math.round(
    (triedroConfig.solidsTransparency ?? 0) * 100
  );
  const [localTransparency, setLocalTransparency] = React.useState(configTransparency);

  React.useEffect(() => {
    setLocalTransparency(configTransparency);
  }, [configTransparency]);

  const handleTransparencyChange = (valNum: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(valNum)));
    setLocalTransparency(clamped);
    const fraction = clamped / 100;
    // Notifica immediata a latenza zero alla scena 3D
    window.dispatchEvent(
      new CustomEvent('cad:solids-transparency', { detail: fraction })
    );
    // Aggiornamento persistente della configurazione
    onUpdateTriedroConfig({ solidsTransparency: fraction });
  };

  const isXYActive = (triedroConfig.dragMode ?? 'XY') === 'XY';
  const isZActive = triedroConfig.dragMode === 'Z';

  return (
    <footer
      className="w-full shrink-0 z-30 bg-slate-900 border-t border-slate-800 text-white select-none text-xs"
      role="toolbar"
      aria-label="Barra comandi inferiore fissa CAD 3D"
    >
      <div className="flex items-center justify-between px-2 sm:px-3 py-1 gap-1.5 sm:gap-3 overflow-x-auto no-scrollbar min-h-[38px] sm:min-h-[36px]">
        {/* GRUPPO SINISTRA: TRASCINAMENTO XY / Z, SNAP MAGNETICO & TRASPARENZA SOLIDI */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Categoria 1: Modalità di Trascinamento 3D (XY e Z perfettamente simmetrici) */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Comando Piano XY (PO): una sola croce con sigla 'XY' affiancata, evidenziata insieme nello stato attivo */}
            <button
              type="button"
              onClick={() => onUpdateTriedroConfig({ dragMode: 'XY' })}
              className={`flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 min-w-[34px] sm:min-w-0 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer active:scale-95 ${
                isXYActive
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
              title="Piano XY (P.O.): trascinamento orizzontale sul piano di proiezione orizzontale"
              aria-label="Piano XY (PO)"
            >
              <Move className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
              <span>XY</span>
            </button>

            {/* Comando Quota Z (Altezza): icona e sigla 'Z' con medesime proporzioni e stile */}
            <button
              type="button"
              onClick={() => onUpdateTriedroConfig({ dragMode: 'Z' })}
              className={`flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 min-w-[34px] sm:min-w-0 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer active:scale-95 ${
                isZActive
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
              title="Quota Z (Altezza): trascinamento verticale in quota"
              aria-label="Quota Z (Altezza)"
            >
              <ArrowUpDown className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
              <span>Z</span>
            </button>
          </div>

          {/* Separatore */}
          <div className="h-4 w-px bg-white/20 shrink-0 mx-0.5" />

          {/* Categoria 2: Snap Magnetico */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateTriedroConfig({
                  enableMagneticSnap: !isMagneticSnapActive,
                })
              }
              className={`flex items-center justify-center p-2 sm:p-1.5 min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 rounded-md text-xs font-medium transition-colors cursor-pointer active:scale-95 ${
                isMagneticSnapActive
                  ? 'bg-cyan-600 text-white shadow-xs ring-1 ring-cyan-400/50'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title={`Snap magnetico: ${isMagneticSnapActive ? 'Attivo' : 'Disattivo'} (aggancio automatico alle facce con tolleranza ${snapTolerance} mm)`}
              aria-label="Snap magnetico"
            >
              <Magnet className="w-3.5 h-3.5 shrink-0" />
              {isMagneticSnapActive && (
                <span className="w-1.5 h-1.5 ml-1 rounded-full bg-cyan-300 inline-block animate-pulse" />
              )}
            </button>

            {isMagneticSnapActive && (
              <div className="flex items-center pl-1 text-[11px] text-slate-300 gap-1 border-l border-white/10 shrink-0">
                <select
                  value={snapTolerance}
                  onChange={(e) =>
                    onUpdateTriedroConfig({
                      snapTolerance: Number(e.target.value),
                    })
                  }
                  className="bg-slate-800 text-cyan-300 text-[10px] font-mono px-1 py-1 sm:py-0.5 rounded border border-white/15 cursor-pointer outline-none focus:ring-1 focus:ring-cyan-400"
                  title="Tolleranza raggio di aggancio snap (mm)"
                >
                  <option value={4}>4 mm</option>
                  <option value={6}>6 mm</option>
                  <option value={8}>8 mm</option>
                  <option value={12}>12 mm</option>
                  <option value={16}>16 mm</option>
                </select>
              </div>
            )}
          </div>

          {/* Separatore */}
          <div className="h-4 w-px bg-white/20 shrink-0 mx-0.5" />

          {/* Categoria 3: Controllo Trasparenza Solidi 3D con icona piramide metà opaca / metà trasparente e cursore compatto */}
          <div
            className="flex items-center gap-1.5 px-2 py-1 sm:py-0.5 rounded-md bg-white/5 border border-white/10 shrink-0 h-8 sm:h-6.5 text-slate-300 hover:text-white transition-colors"
            title={`Trasparenza solidi 3D: ${localTransparency}% (${100 - localTransparency}% opacità)`}
          >
            <PyramidTransparencyIcon className="w-3.5 h-3.5 text-sky-400" />
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={localTransparency}
              onChange={(e) => handleTransparencyChange(Number(e.target.value))}
              onInput={(e) =>
                handleTransparencyChange(
                  Number((e.target as HTMLInputElement).value)
                )
              }
              className="w-12 sm:w-16 md:w-20 h-1 bg-slate-700 rounded-full appearance-none cursor-pointer accent-sky-400 hover:accent-sky-300 focus:outline-hidden [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-sky-400 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-sky-400 [&::-moz-range-thumb]:border-0"
              aria-label="Regola trasparenza solidi 3D da 0% a 100%"
            />
            <span className="text-[10px] font-mono font-medium text-slate-300 min-w-[24px] text-right tabular-nums">
              {localTransparency}%
            </span>
          </div>

          {/* Separatore */}
          <div className="h-4 w-px bg-white/20 shrink-0 mx-0.5" />

          {/* Categoria 4: Pulsanti Undo e Redo */}
          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Annulla e ripristina modifiche">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className={`flex items-center justify-center gap-1 px-2 py-1.5 sm:px-2 sm:py-1 min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 rounded-md text-xs font-medium transition-colors ${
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
              className={`flex items-center justify-center gap-1 px-2 py-1.5 sm:px-2 sm:py-1 min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 rounded-md text-xs font-medium transition-colors ${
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

        {/* GRUPPO CENTRO/DESTRA: INFORMAZIONI GEOMETRICHE & COORDINATE LIVE */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-hidden ml-auto">
          {selectedSolid ? (
            <div
              className="flex items-center gap-1 sm:gap-2 px-1.5 sm:px-2 py-1 sm:py-0.5 bg-white/10 rounded-md text-slate-200 font-mono text-[10px] sm:text-[11px] tabular-nums shrink-0"
              title={`Coordinate del solido ${selectedSolid.name}: X = ${selectedSolid.transform.position.x} mm, Y = ${selectedSolid.transform.position.y} mm, Z = ${selectedSolid.transform.position.z} mm`}
            >
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/20 inline-block"
                style={{ backgroundColor: selectedSolid.color }}
              />
              <span className="font-semibold text-white font-sans truncate max-w-[65px] sm:max-w-[110px] hidden xs:inline">
                {selectedSolid.name}
              </span>
              <span className="text-slate-500 hidden xs:inline">·</span>
              <span className="text-cyan-300 font-medium">
                X:{selectedSolid.transform.position.x}
              </span>
              <span className="text-slate-500">/</span>
              <span className="text-emerald-300 font-medium">
                Y:{selectedSolid.transform.position.y}
              </span>
              <span className="text-slate-500">/</span>
              <span className="text-amber-300 font-medium">
                Z:{selectedSolid.transform.position.z}
              </span>
            </div>
          ) : (
            <div className="text-slate-400 italic text-[11px] px-2 py-0.5 shrink-0 hidden md:block">
              <span>
                Nessun solido selezionato · Clicca su un solido 3D per manipolarlo
              </span>
            </div>
          )}

          {/* BADGE STATO MODALITÀ TRIEDRO 3D */}
          <div className="hidden xl:flex items-center gap-1.5 pl-2 border-l border-white/10 text-[10px] text-slate-400 shrink-0 font-mono">
            <Compass className="w-3 h-3 text-slate-500 shrink-0" />
            <span>Triedro P.O. · P.V. · P.L.</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
