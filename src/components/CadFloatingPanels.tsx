import React, { useState, useEffect } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Scaling,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SolidCategory,
  SolidInstance,
  SolidParameters,
  SolidSubtype,
  Vec3,
} from '../types/geometry';
import {
  SOLID_CATALOG,
  SOLID_PALETTE,
  createDefaultCustomMesh,
} from '../engine/solidsGeometry';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';

// ==========================================
// 1. FLYOUT CATALOGO DEI SOLIDI (QUICK ADD)
// ==========================================
interface CadCatalogFlyoutProps {
  isOpen: boolean;
  onClose: () => void;
  onAddSolid: (subtype: SolidSubtype) => void;
}

export const CadCatalogFlyout: React.FC<CadCatalogFlyoutProps> = ({
  isOpen,
  onClose,
  onAddSolid,
}) => {
  const [activeTab, setActiveTab] = useState<SolidCategory>('prism');

  if (!isOpen) return null;

  const filteredItems = SOLID_CATALOG.filter((c) => c.category === activeTab);

  return (
    <DraggableFloatingWindow
      id="cad-catalog-flyout"
      title="Inserimento Solidi Geometrici"
      subtitle="Libreria forme canoniche per proiezioni"
      icon={<Plus className="w-4 h-4 text-sky-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-80 sm:w-96"
      defaultPosition={{ x: 20, y: 56 }}
    >

      {/* Tabs */}
      <div className="flex border-b border-white/10 bg-slate-950/40 p-1 gap-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('prism')}
          className={`flex-1 py-1.5 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
            activeTab === 'prism'
              ? 'bg-sky-600 text-white shadow-xs font-semibold'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          Prismi
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pyramid')}
          className={`flex-1 py-1.5 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
            activeTab === 'pyramid'
              ? 'bg-sky-600 text-white shadow-xs font-semibold'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          Piramidi
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rotation')}
          className={`flex-1 py-1.5 px-2 rounded-md font-medium text-center transition-colors cursor-pointer ${
            activeTab === 'rotation'
              ? 'bg-sky-600 text-white shadow-xs font-semibold'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          Rotazione
        </button>
      </div>

      {/* Solid Cards Grid */}
      <div className="p-2.5 max-h-80 overflow-y-auto grid grid-cols-2 gap-2">
        {filteredItems.map((entry) => (
          <button
            key={entry.subtype}
            type="button"
            onClick={() => {
              onAddSolid(entry.subtype);
              onClose();
            }}
            className="group flex flex-col items-start p-2.5 rounded-lg bg-white/5 hover:bg-sky-600/20 border border-white/10 hover:border-sky-400/50 transition-all text-left cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-1">
              <span className="text-xs font-semibold text-white group-hover:text-sky-300">
                {entry.shortLabel}
              </span>
              <Plus className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 group-hover:scale-110 transition-transform" />
            </div>
            <p className="text-[10px] text-slate-400 leading-tight">
              {entry.description}
            </p>
          </button>
        ))}
      </div>
    </DraggableFloatingWindow>
  );
};

// ==========================================
// 2. FLYOUT OUTLINER DELLA SCENA (SOLIDS LIST)
// ==========================================
interface CadSceneOutlinerFlyoutProps {
  isOpen: boolean;
  onClose: () => void;
  solids: SolidInstance[];
  selectedSolidId: string | null;
  onSelectSolid: (id: string | null) => void;
  onToggleSolidVisibility: (id: string) => void;
  onDuplicateSolid: (id: string) => void;
  onDeleteSolid: (id: string) => void;
  onOpenCatalog: () => void;
}

export const CadSceneOutlinerFlyout: React.FC<CadSceneOutlinerFlyoutProps> = ({
  isOpen,
  onClose,
  solids,
  selectedSolidId,
  onSelectSolid,
  onToggleSolidVisibility,
  onDuplicateSolid,
  onDeleteSolid,
  onOpenCatalog,
}) => {
  if (!isOpen) return null;

  return (
    <DraggableFloatingWindow
      id="cad-outliner-floating"
      title={`Gerarchia Scena 3D (${solids.length})`}
      subtitle="Gestione visibilità, selezione e ordine"
      icon={<Layers className="w-4 h-4 text-purple-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-80 sm:w-96"
      defaultPosition={{ x: 50, y: 56 }}
    >

      {/* List */}
      <div className="p-2 max-h-72 overflow-y-auto space-y-1.5">
        {solids.length === 0 ? (
          <div className="py-8 text-center text-slate-400">
            <Box className="w-8 h-8 mx-auto text-slate-600 mb-2" />
            <p className="text-xs">Nessun solido presente nello spazio 3D.</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCatalog();
              }}
              className="mt-3 px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
            >
              + Inserisci Primo Solido
            </button>
          </div>
        ) : (
          solids.map((solid) => {
            const isSelected = solid.id === selectedSolidId;
            return (
              <div
                key={solid.id}
                onClick={() => onSelectSolid(solid.id)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-600/30 border-sky-400 text-white'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className="w-3 h-3 rounded-xs shrink-0 border border-black/20"
                    style={{ backgroundColor: solid.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate leading-tight">
                      {solid.name}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
                      X:{solid.transform.position.x} Y:
                      {solid.transform.position.y} Z:
                      {solid.transform.position.z} mm
                    </p>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onToggleSolidVisibility(solid.id)}
                    className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 cursor-pointer"
                    title={solid.visible ? 'Nascondi solido' : 'Mostra solido'}
                  >
                    {solid.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateSolid(solid.id)}
                    className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 cursor-pointer"
                    title="Duplica solido"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSolid(solid.id)}
                    className="p-1 text-red-400 hover:text-red-300 rounded hover:bg-red-500/20 cursor-pointer"
                    title="Elimina solido"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {solids.length > 0 && (
        <div className="p-2 bg-white/5 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCatalog();
            }}
            className="flex items-center gap-1.5 px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuovo Solido</span>
          </button>
        </div>
      )}
    </DraggableFloatingWindow>
  );
};

// ==========================================
// 3. ISPETTORE CAD FLOTTANTE DEL SOLIDO SELEZIONATO
// ==========================================
interface CadInspectorFloatingProps {
  selectedSolid: SolidInstance | null;
  solids: SolidInstance[];
  onUpdateSolidName?: (id: string, name: string) => void;
  onUpdateSolidColor?: (id: string, color: string) => void;
  onUpdateSolidParams?: (id: string, patch: Partial<SolidParameters>) => void;
  onUpdateSolidSubtype?: (id: string, subtype: SolidSubtype, patch?: Partial<SolidParameters>) => void;
  onUpdateSolidPosition?: (id: string, pos: Vec3) => void;
  onUpdateSolidRotation?: (id: string, rot: Vec3) => void;
  onStackSolidOnTopOf?: (targetSolidId: string, baseSolidId: string) => void;
  onDuplicateSolid?: (id: string) => void;
  onDeleteSolid?: (id: string) => void;
  onClose?: () => void;
  triedroSize?: number;
  onUpdateCustomVertex?: (solidId: string, vertexIndex: number, newLocalPos: Vec3) => void;
  onSelectCustomVertex?: (solidId: string, vertexIndex: number | null) => void;
  onAddCustomVertex?: (solidId: string) => void;
  onDeleteCustomVertex?: (solidId: string, vertexIndex: number) => void;
  onResetCustomMesh?: (solidId: string) => void;
  onScaleSolid?: (solidId: string, scaleFactor: number) => void;
  initialTab?: 'dims' | 'transform' | 'scale';
}

export const CadInspectorFloating: React.FC<CadInspectorFloatingProps> = ({
  selectedSolid,
  solids,
  onUpdateSolidName,
  onUpdateSolidColor,
  onUpdateSolidParams,
  onUpdateSolidSubtype,
  onUpdateSolidPosition,
  onUpdateSolidRotation,
  onStackSolidOnTopOf,
  onDuplicateSolid,
  onDeleteSolid,
  onClose,
  triedroSize = 200,
  onUpdateCustomVertex,
  onSelectCustomVertex,
  onAddCustomVertex,
  onDeleteCustomVertex,
  onResetCustomMesh,
  onScaleSolid,
  initialTab = 'dims',
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'dims' | 'transform' | 'scale'>(initialTab);
  const [localVertexIdx, setLocalVertexIdx] = useState<number>(0);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  if (!selectedSolid) return null;

  const otherSolids = solids.filter((s) => s.id !== selectedSolid.id);
  const isCustom = selectedSolid.category === 'custom' || !!selectedSolid.customMesh;
  const isPrism = selectedSolid.category === 'prism';
  const isPyramid = selectedSolid.category === 'pyramid';
  const isRotation = selectedSolid.category === 'rotation';

  const currentMesh =
    selectedSolid.customMesh ||
    (isCustom
      ? createDefaultCustomMesh(
          selectedSolid.params.baseWidth || 60,
          selectedSolid.params.baseDepth || 50,
          selectedSolid.params.height || 70
        )
      : null);

  // Active vertex in custom mesh
  const activeVIdx =
    currentMesh?.selectedVertexIndex ??
    (localVertexIdx < (currentMesh?.vertices.length ?? 0) ? localVertexIdx : 0);
  const activeVertex = currentMesh?.vertices[activeVIdx] ?? null;

  // Handler to update polygon base sides and keep subtype in sync
  const handleSidesChange = (n: number) => {
    const val = Math.max(3, Math.min(16, Math.round(n)));
    const patch: Partial<SolidParameters> = { sides: val };
    if (val !== 4) patch.useRectangularBase = false;
    let newSubtype: SolidSubtype = selectedSolid.subtype;
    if (isPrism) {
      if (val === 3) newSubtype = 'prism_triangular';
      else if (val === 4) newSubtype = 'prism_quadrangular';
      else if (val === 5) newSubtype = 'prism_pentagonal';
      else if (val === 6) newSubtype = 'prism_hexagonal';
      else newSubtype = 'prism_generic';
    } else if (isPyramid) {
      if (val === 3) newSubtype = 'pyramid_triangular';
      else if (val === 4) newSubtype = 'pyramid_quadrangular';
      else if (val === 5) newSubtype = 'pyramid_pentagonal';
      else if (val === 6) newSubtype = 'pyramid_hexagonal';
      else newSubtype = 'pyramid_generic';
    }
    onUpdateSolidParams?.(selectedSolid.id, patch);
    if (onUpdateSolidSubtype && newSubtype !== selectedSolid.subtype) {
      onUpdateSolidSubtype(selectedSolid.id, newSubtype, patch);
    }
  };

  // Stepper helper for coordinate updates
  const nudgePos = (axis: 'x' | 'y' | 'z', delta: number) => {
    if (!onUpdateSolidPosition) return;
    const pos = { ...selectedSolid.transform.position };
    const maxVal = triedroSize;
    pos[axis] = Math.max(0, Math.min(maxVal, pos[axis] + delta));
    onUpdateSolidPosition(selectedSolid.id, pos);
  };

  const getCategoryLabel = () => {
    switch (selectedSolid.category) {
      case 'prism':
        return `Prisma (${selectedSolid.params.sides} Lati)`;
      case 'pyramid':
        return `Piramide (${selectedSolid.params.sides} Lati)`;
      case 'rotation':
        return selectedSolid.subtype === 'cone' ? 'Cono' : 'Cilindro';
      case 'custom':
        return 'Forma a Piacere';
      default:
        return 'Solido';
    }
  };

  return (
    <DraggableFloatingWindow
      id="cad-inspector-floating"
      title={
        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
          <span
            className="w-3.5 h-3.5 rounded-xs shrink-0 border border-white/20"
            style={{ backgroundColor: selectedSolid.color }}
          />
          <div className="flex flex-col min-w-0 flex-1">
            <input
              type="text"
              value={selectedSolid.name}
              onChange={(e) =>
                onUpdateSolidName?.(selectedSolid.id, e.target.value)
              }
              className="text-xs font-semibold bg-transparent text-white focus:bg-white/10 px-1 py-0.5 rounded truncate focus:outline-none w-full border border-transparent focus:border-white/20"
              title="Clicca per rinominare il solido"
              data-no-drag
            />
            <span className="text-[9px] text-sky-400 font-medium px-1 uppercase tracking-wider">
              {getCategoryLabel()}
            </span>
          </div>
        </div>
      }
      icon={<Box className="w-4 h-4 text-sky-400" />}
      isOpen={true}
      onClose={onClose || (() => {})}
      widthClass={isCollapsed ? 'w-56' : 'w-72 sm:w-80'}
      defaultPosition={{
        x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 360) : 600,
        y: 56,
      }}
      headerActions={
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 cursor-pointer"
          title={isCollapsed ? 'Espandi pannello' : 'Comprimi pannello'}
        >
          {isCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>
      }
    >
      {!isCollapsed && (
        <div className="overflow-y-auto max-h-[calc(100vh-220px)] p-3 space-y-3.5 text-xs">
          {/* Quick Color Palette */}
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
              <span>Colore del solido</span>
              <span className="font-mono text-[10px] text-slate-300 uppercase">
                {selectedSolid.color}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {SOLID_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateSolidColor?.(selectedSolid.id, hex)}
                  className={`w-5 h-5 rounded-md border transition-transform cursor-pointer ${
                    selectedSolid.color.toLowerCase() === hex.toLowerCase()
                      ? 'scale-110 border-white ring-2 ring-sky-400'
                      : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={`Imposta colore ${hex}`}
                />
              ))}
              <label
                className="w-5 h-5 rounded-md border border-white/20 hover:scale-105 cursor-pointer relative overflow-hidden flex items-center justify-center bg-white/10 hover:border-white transition-all"
                title="Scegli colore personalizzato"
              >
                <Palette className="w-3 h-3 text-slate-300" />
                <input
                  type="color"
                  value={selectedSolid.color}
                  onChange={(e) => onUpdateSolidColor?.(selectedSolid.id, e.target.value)}
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Sub-tabs for CAD Categories */}
          <div className="flex border-b border-white/10 bg-slate-950/40 p-1 rounded-lg gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('dims')}
              className={`flex-1 py-1 px-1 rounded text-[11px] font-medium text-center transition-colors cursor-pointer ${
                activeTab === 'dims'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isCustom ? 'Vertici & Forma' : 'Dimensioni'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scale')}
              className={`flex-1 py-1 px-1 rounded text-[11px] font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                activeTab === 'scale'
                  ? 'bg-amber-600 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-amber-300'
              }`}
              title="Scala solido uniforme: modifica proporzionalmente tutte le dimensioni"
            >
              <Scaling className="w-3 h-3 text-amber-400" />
              <span>Scala solido</span>
              <span className="text-[9px] font-mono opacity-80">
                {(selectedSolid.uniformScale ?? 1.0).toFixed(2)}x
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transform')}
              className={`flex-1 py-1 px-1 rounded text-[11px] font-medium text-center transition-colors cursor-pointer ${
                activeTab === 'transform'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Posizione & Angoli
            </button>
          </div>

          {/* TAB 1: DIMENSIONI GEOMETRICHE E CONFIGURAZIONE PARAMETRICA */}
          {activeTab === 'dims' && (
            <div className="space-y-3">
              {/* ACCESSO RAPIDO SCALA SOLIDO UNIFORME */}
              <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Scaling className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-[11px] text-amber-200">
                    Scala uniforme:{' '}
                    <span className="font-mono font-bold text-amber-300">
                      {(selectedSolid.uniformScale ?? 1.0).toFixed(2)}x
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('scale')}
                  className="px-2 py-0.5 bg-amber-600/30 hover:bg-amber-600/50 border border-amber-500/40 rounded text-[10px] font-semibold text-amber-200 transition-colors cursor-pointer"
                >
                  Scala solido ➔
                </button>
              </div>

              {/* === SEZIONE PRISMI E PIRAMIDI === */}
              {(isPrism || isPyramid) && (
                <>
                  {/* 1. NUMERO DI LATI DELLA BASE */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                      <span>Numero lati base (N):</span>
                      <span className="font-mono font-semibold text-sky-400">
                        {selectedSolid.params.sides} lati
                      </span>
                    </div>

                    {/* Quick selection pills for common polygons */}
                    <div className="grid grid-cols-5 gap-1 mb-2">
                      {[
                        { n: 3, label: '3 (Tri)' },
                        { n: 4, label: '4 (Quad)' },
                        { n: 5, label: '5 (Pent)' },
                        { n: 6, label: '6 (Esag)' },
                        { n: 8, label: '8 (Ott)' },
                      ].map((item) => (
                        <button
                          key={item.n}
                          type="button"
                          onClick={() => handleSidesChange(item.n)}
                          className={`py-1 rounded text-[10px] font-medium transition-colors cursor-pointer text-center ${
                            selectedSolid.params.sides === item.n
                              ? 'bg-sky-600 text-white font-semibold shadow-xs'
                              : 'bg-white/5 hover:bg-white/10 text-slate-300'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {/* Numeric Stepper and Slider for any N (3 to 16) */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSidesChange(selectedSolid.params.sides - 1)}
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                        title="Diminuisci numero lati"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={3}
                        max={16}
                        step={1}
                        value={selectedSolid.params.sides}
                        onChange={(e) => handleSidesChange(Number(e.target.value))}
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => handleSidesChange(selectedSolid.params.sides + 1)}
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                        title="Aumenta numero lati"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={3}
                        max={16}
                        value={selectedSolid.params.sides}
                        onChange={(e) => handleSidesChange(Number(e.target.value) || 3)}
                        className="w-12 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* 2. LUNGHEZZA LATI DELLA BASE */}
                  {selectedSolid.params.sides === 4 && (
                    <div className="flex items-center justify-between p-1.5 bg-white/5 rounded border border-white/10 text-[11px]">
                      <span className="text-slate-300">Tipo base:</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              useRectangularBase: false,
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            !selectedSolid.params.useRectangularBase
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Quadrata
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              useRectangularBase: true,
                              baseWidth:
                                selectedSolid.params.baseWidth ?? selectedSolid.params.baseSide,
                              baseDepth:
                                selectedSolid.params.baseDepth ??
                                Math.round(selectedSolid.params.baseSide * 0.75),
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            selectedSolid.params.useRectangularBase
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Rettangolare
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedSolid.params.sides === 4 && selectedSolid.params.useRectangularBase ? (
                    <>
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                          <span>Larghezza Base X:</span>
                          <span className="font-mono text-sky-400">
                            {selectedSolid.params.baseWidth ?? selectedSolid.params.baseSide} mm
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="range"
                            min={15}
                            max={120}
                            step={5}
                            value={selectedSolid.params.baseWidth ?? selectedSolid.params.baseSide}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                baseWidth: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-sky-500 cursor-pointer"
                          />
                          <input
                            type="number"
                            min={15}
                            max={120}
                            value={selectedSolid.params.baseWidth ?? selectedSolid.params.baseSide}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                baseWidth: Math.max(10, Number(e.target.value)),
                              })
                            }
                            className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                          <span>Profondità Base Y:</span>
                          <span className="font-mono text-sky-400">
                            {selectedSolid.params.baseDepth ?? Math.round(selectedSolid.params.baseSide * 0.75)} mm
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="range"
                            min={15}
                            max={120}
                            step={5}
                            value={selectedSolid.params.baseDepth ?? Math.round(selectedSolid.params.baseSide * 0.75)}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                baseDepth: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-sky-500 cursor-pointer"
                          />
                          <input
                            type="number"
                            min={15}
                            max={120}
                            value={selectedSolid.params.baseDepth ?? Math.round(selectedSolid.params.baseSide * 0.75)}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                baseDepth: Math.max(10, Number(e.target.value)),
                              })
                            }
                            className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                        <span>Lunghezza lato base:</span>
                        <span className="font-mono text-sky-400">
                          {selectedSolid.params.baseSide} mm
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              baseSide: Math.max(10, selectedSolid.params.baseSide - 5),
                            })
                          }
                          className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="range"
                          min={15}
                          max={120}
                          step={5}
                          value={selectedSolid.params.baseSide}
                          onChange={(e) =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              baseSide: Number(e.target.value),
                            })
                          }
                          className="flex-1 accent-sky-500 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              baseSide: Math.min(120, selectedSolid.params.baseSide + 5),
                            })
                          }
                          className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={selectedSolid.params.baseSide}
                          onChange={(e) =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              baseSide: Math.max(10, Number(e.target.value)),
                            })
                          }
                          className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  {/* 3. ALTEZZA SOLIDO */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                      <span>Altezza Solido (Z):</span>
                      <span className="font-mono font-semibold text-sky-400">
                        {selectedSolid.params.height} mm
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.max(10, selectedSolid.params.height - 5),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={10}
                        max={140}
                        step={5}
                        value={selectedSolid.params.height}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.min(140, selectedSolid.params.height + 5),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={10}
                        max={180}
                        value={selectedSolid.params.height}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.max(10, Number(e.target.value)),
                          })
                        }
                        className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Se piramide: offset vertice sommità */}
                  {isPyramid && (
                    <div className="p-2 rounded bg-white/5 border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>Disassamento Cuspide (Apex):</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSolidParams?.(selectedSolid.id, {
                              apexOffsetX: 0,
                              apexOffsetY: 0,
                            })
                          }
                          className="text-sky-400 hover:text-white underline text-[10px] cursor-pointer"
                        >
                          Centra
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div>
                          <span className="text-slate-400">Offset X:</span>
                          <input
                            type="number"
                            value={selectedSolid.params.apexOffsetX || 0}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                apexOffsetX: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-white text-xs mt-0.5"
                          />
                        </div>
                        <div>
                          <span className="text-slate-400">Offset Y:</span>
                          <input
                            type="number"
                            value={selectedSolid.params.apexOffsetY || 0}
                            onChange={(e) =>
                              onUpdateSolidParams?.(selectedSolid.id, {
                                apexOffsetY: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-white text-xs mt-0.5"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* === SEZIONE SOLIDI DI ROTAZIONE === */}
              {isRotation && (
                <>
                  {/* Scelta Tipo Solido Rotazione: Cilindro vs Cono */}
                  <div className="flex items-center justify-between p-1.5 bg-white/5 rounded border border-white/10 text-[11px]">
                    <span className="text-slate-300">Forma rotazione:</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidSubtype?.(selectedSolid.id, 'cylinder')
                        }
                        className={`px-2.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                          selectedSolid.subtype === 'cylinder'
                            ? 'bg-sky-600 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Cilindro
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidSubtype?.(selectedSolid.id, 'cone')
                        }
                        className={`px-2.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                          selectedSolid.subtype === 'cone'
                            ? 'bg-sky-600 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Cono
                      </button>
                    </div>
                  </div>

                  {/* Raggio e Diametro */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                      <span>Raggio Base (R):</span>
                      <span className="font-mono text-sky-400">
                        {selectedSolid.params.radius} mm (Ø {selectedSolid.params.radius * 2} mm)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            radius: Math.max(10, selectedSolid.params.radius - 2),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={10}
                        max={60}
                        step={2}
                        value={selectedSolid.params.radius}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            radius: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            radius: Math.min(60, selectedSolid.params.radius + 2),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={8}
                        max={80}
                        value={selectedSolid.params.radius}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            radius: Math.max(5, Number(e.target.value)),
                          })
                        }
                        className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Altezza */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                      <span>Altezza (Z):</span>
                      <span className="font-mono font-semibold text-sky-400">
                        {selectedSolid.params.height} mm
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.max(10, selectedSolid.params.height - 5),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={10}
                        max={140}
                        step={5}
                        value={selectedSolid.params.height}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.min(140, selectedSolid.params.height + 5),
                          })
                        }
                        className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={10}
                        max={180}
                        value={selectedSolid.params.height}
                        onChange={(e) =>
                          onUpdateSolidParams?.(selectedSolid.id, {
                            height: Math.max(10, Number(e.target.value)),
                          })
                        }
                        className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* === SEZIONE FORMA A PIACERE (MODELLAZIONE 3D VERTICI) === */}
              {isCustom && (
                <div className="space-y-3">
                  <div className="p-2 bg-purple-950/40 border border-purple-500/30 rounded-lg">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-purple-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                        <span>Forma a Piacere 3D</span>
                      </span>
                      <span className="text-[10px] text-purple-200 font-mono">
                        {currentMesh?.vertices.length ?? 8} Vertici ·{' '}
                        {currentMesh?.faces.length ?? 6} Facce
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-300 leading-tight">
                      Clicca e trascina i vertici direttamente nel triedro 3D, oppure seleziona un
                      vertice per impostarne le coordinate numeriche millimetriche.
                    </p>
                  </div>

                  {/* Selettore rapido vertici */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                      <span>Seleziona Vertice da Modificare:</span>
                      <span className="text-[10px] font-mono text-amber-400 font-semibold">
                        {activeVertex
                          ? `V${activeVIdx + 1} (${String.fromCharCode(65 + (activeVIdx % 26))})`
                          : 'Nessuno'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1 bg-slate-950/50 rounded border border-white/10">
                      {currentMesh?.vertices.map((_, idx) => {
                        const letter = String.fromCharCode(65 + (idx % 26));
                        const isSelected = activeVIdx === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setLocalVertexIdx(idx);
                              onSelectCustomVertex?.(selectedSolid.id, idx);
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-mono font-semibold cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 ring-2 ring-white shadow-xs'
                                : 'bg-white/10 hover:bg-white/20 text-slate-300'
                            }`}
                          >
                            {letter}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Coordinate numeriche del vertice attivo */}
                  {activeVertex && (
                    <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-200 font-medium">
                        <span>Coordinate Vertice {String.fromCharCode(65 + (activeVIdx % 26))}:</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          (Locale solido)
                        </span>
                      </div>

                      {/* X locale */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 w-16">X (Larghezza):</span>
                        <div className="flex items-center gap-1 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                x: activeVertex.x - 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <input
                            type="number"
                            value={activeVertex.x}
                            onChange={(e) =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                x: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                x: activeVertex.x + 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <span className="text-[10px] text-slate-400 font-mono">mm</span>
                        </div>
                      </div>

                      {/* Y locale */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 w-16">Y (Profondità):</span>
                        <div className="flex items-center gap-1 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                y: activeVertex.y - 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <input
                            type="number"
                            value={activeVertex.y}
                            onChange={(e) =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                y: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                y: activeVertex.y + 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <span className="text-[10px] text-slate-400 font-mono">mm</span>
                        </div>
                      </div>

                      {/* Z locale */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 w-16">Z (Quota):</span>
                        <div className="flex items-center gap-1 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                z: activeVertex.z - 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <input
                            type="number"
                            value={activeVertex.z}
                            onChange={(e) =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                z: Number(e.target.value),
                              })
                            }
                            className="w-full bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCustomVertex?.(selectedSolid.id, activeVIdx, {
                                ...activeVertex,
                                z: activeVertex.z + 2,
                              })
                            }
                            className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <span className="text-[10px] text-slate-400 font-mono">mm</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Operazioni Strutturali Vertici */}
                  <div className="space-y-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddCustomVertex?.(selectedSolid.id)}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 rounded-lg text-xs font-semibold text-purple-200 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-purple-300" />
                      <span>Aggiungi Vertice Cuspide / Sommità</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={
                          !currentMesh ||
                          currentMesh.vertices.length <= 4 ||
                          activeVIdx < 8
                        }
                        onClick={() => onDeleteCustomVertex?.(selectedSolid.id, activeVIdx)}
                        className="py-1 px-2 bg-white/5 hover:bg-red-500/20 text-slate-300 hover:text-red-300 border border-white/10 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Rimuovi vertice aggiuntivo selezionato"
                      >
                        Rimuovi Vertice
                      </button>

                      <button
                        type="button"
                        onClick={() => onResetCustomMesh?.(selectedSolid.id)}
                        className="flex items-center justify-center gap-1 py-1 px-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 rounded text-[11px] font-medium transition-colors cursor-pointer"
                        title="Ripristina parallelepipedo base a 8 vertici"
                      >
                        <RefreshCw className="w-3 h-3 text-slate-400" />
                        <span>Reset Forma</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TRASFORMAZIONE E POSIZIONE (CON ROTAZIONE E ANGOLI NOTEVOLI) */}
          {activeTab === 'transform' && (
            <div className="space-y-3">
              {/* Coordinata X */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Ascissa X (Larghezza nel triedro):</span>
                  <span className="font-mono text-sky-400">
                    {selectedSolid.transform.position.x} mm
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => nudgePos('x', -5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={10}
                    max={triedroSize - 10}
                    value={selectedSolid.transform.position.x}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        x: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => nudgePos('x', 5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={triedroSize}
                    value={selectedSolid.transform.position.x}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        x: Math.max(0, Math.min(triedroSize, Number(e.target.value))),
                      })
                    }
                    className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                  />
                </div>
              </div>

              {/* Coordinata Y */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Aggetto Y (Profondità da PV):</span>
                  <span className="font-mono text-emerald-400">
                    {selectedSolid.transform.position.y} mm
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => nudgePos('y', -5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={10}
                    max={triedroSize - 10}
                    value={selectedSolid.transform.position.y}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        y: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-emerald-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => nudgePos('y', 5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={triedroSize}
                    value={selectedSolid.transform.position.y}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        y: Math.max(0, Math.min(triedroSize, Number(e.target.value))),
                      })
                    }
                    className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                  />
                </div>
              </div>

              {/* Coordinata Z */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Quota Z (Altezza da PO):</span>
                  <span className="font-mono text-amber-400">
                    {selectedSolid.transform.position.z} mm
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => nudgePos('z', -5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={triedroSize - 20}
                    value={selectedSolid.transform.position.z}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        z: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-amber-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => nudgePos('z', 5)}
                    className="p-1 bg-white/10 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={triedroSize}
                    value={selectedSolid.transform.position.z}
                    onChange={(e) =>
                      onUpdateSolidPosition?.(selectedSolid.id, {
                        ...selectedSolid.transform.position,
                        z: Math.max(0, Math.min(triedroSize, Number(e.target.value))),
                      })
                    }
                    className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                  />
                </div>
              </div>

              {/* Rotazione attorno all'Asse Z (con Angoli Notevoli) */}
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                  <span>Rotazione Z (Angoli Notevoli):</span>
                  <span className="font-mono font-semibold text-sky-400">
                    {selectedSolid.transform.rotation.z}°
                  </span>
                </div>

                {/* Preset angoli notevoli */}
                <div className="grid grid-cols-6 gap-1 mb-2">
                  {[0, 15, 30, 45, 60, 90].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() =>
                        onUpdateSolidRotation?.(selectedSolid.id, {
                          ...selectedSolid.transform.rotation,
                          z: deg,
                        })
                      }
                      className={`py-1 rounded text-[10px] font-mono cursor-pointer transition-colors text-center ${
                        selectedSolid.transform.rotation.z === deg
                          ? 'bg-sky-600 text-white font-semibold shadow-xs'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>

                {/* Slider e input numerico per qualsiasi angolo */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={selectedSolid.transform.rotation.z}
                    onChange={(e) =>
                      onUpdateSolidRotation?.(selectedSolid.id, {
                        ...selectedSolid.transform.rotation,
                        z: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={selectedSolid.transform.rotation.z}
                    onChange={(e) =>
                      onUpdateSolidRotation?.(selectedSolid.id, {
                        ...selectedSolid.transform.rotation,
                        z: (Number(e.target.value) % 360 + 360) % 360,
                      })
                    }
                    className="w-14 bg-slate-950 border border-white/20 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SCALA SOLIDO UNIFORME (Requisito 3) */}
          {activeTab === 'scale' && (
            <div className="space-y-3.5">
              {/* Header informativo */}
              <div className="p-2.5 bg-amber-950/30 border border-amber-500/30 rounded-lg">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <Scaling className="w-3.5 h-3.5 text-amber-400" />
                    <span>Scala Uniforme 3D</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {(selectedSolid.uniformScale ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 leading-tight">
                  Modifica proporzionalmente tutte le dimensioni del solido sui tre assi locali, mantenendo invariati forma geometrica, angoli, orientamento e punto di ancoraggio.
                </p>
              </div>

              {/* Indicazione chiara dello stato e fattore applicato */}
              <div className="p-2 bg-white/5 border border-white/10 rounded-lg space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">Stato del solido:</span>
                  <span className="font-semibold text-xs">
                    {(selectedSolid.uniformScale ?? 1.0) === 1.0 ? (
                      <span className="text-emerald-400 font-mono">1.00x · Dimensioni originali</span>
                    ) : (selectedSolid.uniformScale ?? 1.0) > 1.0 ? (
                      <span className="text-amber-400 font-mono">
                        +{(Math.round(((selectedSolid.uniformScale ?? 1.0) - 1.0) * 100))}% · Ingrandimento uniforme
                      </span>
                    ) : (
                      <span className="text-sky-400 font-mono">
                        -{(Math.round((1.0 - (selectedSolid.uniformScale ?? 1.0)) * 100))}% · Riduzione uniforme
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* Controllo Slider + Campo Numerico + Stepper */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1.5">
                  <span>Fattore di scala (S):</span>
                  <span className="font-mono font-bold text-amber-400 text-xs">
                    {(selectedSolid.uniformScale ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedSolid.uniformScale ?? 1.0;
                      const next = Math.max(0.1, Number((cur - 0.05).toFixed(2)));
                      onScaleSolid?.(selectedSolid.id, next);
                    }}
                    className="p-1.5 bg-white/10 hover:bg-white/20 active:bg-white/30 rounded cursor-pointer transition-colors"
                    title="Riduci scala (-0.05)"
                  >
                    <Minus className="w-3.5 h-3.5 text-slate-200" />
                  </button>

                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={selectedSolid.uniformScale ?? 1.0}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onScaleSolid?.(selectedSolid.id, val);
                    }}
                    className="flex-1 accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedSolid.uniformScale ?? 1.0;
                      const next = Math.min(3.0, Number((cur + 0.05).toFixed(2)));
                      onScaleSolid?.(selectedSolid.id, next);
                    }}
                    className="p-1.5 bg-white/10 hover:bg-white/20 active:bg-white/30 rounded cursor-pointer transition-colors"
                    title="Aumenta scala (+0.05)"
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-200" />
                  </button>

                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={0.1}
                      max={3.0}
                      step={0.05}
                      value={selectedSolid.uniformScale ?? 1.0}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!isNaN(val) && val > 0) {
                          onScaleSolid?.(selectedSolid.id, val);
                        }
                      }}
                      className="w-16 bg-slate-950 border border-white/20 focus:border-amber-400 rounded px-1.5 py-1 text-right font-mono text-xs text-white"
                    />
                    <span className="absolute right-1 text-[10px] text-slate-400 pointer-events-none font-mono">x</span>
                  </div>
                </div>
              </div>

              {/* Preset Rapidi di Scala */}
              <div>
                <div className="text-[10px] uppercase font-semibold text-slate-400 mb-1 tracking-wider">
                  Preset rapidi di scala:
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: '0.50x', val: 0.5 },
                    { label: '0.75x', val: 0.75 },
                    { label: '1.25x', val: 1.25 },
                    { label: '1.50x', val: 1.5 },
                  ].map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => onScaleSolid?.(selectedSolid.id, item.val)}
                      className={`py-1 px-1 rounded text-[10px] font-mono font-medium transition-all cursor-pointer text-center ${
                        Math.abs((selectedSolid.uniformScale ?? 1.0) - item.val) < 0.02
                          ? 'bg-amber-600 text-slate-950 font-bold shadow-xs'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pulsante Rapido: Ripristina scala originale (1.00) */}
              <button
                type="button"
                onClick={() => onScaleSolid?.(selectedSolid.id, 1.0)}
                disabled={(selectedSolid.uniformScale ?? 1.0) === 1.0}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-white/10 hover:bg-white/20 active:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 rounded-lg text-xs font-semibold text-slate-200 hover:text-white transition-all cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Ripristina scala originale (1.00x)</span>
              </button>

              {/* Riepilogo Dimensioni Risultanti in Millimetri */}
              <div className="p-2.5 bg-slate-950/40 border border-white/10 rounded-lg space-y-1.5 text-[11px]">
                <div className="font-semibold text-slate-300 border-b border-white/10 pb-1 flex items-center justify-between">
                  <span>Dimensioni effettive correnti:</span>
                  <span className="text-[10px] text-slate-400 font-mono">1:1 mm reali</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-slate-400">
                  <div>
                    Altezza (Z):{' '}
                    <span className="font-mono text-white font-medium">
                      {selectedSolid.params.height} mm
                    </span>
                  </div>
                  {selectedSolid.params.useRectangularBase ? (
                    <>
                      <div>
                        Larghezza:{' '}
                        <span className="font-mono text-white font-medium">
                          {selectedSolid.params.baseWidth} mm
                        </span>
                      </div>
                      <div>
                        Profondità:{' '}
                        <span className="font-mono text-white font-medium">
                          {selectedSolid.params.baseDepth} mm
                        </span>
                      </div>
                    </>
                  ) : selectedSolid.category === 'rotation' ? (
                    <div>
                      Raggio (R):{' '}
                      <span className="font-mono text-white font-medium">
                        {selectedSolid.params.radius} mm (Ø {selectedSolid.params.radius * 2} mm)
                      </span>
                    </div>
                  ) : (
                    <div>
                      Spigolo base:{' '}
                      <span className="font-mono text-white font-medium">
                        {selectedSolid.params.baseSide} mm
                      </span>
                    </div>
                  )}
                  <div className="col-span-2 text-[10px] text-slate-500 pt-0.5">
                    Punto di ancoraggio triedro:{' '}
                    <span className="font-mono text-slate-400">
                      ({selectedSolid.transform.position.x}, {selectedSolid.transform.position.y}, {selectedSolid.transform.position.z}) mm (Invariato)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </DraggableFloatingWindow>
  );
};

