import React from 'react';
import { Type, RotateCcw, Check } from 'lucide-react';
import { VertexLabelsTypographyConfig } from '../types/geometry';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

interface Cad2DLetteringModalProps {
  isOpen: boolean;
  onClose: () => void;
  typography?: VertexLabelsTypographyConfig;
  onUpdateTypography: (patch: Partial<VertexLabelsTypographyConfig>) => void;
  isFront?: boolean;
  onFocus?: () => void;
}

export const DEFAULT_VERTEX_TYPOGRAPHY: VertexLabelsTypographyConfig = {
  fontSizeMm: 2.5,
  fontFamily: '"Inter", sans-serif',
};

const FONT_OPTIONS = [
  {
    id: '"Inter", sans-serif',
    name: 'Inter (Grotesk Tecnico)',
    cssFont: '"Inter", sans-serif',
    tag: 'Normato',
  },
  {
    id: '"IBM Plex Mono", monospace',
    name: 'IBM Plex Mono (Dattilografico)',
    cssFont: '"IBM Plex Mono", monospace',
    tag: 'Mono',
  },
];

export const Cad2DLetteringModal: React.FC<Cad2DLetteringModalProps> = ({
  isOpen,
  onClose,
  typography,
  onUpdateTypography,
  isFront,
  onFocus,
}) => {
  const config: VertexLabelsTypographyConfig = {
    ...DEFAULT_VERTEX_TYPOGRAPHY,
    ...typography,
  };

  const handleReset = () => {
    onUpdateTypography(DEFAULT_VERTEX_TYPOGRAPHY);
  };

  return (
    <DraggableFloatingWindow
      id="cad-2d-lettering"
      title="Testi e Tipografia"
      subtitle="Altezza e font vertici in tempo reale"
      icon={<Type className="w-4 h-4 text-amber-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-76 sm:w-80"
      maxHeightClass="max-h-[82vh]"
      onFocus={onFocus}
      headerActions={
        <button
          type="button"
          onClick={handleReset}
          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
          title="Ripristina valori predefiniti"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="p-2.5 space-y-2.5 text-xs">
        {/* Sezione Altezza testo */}
        <div className="p-2 bg-slate-800/60 rounded-lg border border-slate-700/50">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium text-white">Altezza testo</span>
            <span className="text-[11px] font-mono font-bold text-amber-300 bg-amber-950/60 border border-amber-800/60 px-1.5 py-0.5 rounded">
              {config.fontSizeMm.toFixed(1)} mm
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] text-slate-400 font-mono">1.5 mm</span>
            <input
              type="range"
              min={1.5}
              max={6.0}
              step={0.1}
              value={config.fontSizeMm}
              onChange={(e) =>
                onUpdateTypography({ fontSizeMm: parseFloat(e.target.value) })
              }
              className="flex-1 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />
            <span className="text-[9px] text-slate-400 font-mono">6.0 mm</span>
          </div>
        </div>

        {/* Sezione Carattere tipografico */}
        <div className="p-2 bg-slate-800/60 rounded-lg border border-slate-700/50 space-y-1.5">
          <div className="text-[11px] font-medium text-white">Carattere tipografico</div>
          <div className="space-y-1">
            {FONT_OPTIONS.map((f) => {
              const isSelected = config.fontFamily === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateTypography({ fontFamily: f.id })}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-950/50 border-amber-500/80 text-white font-medium shadow-xs'
                      : 'bg-slate-800/40 border-slate-700/40 text-slate-300 hover:border-slate-600 hover:bg-slate-800/70'
                  }`}
                >
                  <span style={{ fontFamily: f.cssFont }} className="text-xs truncate">
                    {f.name}
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-amber-400 shrink-0 ml-1.5" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </DraggableFloatingWindow>
  );
};
