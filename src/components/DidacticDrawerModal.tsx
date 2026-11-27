import React, { useRef } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FolderOpen,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import {
  ProjectionRenderSettings,
  ScenePreset,
  SolidInstance,
} from '../types/geometry';
import { SCENE_PRESETS } from '../engine/scenePresets';
import { exportSceneJSON } from '../engine/exporter';

interface DidacticDrawerModalProps {
  mode: 'presets' | 'guide' | null;
  onClose: () => void;
  activePresetId: string | null;
  onSelectPreset: (preset: ScenePreset) => void;
  onClearScene: () => void;
  solids: SolidInstance[];
  onImportSolids: (solids: SolidInstance[], title?: string) => void;
  renderSettings: ProjectionRenderSettings;
  onUpdateRenderSettings: (patch: Partial<ProjectionRenderSettings>) => void;
}

export const DidacticDrawerModal: React.FC<DidacticDrawerModalProps> = ({
  mode,
  onClose,
  activePresetId,
  onSelectPreset,
  onClearScene,
  solids,
  onImportSolids,
  renderSettings,
  onUpdateRenderSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!mode) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result));
        if (Array.isArray(parsed.solids)) {
          onImportSolids(parsed.solids, parsed.title);
          onClose();
        }
      } catch {
        // Ignore invalid JSON file
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] bg-white rounded-xl border border-slate-200 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            {mode === 'presets' ? (
              <Layers className="w-5 h-5 text-sky-600" />
            ) : (
              <BookOpen className="w-5 h-5 text-sky-600" />
            )}
            <h2 className="text-base font-bold text-slate-900">
              {mode === 'presets'
                ? 'Composizioni Didattiche, Cartiglio e Salvataggio'
                : 'Guida Didattica — Metodo delle Proiezioni Ortogonali (Monge)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {mode === 'presets' ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      01. Esercizi e Composizioni di Solidi Preimpostate
                    </h3>
                    <p className="text-xs text-slate-500">
                      Carica una scena 3D completa per analizzarne le proiezioni su PO, PV e PL o modificarne i parametri.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClearScene();
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Svuota Triedro</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SCENE_PRESETS.map((preset) => {
                    const isActive = preset.id === activePresetId;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => {
                          onSelectPreset(preset);
                          onClose();
                        }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                          isActive
                            ? 'bg-sky-50/80 border-sky-600'
                            : 'bg-slate-50/70 hover:bg-white border-slate-200 hover:border-sky-400'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500 font-medium">
                              {preset.subtitle} · Livello {preset.difficulty}
                            </span>
                            {isActive && (
                              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">
                            {preset.title}
                          </h4>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {preset.description}
                          </p>
                        </div>
                        <div className="text-xs font-semibold text-sky-700">
                          Carica composizione nel triedro →
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  02. Intestazione Cartiglio della Tavola 2D
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Titolo della Tavola
                    </label>
                    <input
                      type="text"
                      value={renderSettings.sheetTitle}
                      onChange={(e) =>
                        onUpdateRenderSettings({ sheetTitle: e.target.value })
                      }
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Studente / Docente
                    </label>
                    <input
                      type="text"
                      value={renderSettings.studentName}
                      onChange={(e) =>
                        onUpdateRenderSettings({ studentName: e.target.value })
                      }
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Classe / Corso · Scala
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={renderSettings.className}
                        onChange={(e) =>
                          onUpdateRenderSettings({ className: e.target.value })
                        }
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={renderSettings.scaleLabel}
                        onChange={(e) =>
                          onUpdateRenderSettings({ scaleLabel: e.target.value })
                        }
                        className="w-20 px-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-center"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    03. Salvataggio e Condivisione Progetto 3D (.json)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Salva la costruzione 3D su file per riaprirla o condividerla con la classe.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Carica JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportSceneJSON(solids, renderSettings.sheetTitle)
                    }
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Salva Scena JSON</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <h3 className="font-bold text-slate-900">
                  1. Il Triedro di Monge e i Tre Piani di Proiezione
                </h3>
                <p className="text-xs text-slate-600">
                  Il metodo delle proiezioni ortogonali di Gaspard Monge rappresenta gli oggetti tridimensionali proiettandoli ortogonalmente (con raggi perpendicolari) su tre piani reciprocamente perpendicolari:
                </p>
                <ul className="text-xs space-y-1.5 pt-1">
                  <li>
                    <strong>PO (Piano Orizzontale):</strong> piano inferiore (Z = 0) sul quale si ottiene la <em>Prima Proiezione o Pianta</em> (vista dall&apos;alto).
                  </li>
                  <li>
                    <strong>PV (Piano Verticale):</strong> piano frontale (Y = 0) sul quale si ottiene la <em>Seconda Proiezione o Prospetto</em> (vista frontale). L&apos;intersezione tra PV e PO è la <strong>Linea di Terra (L.T.)</strong>.
                  </li>
                  <li>
                    <strong>PL (Piano Laterale):</strong> piano di profilo laterale sul quale si ottiene la <em>Terza Proiezione o Profilo</em> (vista da sinistra).
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">
                    2. Coordinate Spaziali: Quota e Aggetto
                  </h3>
                  <ul className="text-xs space-y-1.5 text-slate-600">
                    <li>
                      <strong>Quota (Z):</strong> distanza del punto dal Piano Orizzontale (PO). Nella tavola 2D si misura sopra la Linea di Terra sia su PV sia su PL.
                    </li>
                    <li>
                      <strong>Aggetto (Y):</strong> distanza del punto dal Piano Verticale (PV). Nella tavola 2D si misura sotto la Linea di Terra nel PO, e viene ribaltata col compasso sul PL.
                    </li>
                    <li>
                      <strong>Coordinata X:</strong> posizione lungo la Linea di Terra; determina l&apos;allineamento verticale diretto tra PO e PV.
                    </li>
                  </ul>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">
                    3. Convenzioni delle Linee (UNI EN ISO 128)
                  </h3>
                  <ul className="text-xs space-y-1.5 text-slate-600">
                    <li>
                      <strong>Tratto continuo grosso:</strong> spigoli reali e contorni apparenti direttamente visibili dall&apos;osservatore.
                    </li>
                    <li>
                      <strong>Tratto fine tratteggiato:</strong> spigoli e contorni nascosti (occultati dalle facce anteriori del solido stesso o di altri solidi davanti ad esso).
                    </li>
                    <li>
                      <strong>Tratto misto fine (punto-linea):</strong> assi di simmetria dei solidi di rotazione e dei poliedri regolari.
                    </li>
                    <li>
                      <strong>Tratto continuo fine:</strong> rette proiettanti di collegamento, archi di ribaltamento e linee di quotatura.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Sezione Didattica: Sezioni dei Solidi e Tratteggio Tecnico */}
              <div className="p-4 bg-pink-50/70 border border-pink-200 rounded-xl space-y-2">
                <h3 className="font-bold text-pink-950 text-sm flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-pink-600 inline-block" />
                  4. Piani di Sezione e Campitura Tecnica (UNI EN ISO 128-40 / 128-44)
                </h3>
                <p className="text-xs text-pink-900 leading-relaxed">
                  Il sezionamento consente di visualizzare la geometria interna e la vera forma del taglio operato da un piano secante:
                </p>
                <ul className="text-xs space-y-1.5 text-pink-950/80">
                  <li>
                    <strong>Traccia del piano di taglio:</strong> linea mista tratto-lungo e punto sottile con <em>estremità ingrossate</em>, frecce perpendicolari indicanti la direzione di vista e lettere identificative maiuscole (es. <code>A - A</code>).
                  </li>
                  <li>
                    <strong>Campitura / Tratteggio a 45°:</strong> la superficie piana risultante dall&apos;intersezione tra il piano secante e il volume del solido va tratteggiata con linee continue fini inclinate a circa 45° con spaziatura regolare (2–5 mm).
                  </li>
                  <li>
                    <strong>Asportazione didattica:</strong> la parte di solido interposta tra l&apos;osservatore e il piano di taglio viene idealmente rimossa per rendere direttamente visibile la sezione nella tavola ortogonale.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
