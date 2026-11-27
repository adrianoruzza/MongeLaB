import React, { useState } from 'react';
import {
  Check,
  Columns,
  FlipHorizontal2,
  Move,
  Rotate3d,
  RotateCcw,
  Rows,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SECTION_GREEK_LETTERS,
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SectionResult,
  Vec3,
} from '../types/geometry';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

interface CadSectionFloatingPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sectionConfig: SectionPlaneConfig | null;
  sectionResult?: SectionResult;
  onUpdateSectionConfig: (patch: Partial<SectionPlaneConfig>) => void;
  onCreateSectionPlane: (orientation?: SectionPlaneOrientation) => void;
  onDeleteSectionPlane: () => void;
  onGenerate2DSheet: () => void;
  triedroSize?: number;
}

export const CadSectionFloatingPanel: React.FC<CadSectionFloatingPanelProps> = ({
  isOpen,
  onClose,
  sectionConfig,
  sectionResult,
  onUpdateSectionConfig,
  onCreateSectionPlane,
  onDeleteSectionPlane,
  onGenerate2DSheet,
  triedroSize = 200,
}) => {
  const [activeTab, setActiveTab] = useState<'transform' | 'visibility' | 'hatch'>('transform');

  if (!isOpen) return null;

  const isEnabled = sectionConfig?.enabled ?? false;

  // Toggle "Mostra solo sezione" (Requisito 7)
  const isOnlySectionActive =
    isEnabled &&
    sectionConfig?.viewMode === 'technical' &&
    !sectionConfig?.showPlaneHelper &&
    !sectionConfig?.showCutAwayPart &&
    sectionConfig?.showSectionSurface &&
    sectionConfig?.showHatching;

  const handleToggleOnlySection = () => {
    if (!sectionConfig) {
      onCreateSectionPlane('inclined');
      return;
    }

    if (isOnlySectionActive) {
      // Ripristina modalità precedente
      onUpdateSectionConfig({
        viewMode: 'cut_away',
        showPlaneHelper: true,
        showCutAwayPart: false,
        showSectionSurface: true,
        showHatching: true,
      });
    } else {
      // Attiva: nascondi piano, nascondi parte rimossa, mostra superficie, applica tratteggio
      onUpdateSectionConfig({
        enabled: true,
        viewMode: 'technical',
        showPlaneHelper: false,
        showCutAwayPart: false,
        showSectionSurface: true,
        showHatching: true,
      });
    }
  };

  const handlePresetSelect = (preset: SectionPlaneOrientation) => {
    if (!sectionConfig) {
      onCreateSectionPlane(preset);
      return;
    }

    let origin = { ...sectionConfig.origin };
    const S = triedroSize;
    let rotation: Vec3 = { x: 0, y: 0, z: 0 };

    switch (preset) {
      case 'horizontal':
        // Quota media Z (piano orizzontale parallelo a PO, 0°)
        origin = { x: S * 0.5, y: S * 0.5, z: Math.round(S * 0.35) };
        rotation = { x: 0, y: 0, z: 0 };
        break;
      case 'vertical_front':
        // Aggetto medio Y (piano frontale parallelo a PV)
        origin = { x: S * 0.5, y: Math.round(S * 0.45), z: S * 0.35 };
        rotation = { x: -90, y: 0, z: 0 };
        break;
      case 'vertical_profile':
        // Ascissa media X (piano di profilo parallelo a PL)
        origin = { x: Math.round(S * 0.5), y: S * 0.5, z: S * 0.35 };
        rotation = { x: 0, y: 90, z: 0 };
        break;
      case 'inclined':
        // Standard: perpendicolare a PV (ny = 0), inclinato di 30° rispetto a PO e a PL
        origin = { x: S * 0.5, y: S * 0.5, z: Math.round(S * 0.35) };
        rotation = { x: 0, y: -30, z: 0 };
        break;
    }

    onUpdateSectionConfig({
      orientationPreset: preset,
      origin,
      rotation,
    });
  };

  return (
    <DraggableFloatingWindow
      id="cad-section-panel"
      title="Sezione Solidi 3D/2D"
      subtitle={isEnabled ? 'Piano attivo: rotazione e posizione' : 'Piani di taglio e sezioni tecniche'}
      icon={<Scissors className="w-4 h-4 text-pink-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-80 sm:w-96"
      maxHeightClass="max-h-[82vh]"
      headerActions={
        isEnabled ? (
          <button
            type="button"
            onClick={onDeleteSectionPlane}
            className="p-1 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
            title="Elimina piano di sezione"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ) : undefined
      }
    >
      {!isEnabled || !sectionConfig ? (
        // STATO: NESSUN PIANO ATTIVO -> CREAZIONE RAPIDA
        <div className="p-4 space-y-3">
          <div className="text-center py-2 px-3 bg-white/5 rounded-lg border border-white/10">
            <p className="text-xs text-slate-300 font-medium">
              Nessun piano di sezione attualmente attivo
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Crea un piano di taglio per intersecare i solidi 3D nel triedro e
              generare le relative proiezioni ortogonali tratteggiate.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Orientamento Iniziale:
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onCreateSectionPlane('horizontal')}
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-800 hover:bg-sky-600/80 border border-white/10 text-left transition-colors cursor-pointer group"
              >
                <div className="p-1 bg-white/10 rounded text-sky-400 group-hover:text-white">
                  <Rows className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-semibold text-white">Orizzontale</div>
                  <div className="text-[10px] text-slate-400 group-hover:text-sky-100">
                    Parallelo a PO
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onCreateSectionPlane('vertical_front')}
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-800 hover:bg-sky-600/80 border border-white/10 text-left transition-colors cursor-pointer group"
              >
                <div className="p-1 bg-white/10 rounded text-emerald-400 group-hover:text-white">
                  <Columns className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-semibold text-white">Frontale</div>
                  <div className="text-[10px] text-slate-400 group-hover:text-sky-100">
                    Parallelo a PV
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onCreateSectionPlane('vertical_profile')}
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-800 hover:bg-sky-600/80 border border-white/10 text-left transition-colors cursor-pointer group"
              >
                <div className="p-1 bg-white/10 rounded text-amber-400 group-hover:text-white">
                  <Columns className="w-3.5 h-3.5 rotate-90" />
                </div>
                <div>
                  <div className="font-semibold text-white">Laterale</div>
                  <div className="text-[10px] text-slate-400 group-hover:text-sky-100">
                    Parallelo a PL
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onCreateSectionPlane('inclined')}
                className="flex items-center gap-2 p-2 rounded-lg bg-pink-600/20 hover:bg-pink-600 border border-pink-500/30 text-left transition-colors cursor-pointer group"
              >
                <div className="p-1 bg-white/10 rounded text-pink-300 group-hover:text-white">
                  <Scissors className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-semibold text-white">Inclinato 30°</div>
                  <div className="text-[10px] text-slate-300 group-hover:text-pink-100">
                    Perp. a PV
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      ) : (
        // STATO: PIANO ATTIVO -> CONTROLLI COMPLETI
        <div className="p-3.5 space-y-3 max-h-[75vh] overflow-y-auto">
          {/* Denominazione e Lettera Greca del Piano di Sezione (Requisito 2: α, β, γ...) */}
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Denominazione Piano di Sezione:
              </span>
              <span className="text-xs font-bold text-rose-400 font-mono">
                {sectionConfig.label || 'α'} – {sectionConfig.label || 'α'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={sectionConfig.label || 'α'}
                onChange={(e) => {
                  const letter = e.target.value;
                  onUpdateSectionConfig({
                    label: letter,
                    name: `Piano di Sezione ${letter}-${letter}`,
                  });
                }}
                className="flex-1 bg-slate-800 text-white text-xs rounded-lg px-2.5 py-1.5 border border-white/15 focus:outline-none focus:border-rose-400 cursor-pointer"
              >
                {SECTION_GREEK_LETTERS.map((letter) => (
                  <option key={letter} value={letter}>
                    Piano {letter} ({letter} – {letter})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* PULSANTE FONDAMENTALE (Requisito 7): MOSTRA SOLO SEZIONE */}
          <div className="p-2.5 rounded-xl bg-gradient-to-r from-pink-950/40 via-purple-950/30 to-slate-900 border border-pink-500/30 shadow-inner">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-pink-300 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                Comando Rapido Didattico
              </span>
              <span className="text-[10px] text-slate-400">Reversibile</span>
            </div>
            <button
              type="button"
              onClick={handleToggleOnlySection}
              className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                isOnlySectionActive
                  ? 'bg-gradient-to-r from-pink-600 to-rose-600 text-white shadow-pink-600/30 ring-2 ring-pink-400'
                  : 'bg-white/10 hover:bg-white/20 text-white hover:border-pink-400/50 border border-white/15'
              }`}
            >
              <Scissors className="w-4 h-4" />
              <span>{isOnlySectionActive ? '✓ Mostra solo sezione (Attivo)' : 'Mostra solo sezione'}</span>
            </button>
            <p className="text-[10px] text-slate-400 mt-1.5 leading-tight text-center">
              Nasconde piano e parte rimossa, isolando la superficie sezionata con tratteggio tecnico.
            </p>
          </div>

          {/* Modalità di Visualizzazione (Requisito 6) */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Modalità Visualizzazione Taglio:
            </span>
            <div className="grid grid-cols-3 gap-1 bg-slate-950/60 p-1 rounded-lg border border-white/10 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onUpdateSectionConfig({
                    viewMode: 'complete',
                    showCutAwayPart: true,
                    showPlaneHelper: true,
                  })
                }
                className={`py-1.5 px-1.5 rounded-md text-center transition-colors font-medium cursor-pointer ${
                  sectionConfig.viewMode === 'complete'
                    ? 'bg-sky-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Solido completo visibile, piano di taglio visibile e superficie di sezione evidenziata"
              >
                Completa
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSectionConfig({
                    viewMode: 'cut_away',
                    showCutAwayPart: false,
                    showPlaneHelper: true,
                  })
                }
                className={`py-1.5 px-1.5 rounded-md text-center transition-colors font-medium cursor-pointer ${
                  sectionConfig.viewMode === 'cut_away'
                    ? 'bg-sky-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Parte rimossa nascosta, piano di taglio visibile e superficie di sezione in risalto"
              >
                Rimossa
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSectionConfig({
                    viewMode: 'technical',
                    showCutAwayPart: false,
                    showPlaneHelper: false,
                    showHatching: true,
                  })
                }
                className={`py-1.5 px-1.5 rounded-md text-center transition-colors font-medium cursor-pointer ${
                  sectionConfig.viewMode === 'technical'
                    ? 'bg-sky-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Rappresentazione tecnica: piano nascosto, parte rimossa nascosta e tratteggio applicato"
              >
                Tecnica
              </button>
            </div>
          </div>

          {/* Schede di Configurazione: Posizione/Inclinazione | Visibilità | Tratteggio */}
          <div className="flex border-b border-white/10 bg-slate-950/40 p-1 rounded-lg gap-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('transform')}
              className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
                activeTab === 'transform'
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Posa & Angoli
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('visibility')}
              className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
                activeTab === 'visibility'
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Visibilità
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('hatch')}
              className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
                activeTab === 'hatch'
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Tratteggio
            </button>
          </div>

          {/* TAB 1: SPOSTAMENTO E INCLINAZIONE SUI 3 ASSI (Requisiti 3 e 4) */}
          {activeTab === 'transform' && (
            <div className="space-y-3 pt-1">
              {/* Orientamenti Rapidi */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Orientamento Piano:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSectionConfig({
                        flipCutSide: !sectionConfig.flipCutSide,
                      })
                    }
                    className="flex items-center gap-1 text-[10px] font-mono text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                    title="Inverti direzione del semispazio conservato"
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                    <span>Inverti Taglio</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px]">
                  {(['horizontal', 'vertical_front', 'vertical_profile', 'inclined'] as SectionPlaneOrientation[]).map(
                    (p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handlePresetSelect(p)}
                        className={`py-1 px-1 rounded border text-center transition-colors cursor-pointer ${
                          sectionConfig.orientationPreset === p
                            ? 'bg-pink-600/30 border-pink-400 text-white font-bold'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {p === 'horizontal'
                          ? 'PO (Orizz.)'
                          : p === 'vertical_front'
                          ? 'PV (Front.)'
                          : p === 'vertical_profile'
                          ? 'PL (Lat.)'
                          : 'Inclinato'}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Spostamento Traslazione Origin X, Y, Z */}
              <div className="space-y-2 p-2 bg-slate-950/40 rounded-lg border border-white/10">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Move className="w-3 h-3 text-sky-400" />
                  Spostamento Posizione Piano (mm):
                </span>

                <div className="space-y-1.5 text-xs">
                  {/* Quota Z */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Quota Z:</span>
                    <input
                      type="range"
                      min={0}
                      max={triedroSize}
                      value={sectionConfig.origin.z}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          origin: {
                            ...sectionConfig.origin,
                            z: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-sky-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-sky-300">
                      {Math.round(sectionConfig.origin.z)} mm
                    </span>
                  </div>

                  {/* Aggetto Y */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Aggetto Y:</span>
                    <input
                      type="range"
                      min={0}
                      max={triedroSize}
                      value={sectionConfig.origin.y}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          origin: {
                            ...sectionConfig.origin,
                            y: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-emerald-300">
                      {Math.round(sectionConfig.origin.y)} mm
                    </span>
                  </div>

                  {/* Larghezza X */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Ascissa X:</span>
                    <input
                      type="range"
                      min={0}
                      max={triedroSize}
                      value={sectionConfig.origin.x}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          origin: {
                            ...sectionConfig.origin,
                            x: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-rose-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-rose-300">
                      {Math.round(sectionConfig.origin.x)} mm
                    </span>
                  </div>
                </div>
              </div>

              {/* Inclinazione Rotazione su X, Y, Z (Requisito 4) */}
              <div className="space-y-2 p-2 bg-slate-950/40 rounded-lg border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Rotate3d className="w-3 h-3 text-pink-400" />
                    Inclinazione Angolare (°):
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSectionConfig({
                        rotation: { x: 0, y: 0, z: 0 },
                        orientationPreset: 'horizontal',
                      })
                    }
                    className="text-[10px] text-slate-400 hover:text-white flex items-center gap-0.5 cursor-pointer"
                    title="Azzera rotazioni angolari (piano orizzontale a 0°)"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Reset
                  </button>
                </div>

                <div className="space-y-1.5 text-xs">
                  {/* Rotazione Asse X */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Rotaz. X:</span>
                    <input
                      type="range"
                      min={-90}
                      max={90}
                      value={sectionConfig.rotation.x}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          rotation: {
                            ...sectionConfig.rotation,
                            x: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-pink-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-pink-300">
                      {Math.round(sectionConfig.rotation.x)}°
                    </span>
                  </div>

                  {/* Rotazione Asse Y */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Rotaz. Y:</span>
                    <input
                      type="range"
                      min={-90}
                      max={90}
                      value={sectionConfig.rotation.y}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          rotation: {
                            ...sectionConfig.rotation,
                            y: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-purple-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-purple-300">
                      {Math.round(sectionConfig.rotation.y)}°
                    </span>
                  </div>

                  {/* Rotazione Asse Z (rotazione nel piano attorno alla normale locale) */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-[11px] w-14">Rotaz. Z:</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={sectionConfig.rotation.z}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          rotation: {
                            ...sectionConfig.rotation,
                            z: Number(e.target.value),
                          },
                        })
                      }
                      className="flex-1 accent-indigo-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                      title="Rotazione nel piano della sezione attorno alla normale locale"
                    />
                    <span className="font-mono text-[11px] w-10 text-right text-indigo-300">
                      {Math.round(sectionConfig.rotation.z)}°
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VISIBILITÀ ELEMENTI */}
          {activeTab === 'visibility' && (
            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <span className="text-xs text-slate-200">
                  Mostra piano di taglio (helper)
                </span>
                <input
                  type="checkbox"
                  checked={sectionConfig.showPlaneHelper}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showPlaneHelper: e.target.checked,
                    })
                  }
                  className="rounded accent-sky-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <span className="text-xs text-slate-200">
                  Mostra parte di solido rimossa
                </span>
                <input
                  type="checkbox"
                  checked={sectionConfig.showCutAwayPart}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showCutAwayPart: e.target.checked,
                    })
                  }
                  className="rounded accent-sky-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <span className="text-xs text-slate-200">
                  Mostra superficie di sezione
                </span>
                <input
                  type="checkbox"
                  checked={sectionConfig.showSectionSurface}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showSectionSurface: e.target.checked,
                    })
                  }
                  className="rounded accent-sky-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <div>
                  <span className="text-xs text-slate-200 block">
                    Intersezioni piano con PO, PV, PL (3D)
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Tracce tridimensionali t′α, t″α, t‴α
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={sectionConfig.showPlaneIntersections !== false}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showPlaneIntersections: e.target.checked,
                    })
                  }
                  className="rounded accent-rose-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <div>
                  <span className="text-xs text-slate-200 block">
                    Linee proiezione e costruzione sezione (2D)
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Richiami tra PO, PV, PL e ribaltamento
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={sectionConfig.showSectionConstructionLines !== false}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showSectionConstructionLines: e.target.checked,
                    })
                  }
                  className="rounded accent-rose-500 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* TAB 3: TRATTEGGIO SUPERFICIE (Requisito 8) */}
          {activeTab === 'hatch' && (
            <div className="space-y-3 pt-1">
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-950/40 border border-white/10 cursor-pointer hover:bg-white/5 transition-colors">
                <span className="text-xs text-slate-200 font-semibold">
                  Abilita Tratteggio Tecnico
                </span>
                <input
                  type="checkbox"
                  checked={sectionConfig.showHatching}
                  onChange={(e) =>
                    onUpdateSectionConfig({
                      showHatching: e.target.checked,
                    })
                  }
                  className="rounded accent-pink-500 cursor-pointer"
                />
              </label>

              {sectionConfig.showHatching && (
                <div className="space-y-2.5 p-2 bg-slate-950/40 rounded-lg border border-white/10 text-xs">
                  {/* Angolo di inclinazione tratteggio */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>Inclinazione Tratteggio:</span>
                      <span className="font-mono text-pink-300">
                        {sectionConfig.hatchAngleDeg}° (Std 45°)
                      </span>
                    </div>
                    <div className="flex gap-1">
                      {[30, 45, 60].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() =>
                            onUpdateSectionConfig({ hatchAngleDeg: deg })
                          }
                          className={`flex-1 py-1 rounded text-[10px] font-mono border cursor-pointer ${
                            sectionConfig.hatchAngleDeg === deg
                              ? 'bg-pink-600/30 border-pink-400 text-white font-bold'
                              : 'bg-white/5 border-white/10 text-slate-400'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Spaziatura tratteggio mm */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>Spaziatura Linee:</span>
                      <span className="font-mono text-pink-300">
                        {sectionConfig.hatchSpacingMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={8}
                      step={0.5}
                      value={sectionConfig.hatchSpacingMm}
                      onChange={(e) =>
                        onUpdateSectionConfig({
                          hatchSpacingMm: Number(e.target.value),
                        })
                      }
                      className="w-full accent-pink-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Feedback Geometrico Intersezione (Requisiti 3 e 13) */}
          <div className="p-2 rounded-lg bg-slate-950/60 border border-white/10 text-[11px]">
            {sectionResult?.hasIntersection ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-emerald-400 font-semibold">
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    Intersezione Rilevata
                  </span>
                  <span className="font-mono">
                    Area: {sectionResult.totalAreaMm2} mm²
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Solidi sezionati: {sectionResult.sections.length} (
                  {sectionResult.sections.map((s) => s.solidName).join(', ')})
                </div>
              </div>
            ) : (
              <div className="text-amber-300/90 text-[11px] italic">
                Nessun solido intersecato nella posizione attuale del piano.
                Sposta il piano lungo gli assi per intersecare i solidi.
              </div>
            )}
          </div>

        </div>
      )}
    </DraggableFloatingWindow>
  );
};
