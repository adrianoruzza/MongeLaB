import React from 'react';
import { PenTool, RotateCcw, AlertCircle } from 'lucide-react';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

interface Cad2DHatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasSection: boolean;
  hatchAngleDeg: number;
  hatchLineWidth: number;
  hatchSpacingMm: number;
  onUpdateSectionHatch: (patch: {
    hatchAngleDeg?: number;
    hatchLineWidth?: number;
    hatchSpacingMm?: number;
  }) => void;
}

export const DEFAULT_HATCH_CONFIG = {
  hatchAngleDeg: 45,
  hatchLineWidth: 0.25,
  hatchSpacingMm: 3.0,
};

export const Cad2DHatchModal: React.FC<Cad2DHatchModalProps> = ({
  isOpen,
  onClose,
  hasSection,
  hatchAngleDeg,
  hatchLineWidth,
  hatchSpacingMm,
  onUpdateSectionHatch,
}) => {
  const handleReset = () => {
    onUpdateSectionHatch(DEFAULT_HATCH_CONFIG);
  };

  const angle = hatchAngleDeg ?? 45;
  const lineWidth = hatchLineWidth ?? 0.25;
  const spacing = hatchSpacingMm ?? 3.0;

  return (
    <DraggableFloatingWindow
      id="cad-2d-hatch-modal"
      title="Tratteggio Sezione 2D"
      subtitle="Regolazione grafica in tempo reale"
      icon={<PenTool className="w-4 h-4 text-rose-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-76 sm:w-80"
      maxHeightClass="max-h-[82vh]"
      headerActions={
        <button
          type="button"
          onClick={handleReset}
          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
          title="Ripristina tratteggio predefinito (45°, 0.25 mm, 3 mm)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="p-3 space-y-2.5 text-xs text-slate-200">
        {!hasSection && (
          <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-800/60 text-amber-200 text-[11px] flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="block text-amber-300 font-semibold mb-0.5">
                Nessuna sezione attiva sulla tavola
              </strong>
              <span>
                Attiva un piano di taglio dal menu «SEZIONE» per visualizzare il tratteggio in tempo reale.
              </span>
            </div>
          </div>
        )}

        {/* 1. Inclinazione del tratteggio */}
        <div className="p-2.5 bg-slate-800/60 rounded-lg border border-slate-700/50 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-white text-[11px]">Inclinazione</span>
            <span className="font-mono font-bold text-rose-300 bg-rose-950/60 border border-rose-800/60 px-1.5 py-0.5 rounded text-[11px]">
              {angle}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            step={5}
            value={angle}
            onChange={(e) =>
              onUpdateSectionHatch({ hatchAngleDeg: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-400"
          />
          <div className="flex items-center gap-1.5 pt-1">
            <span className="text-[10px] text-slate-400">Preset:</span>
            {[30, 45, 60].map((presetAngle) => (
              <button
                key={presetAngle}
                type="button"
                onClick={() => onUpdateSectionHatch({ hatchAngleDeg: presetAngle })}
                className={`px-1.5 py-0.5 text-[10px] rounded font-mono transition-colors cursor-pointer border ${
                  angle === presetAngle
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {presetAngle}°
              </button>
            ))}
          </div>
        </div>

        {/* 2. Spessore delle linee di tratteggio */}
        <div className="p-2.5 bg-slate-800/60 rounded-lg border border-slate-700/50 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-white text-[11px]">Spessore linea</span>
            <span className="font-mono font-bold text-rose-300 bg-rose-950/60 border border-rose-800/60 px-1.5 py-0.5 rounded text-[11px]">
              {lineWidth.toFixed(2)} mm
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.8}
            step={0.05}
            value={lineWidth}
            onChange={(e) =>
              onUpdateSectionHatch({ hatchLineWidth: parseFloat(e.target.value) })
            }
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-400"
          />
        </div>

        {/* 3. Spaziatura / Passo */}
        <div className="p-2.5 bg-slate-800/60 rounded-lg border border-slate-700/50 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-white text-[11px]">Spaziatura (Passo)</span>
            <span className="font-mono font-bold text-rose-300 bg-rose-950/60 border border-rose-800/60 px-1.5 py-0.5 rounded text-[11px]">
              {spacing.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            min={1.0}
            max={8.0}
            step={0.5}
            value={spacing}
            onChange={(e) =>
              onUpdateSectionHatch({ hatchSpacingMm: parseFloat(e.target.value) })
            }
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-400"
          />
        </div>

        {/* Anteprima grafica */}
        <div className="p-2 bg-slate-950 rounded-lg border border-slate-800 flex items-center justify-between">
          <span className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">
            Anteprima
          </span>
          <div className="w-24 h-6 bg-slate-900 rounded border border-slate-800 relative overflow-hidden">
            <svg width="100%" height="100%">
              <defs>
                <pattern
                  id="hatch-preview-pattern"
                  width={spacing * 2.5}
                  height={spacing * 2.5}
                  patternTransform={`rotate(${angle})`}
                  patternUnits="userSpaceOnUse"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2={spacing * 2.5}
                    stroke="#F43F5E"
                    strokeWidth={lineWidth * 2}
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#hatch-preview-pattern)" />
            </svg>
          </div>
        </div>
      </div>
    </DraggableFloatingWindow>
  );
};
