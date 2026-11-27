import React from 'react';
import { SlidersHorizontal, RotateCcw } from 'lucide-react';
import { TechnicalLineWeights } from '../types/geometry';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

interface Cad2DLineWeightsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lineWeights?: TechnicalLineWeights;
  onUpdateLineWeights: (patch: Partial<TechnicalLineWeights>) => void;
  showSectionContours?: boolean;
  onToggleSectionContours?: () => void;
  showSectionTraces?: boolean;
  onToggleSectionTraces?: () => void;
  isFront?: boolean;
  onFocus?: () => void;
}

export const DEFAULT_LINE_WEIGHTS: TechnicalLineWeights = {
  constructionLines: 0.25,
  contourLines: 0.6,
  planeSeparationLines: 0.5,
  groundLine: 0.5,
  sectionLine: 0.75,
  sectionTraceLine: 0.65,
  hiddenLines: 0.35,
};

export const Cad2DLineWeightsModal: React.FC<Cad2DLineWeightsModalProps> = ({
  isOpen,
  onClose,
  lineWeights,
  onUpdateLineWeights,
  showSectionContours = true,
  onToggleSectionContours,
  showSectionTraces = true,
  onToggleSectionTraces,
  onFocus,
}) => {
  const weights: TechnicalLineWeights = {
    ...DEFAULT_LINE_WEIGHTS,
    ...lineWeights,
  };

  const handleReset = () => {
    onUpdateLineWeights(DEFAULT_LINE_WEIGHTS);
  };

  const lineCategories = [
    {
      id: 'constructionLines' as const,
      label: 'Costruzione',
      styleName: 'Tratto-punto / Continua',
      val: weights.constructionLines,
      min: 0.1,
      max: 1.0,
      step: 0.05,
      defaultVal: 0.25,
      strokePreview: '#38BDF8',
      pattern: 'dashdot',
    },
    {
      id: 'hiddenLines' as const,
      label: 'Linee nascoste',
      styleName: 'Tratteggiata',
      val: weights.hiddenLines ?? 0.35,
      min: 0.1,
      max: 1.0,
      step: 0.05,
      defaultVal: 0.35,
      strokePreview: '#94A3B8',
      pattern: 'dashed',
    },
    {
      id: 'contourLines' as const,
      label: 'Contorni figure',
      styleName: 'Continua grossa',
      val: weights.contourLines,
      min: 0.2,
      max: 1.5,
      step: 0.05,
      defaultVal: 0.6,
      strokePreview: '#FFFFFF',
      pattern: 'solid',
    },
    {
      id: 'planeSeparationLines' as const,
      label: 'Separazione piani',
      styleName: 'Continua media',
      val: weights.planeSeparationLines,
      min: 0.2,
      max: 1.5,
      step: 0.05,
      defaultVal: 0.5,
      strokePreview: '#FBBF24',
      pattern: 'solid',
    },
    {
      id: 'groundLine' as const,
      label: 'Linea di terra (L.T.)',
      styleName: 'Continua media',
      val: weights.groundLine,
      min: 0.2,
      max: 1.5,
      step: 0.05,
      defaultVal: 0.5,
      strokePreview: '#34D399',
      pattern: 'solid',
    },
    {
      id: 'sectionLine' as const,
      label: 'Contorni della sezione',
      styleName: 'Continua grossa',
      val: weights.sectionLine,
      min: 0.2,
      max: 2.0,
      step: 0.05,
      defaultVal: 0.75,
      strokePreview: '#FB7185',
      pattern: 'solid',
    },
    {
      id: 'sectionTraceLine' as const,
      label: 'Traccia del piano di sezione',
      styleName: 'Continua rossa',
      val: weights.sectionTraceLine ?? 0.65,
      min: 0.2,
      max: 2.0,
      step: 0.05,
      defaultVal: 0.65,
      strokePreview: '#DC2626',
      pattern: 'solid',
    },
  ];

  return (
    <DraggableFloatingWindow
      id="cad-2d-line-weights"
      title="Spessori Linee"
      subtitle="Regolazione spessori grafici in tempo reale"
      icon={<SlidersHorizontal className="w-4 h-4 text-sky-400" />}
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
          title="Ripristina spessori predefiniti"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="p-2.5 space-y-2 text-xs">
        {lineCategories.map((cat) => (
          <div
            key={cat.id}
            className="p-2 bg-slate-800/60 rounded-lg border border-slate-700/50 hover:border-slate-600 transition-colors"
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 min-w-0 pr-1">
                <span className="text-[11px] font-medium text-white truncate">
                  {cat.label}
                </span>
                <span className="text-[9px] px-1 py-0.2 rounded bg-slate-700/80 text-sky-300 font-mono shrink-0">
                  {cat.styleName}
                </span>
                {cat.id === 'sectionLine' && onToggleSectionContours && (
                  <button
                    type="button"
                    onClick={onToggleSectionContours}
                    className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold transition-colors cursor-pointer border ${
                      showSectionContours
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-700 text-slate-400 border-slate-600'
                    }`}
                    title={showSectionContours ? 'Disattiva contorni sezione' : 'Attiva contorni sezione'}
                  >
                    {showSectionContours ? 'ON' : 'OFF'}
                  </button>
                )}
                {cat.id === 'sectionTraceLine' && onToggleSectionTraces && (
                  <button
                    type="button"
                    onClick={onToggleSectionTraces}
                    className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold transition-colors cursor-pointer border ${
                      showSectionTraces
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-700 text-slate-400 border-slate-600'
                    }`}
                    title={showSectionTraces ? 'Disattiva traccia del piano' : 'Attiva traccia del piano'}
                  >
                    {showSectionTraces ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
              <span className="text-[11px] font-mono font-bold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded shrink-0">
                {cat.val.toFixed(2)} mm
              </span>
            </div>

            {/* Slider + preview SVG integrata */}
            <div className="flex items-center gap-2 pt-0.5">
              <input
                type="range"
                min={cat.min}
                max={cat.max}
                step={cat.step}
                value={cat.val}
                onChange={(e) =>
                  onUpdateLineWeights({ [cat.id]: parseFloat(e.target.value) })
                }
                className="flex-1 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-400"
              />

              <div className="w-16 h-5 bg-slate-950 rounded border border-slate-700 flex items-center justify-center shrink-0 px-1">
                <svg className="w-full h-3 overflow-visible" viewBox="0 0 60 8">
                  <line
                    x1="0"
                    y1="4"
                    x2="60"
                    y2="4"
                    stroke={cat.strokePreview}
                    strokeWidth={Math.max(1, cat.val * 2.2)}
                    strokeDasharray={
                      cat.pattern === 'dashdot'
                        ? '8 2.5 1.5 2.5'
                        : cat.pattern === 'dashed'
                        ? '5 2.5'
                        : undefined
                    }
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        ))}
      </div>
    </DraggableFloatingWindow>
  );
};
