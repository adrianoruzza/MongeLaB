import React from 'react';
import {
  Sliders,
  RotateCcw,
  Maximize2,
  Palette,
  Check,
} from 'lucide-react';
import { TriedroConfig } from '../types/geometry';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

interface CadViewSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  triedroConfig: TriedroConfig;
  onUpdateTriedroConfig: (patch: Partial<TriedroConfig>) => void;
}

const DEFAULT_SETTINGS = {
  size: 200,
  planesColor: '#ECFDF5',
  gridColor: '#94A3B8',
  projectorRaysColor: '#64748B',
  backgroundColor: '#F1F5F9',
  groundLineColor: '#0F172A',
  groundLineWidth: 2,
};

const PLANES_PRESETS = [
  { label: 'Policromo Predefinito', color: '#ECFDF5' },
  { label: 'Grigio CAD', color: '#E2E8F0' },
  { label: 'Azzurro Tecnico', color: '#E0F2FE' },
  { label: 'Bianco Carta', color: '#F8FAFC' },
  { label: 'Verde Salvia', color: '#D1FAE5' },
  { label: 'Ambra Caldo', color: '#FEF3C7' },
  { label: 'Ardesia Scuro', color: '#334155' },
];

const GRID_PRESETS = [
  { label: 'Ardesia (Standard)', color: '#94A3B8' },
  { label: 'Grigio Chiaro', color: '#CBD5E1' },
  { label: 'Grigio Scuro', color: '#64748B' },
  { label: 'Ciano Tecnico', color: '#38BDF8' },
  { label: 'Bianco', color: '#FFFFFF' },
  { label: 'Antracite', color: '#1E293B' },
];

const RAYS_PRESETS = [
  { label: 'Grigio Neutro (Standard)', color: '#64748B' },
  { label: 'Ardesia Medio', color: '#475569' },
  { label: 'Grigio Chiaro', color: '#94A3B8' },
  { label: 'Azzurro Proiezione', color: '#0284C7' },
  { label: 'Ambra / Oro', color: '#D97706' },
  { label: 'Porpora Didattico', color: '#9333EA' },
  { label: 'Rosso Riferimento', color: '#EF4444' },
  { label: 'Verde Smeraldo', color: '#10B981' },
];

const BACKGROUND_PRESETS = [
  { label: 'Grigio Chiaro (Standard)', color: '#F1F5F9' },
  { label: 'Bianco Studio', color: '#FFFFFF' },
  { label: 'Grigio Neutro', color: '#E2E8F0' },
  { label: 'Blu Navy CAD', color: '#0F172A' },
  { label: 'Notte Profondo', color: '#020617' },
  { label: 'Avorio Caldo', color: '#FAF8F5' },
];

const GROUND_LINE_COLOR_PRESETS = [
  { label: 'Nero Inchiostro', color: '#0F172A' },
  { label: 'Rosso Normativa L.T.', color: '#DC2626' },
  { label: 'Blu Oltremare', color: '#1D4ED8' },
  { label: 'Verde Scuro', color: '#047857' },
  { label: 'Ambra Scuro', color: '#B45309' },
  { label: 'Ardesia', color: '#475569' },
];

export const CadViewSettingsModal: React.FC<CadViewSettingsModalProps> = ({
  isOpen,
  onClose,
  triedroConfig,
  onUpdateTriedroConfig,
}) => {
  const currentSize = triedroConfig.size ?? 200;
  const currentPlanesColor = triedroConfig.planesColor || '#ECFDF5';
  const currentGridColor = triedroConfig.gridColor || '#94A3B8';
  const currentRaysColor = triedroConfig.projectorRaysColor || '#64748B';
  const currentBgColor = triedroConfig.backgroundColor || '#F1F5F9';
  const currentLtColor = triedroConfig.groundLineColor || '#0F172A';
  const currentLtWidth = triedroConfig.groundLineWidth ?? 2;

  const handleResetDefaults = () => {
    onUpdateTriedroConfig({
      size: DEFAULT_SETTINGS.size,
      planesColor: DEFAULT_SETTINGS.planesColor,
      gridColor: DEFAULT_SETTINGS.gridColor,
      projectorRaysColor: DEFAULT_SETTINGS.projectorRaysColor,
      backgroundColor: DEFAULT_SETTINGS.backgroundColor,
      groundLineColor: DEFAULT_SETTINGS.groundLineColor,
      groundLineWidth: DEFAULT_SETTINGS.groundLineWidth,
    });
  };

  return (
    <DraggableFloatingWindow
      id="cad-view-settings-3d"
      title="Impostazioni Vista 3D"
      subtitle="Triedro, colori e linea di terra in tempo reale"
      icon={<Sliders className="w-4 h-4 text-sky-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-80 sm:w-96"
      maxHeightClass="max-h-[82vh]"
      headerActions={
        <button
          type="button"
          onClick={handleResetDefaults}
          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
          title="Ripristina valori predefiniti"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="p-3.5 space-y-3.5 text-xs text-slate-200">
        {/* SEZIONE 1: DIMENSIONE DEI PIANI */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
              Dimensioni Triedro (P.O. · P.V. · P.L.)
            </span>
            <span className="font-mono font-bold text-sky-300 bg-sky-950/80 border border-sky-800/80 px-2 py-0.5 rounded text-[11px]">
              {currentSize} mm
            </span>
          </div>
          <input
            type="range"
            min={120}
            max={360}
            step={10}
            value={currentSize}
            onChange={(e) =>
              onUpdateTriedroConfig({ size: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-400"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>120 mm (Compatto)</span>
            <span>200 mm</span>
            <span>360 mm (Ampio)</span>
          </div>
        </div>

        {/* SEZIONE 2: COLORE DEI PIANI DI PROIEZIONE */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-emerald-400" />
              Colore Piani di Proiezione
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-white/30"
                style={{ backgroundColor: currentPlanesColor }}
              />
              <span className="font-mono text-[10px] text-slate-300">
                {currentPlanesColor.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PLANES_PRESETS.map((p) => {
              const active = currentPlanesColor.toLowerCase() === p.color.toLowerCase();
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => onUpdateTriedroConfig({ planesColor: p.color })}
                  className={`flex items-center gap-2 p-1.5 rounded text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-sky-950/70 border-sky-500 text-white font-medium'
                      : 'bg-slate-900/50 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] truncate">{p.label}</span>
                  {active && <Check className="w-3 h-3 text-sky-400 ml-auto" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEZIONE 3: COLORE DELLA GRIGLIA */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Griglia del Triedro</span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-white/30"
                style={{ backgroundColor: currentGridColor }}
              />
              <span className="font-mono text-[10px] text-slate-300">
                {currentGridColor.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {GRID_PRESETS.map((p) => {
              const active = currentGridColor.toLowerCase() === p.color.toLowerCase();
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => onUpdateTriedroConfig({ gridColor: p.color })}
                  className={`flex items-center gap-2 p-1.5 rounded text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-sky-950/70 border-sky-500 text-white font-medium'
                      : 'bg-slate-900/50 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] truncate">{p.label}</span>
                  {active && <Check className="w-3 h-3 text-sky-400 ml-auto" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEZIONE 4: RAGGI PROIETTANTI 3D */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Raggi Proiettanti 3D</span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-white/30"
                style={{ backgroundColor: currentRaysColor }}
              />
              <span className="font-mono text-[10px] text-slate-300">
                {currentRaysColor.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {RAYS_PRESETS.map((p) => {
              const active = currentRaysColor.toLowerCase() === p.color.toLowerCase();
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => onUpdateTriedroConfig({ projectorRaysColor: p.color })}
                  className={`flex items-center gap-2 p-1.5 rounded text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-sky-950/70 border-sky-500 text-white font-medium'
                      : 'bg-slate-900/50 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] truncate">{p.label}</span>
                  {active && <Check className="w-3 h-3 text-sky-400 ml-auto" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEZIONE 5: SFONDO SCENA 3D */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Sfondo Viewport 3D</span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-white/30"
                style={{ backgroundColor: currentBgColor }}
              />
              <span className="font-mono text-[10px] text-slate-300">
                {currentBgColor.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BACKGROUND_PRESETS.map((p) => {
              const active = currentBgColor.toLowerCase() === p.color.toLowerCase();
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => onUpdateTriedroConfig({ backgroundColor: p.color })}
                  className={`flex items-center gap-2 p-1.5 rounded text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-sky-950/70 border-sky-500 text-white font-medium'
                      : 'bg-slate-900/50 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] truncate">{p.label}</span>
                  {active && <Check className="w-3 h-3 text-sky-400 ml-auto" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEZIONE 6: LINEA DI TERRA (L.T.) */}
        <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700/60 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Linea di Terra (L.T.)</span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded border border-white/30"
                style={{ backgroundColor: currentLtColor }}
              />
              <span className="font-mono text-[10px] text-slate-300">
                {currentLtColor.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {GROUND_LINE_COLOR_PRESETS.map((p) => {
              const active = currentLtColor.toLowerCase() === p.color.toLowerCase();
              return (
                <button
                  key={p.color}
                  type="button"
                  onClick={() => onUpdateTriedroConfig({ groundLineColor: p.color })}
                  className={`flex items-center gap-2 p-1.5 rounded text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-sky-950/70 border-sky-500 text-white font-medium'
                      : 'bg-slate-900/50 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] truncate">{p.label}</span>
                  {active && <Check className="w-3 h-3 text-sky-400 ml-auto" />}
                </button>
              );
            })}
          </div>

          <div className="pt-1 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-300">Spessore Linea di Terra:</span>
              <span className="font-mono font-bold text-sky-300">{currentLtWidth} px</span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              step={0.5}
              value={currentLtWidth}
              onChange={(e) =>
                onUpdateTriedroConfig({ groundLineWidth: parseFloat(e.target.value) })
              }
              className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-400"
            />
          </div>
        </div>
      </div>
    </DraggableFloatingWindow>
  );
};
