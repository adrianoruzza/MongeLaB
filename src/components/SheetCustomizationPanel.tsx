import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  LayoutTemplate,
  RotateCcw,
  SlidersHorizontal,
  Type,
  User,
  X,
} from 'lucide-react';
import {
  ProjectionRenderSettings,
  SheetFormat,
  getSheetFormatSpec,
} from '../types/geometry';

interface SheetCustomizationPanelProps {
  settings: ProjectionRenderSettings;
  onUpdateSettings: (patch: Partial<ProjectionRenderSettings>) => void;
  onClose: () => void;
}

export const SheetCustomizationPanel: React.FC<SheetCustomizationPanelProps> = ({
  settings,
  onUpdateSettings,
  onClose,
}) => {
  const [isCartiglioSectionExpanded, setIsCartiglioSectionExpanded] =
    useState(true);

  const handleResetDefaults = () => {
    onUpdateSettings({
      sheetFormat: 'A4_landscape',
      fontSizeScale: 1.0,
      studentName: 'Laboratorio di Disegno Tecnico',
      className: 'Metodo di Monge',
      scaleLabel: '1:1',
      showTitleBlock: true,
      visualStyle: 'didactic_color',
      cartiglioPosition: 'bottom',
      cartiglioScale: 1.0,
      drawingViewTransform: { zoom: 1.0, panX: 0, panY: 0 },
      cartiglioElements: {
        showTitleBlockProject: true,
        showTitleBlockAuthor: true,
        showTitleBlockScale: true,
        showTitleBlockLegend: true,
      },
      cartiglioLabels: {
        titleLabel: 'Proiezioni ortogonali',
        authorLabel: 'Disegnatore',
        scaleLabel: 'Scala',
        legendLabel: 'Legenda',
      },
    });
  };

  const formats: {
    id: SheetFormat;
    name: string;
    sub: string;
    dims: string;
    aspectBoxClass: string;
  }[] = [
    {
      id: 'A4_landscape',
      name: 'A4 Orizzontale',
      sub: 'Standard ISO 5457',
      dims: '297 × 210 mm',
      aspectBoxClass: 'w-7 h-5',
    },
    {
      id: 'A4_portrait',
      name: 'A4 Verticale',
      sub: 'Standard ISO 5457',
      dims: '210 × 297 mm',
      aspectBoxClass: 'w-5 h-7',
    },
    {
      id: 'A3_landscape',
      name: 'A3 Orizzontale',
      sub: 'Standard ISO 5457',
      dims: '420 × 297 mm',
      aspectBoxClass: 'w-8 h-5.5',
    },
    {
      id: 'square',
      name: 'Formato Libero',
      sub: 'Triedro quadrato',
      dims: '400 × 400 mm',
      aspectBoxClass: 'w-6 h-6',
    },
  ];

  const fontScalePresets = [
    { label: '80%', value: 0.8 },
    { label: '100%', value: 1.0 },
    { label: '120%', value: 1.2 },
    { label: '140%', value: 1.4 },
  ];

  const currentSpec = getSheetFormatSpec(settings.sheetFormat);
  const cartiglioPos = settings.cartiglioPosition ?? 'bottom_right';

  return (
    <aside className="w-full lg:w-[350px] xl:w-[370px] h-full bg-white border-r border-slate-200 flex flex-col shrink-0 select-none overflow-hidden z-20 shadow-md">
      {/* PANEL HEADER */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 bg-sky-100 text-sky-700 rounded-md shrink-0">
            <LayoutTemplate className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-slate-900 tracking-tight truncate">
              Personalizzazione Tavola
            </h2>
            <p className="text-[10px] text-slate-500 truncate font-mono">
              {currentSpec.name} · {currentSpec.widthMm} × {currentSpec.heightMm} mm
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors cursor-pointer shrink-0"
          title="Chiudi pannello e lascia tutto lo spazio alla tavola"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* PANEL SCROLLABLE CONTENT */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200 p-0 text-slate-800">
        {/* SECTION 01: TITOLO E DISEGNATORE */}
        <section className="p-4 space-y-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <FileText className="w-3.5 h-3.5 text-sky-600" />
            <span>01. Dati Identificativi della Tavola</span>
          </div>

          <div className="space-y-3">
            {/* TITOLO DELLA TAVOLA (LIBERAMENTE MODIFICABILE, ADATTAMENTO AUTOMATICO) */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Titolo della tavola
              </label>
              <textarea
                rows={2}
                value={settings.sheetTitle}
                onChange={(e) =>
                  onUpdateSettings({ sheetTitle: e.target.value })
                }
                placeholder="es. Proiezioni Ortogonali di Solidi Geometrici"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-sky-600 focus:bg-white text-slate-900 font-medium transition-colors resize-y min-h-[52px] leading-relaxed"
              />
              <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                Il cartiglio si adatta automaticamente al testo inserito (a capo automatico o manuale), mantenendo il limite massimo di 1 cm di altezza nelle dimensioni effettive di stampa.
              </p>
            </div>

            {/* DISEGNATORE */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Disegnatore (Nome e Cognome / Allievo)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={settings.studentName}
                  onChange={(e) =>
                    onUpdateSettings({ studentName: e.target.value })
                  }
                  placeholder="es. Mario Rossi"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-sky-600 focus:bg-white text-slate-900 font-medium transition-colors"
                />
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Registrato nella casella dell&apos;autore dell&apos;elaborato nel cartiglio.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 02: FORMATO DELLA TAVOLA (CON A4 IN EVIDENZA) */}
        <section className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Layers className="w-3.5 h-3.5 text-sky-600" />
              <span>02. Dimensioni Reali del Foglio</span>
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded font-semibold">
              {currentSpec.widthMm} × {currentSpec.heightMm} mm
            </span>
          </div>

          <p className="text-[11px] text-slate-600 leading-relaxed">
            Il foglio bianco utilizza le **dimensioni standard effettive in millimetri** del formato normato ISO 216.
          </p>

          <div className="grid grid-cols-2 gap-2">
            {formats.map((fmt) => {
              const isSelected = settings.sheetFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ sheetFormat: fmt.id })}
                  className={`flex flex-col p-2.5 rounded-lg border text-left transition-all cursor-pointer relative group ${
                    isSelected
                      ? 'bg-sky-50/90 border-sky-600 ring-1 ring-sky-600 text-slate-900 shadow-xs'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <div
                      className={`border rounded-xs flex items-center justify-center transition-colors ${fmt.aspectBoxClass} ${
                        isSelected
                          ? 'border-sky-600 bg-sky-100/70'
                          : 'border-slate-300 bg-slate-100 group-hover:border-slate-400'
                      }`}
                    >
                      <div className="w-1.5 h-1.5 bg-slate-400 rounded-full opacity-60" />
                    </div>

                    {isSelected && (
                      <span className="flex items-center justify-center w-4 h-4 bg-sky-600 text-white rounded-full text-[10px]">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <p className="font-semibold text-xs leading-tight mb-0.5 truncate">
                    {fmt.name}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono">
                    {fmt.dims}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 03: GRANDEZZA DEI TESTI */}
        <section className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Type className="w-3.5 h-3.5 text-sky-600" />
              <span>03. Grandezza dei Testi della Tavola</span>
            </div>
            <span className="font-mono text-xs font-bold text-sky-700 tabular-nums px-2 py-0.5 bg-sky-50 border border-sky-200 rounded">
              {Math.round((settings.fontSizeScale ?? 1.0) * 100)}%
            </span>
          </div>

          <div className="space-y-2.5">
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.05}
              value={settings.fontSizeScale ?? 1.0}
              onChange={(e) =>
                onUpdateSettings({
                  fontSizeScale: parseFloat(e.target.value),
                })
              }
              className="w-full accent-sky-600 cursor-pointer"
            />

            <div className="grid grid-cols-4 gap-1.5">
              {fontScalePresets.map((preset) => {
                const isActive =
                  Math.abs((settings.fontSizeScale ?? 1.0) - preset.value) <
                  0.03;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ fontSizeScale: preset.value })
                    }
                    className={`py-1 text-[11px] font-mono rounded border transition-colors cursor-pointer text-center ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900 font-bold'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 04: ELEMENTI VISIVI DELLA TAVOLA E PERSONALIZZAZIONE DEL CARTIGLIO NORMATA */}
        <section className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600" />
              <span>04. Elementi visivi della tavola</span>
            </div>
          </div>

          {/* MAIN CARTIGLIO MASTER SWITCH & SUBMENU */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/60 shadow-xs">
            {/* Header: Toggle Cartiglio On/Off + Expand Submenu */}
            <div className="p-3 bg-white flex items-center justify-between border-b border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.showTitleBlock}
                  onChange={(e) =>
                    onUpdateSettings({ showTitleBlock: e.target.checked })
                  }
                  className="w-4 h-4 text-sky-600 rounded border-slate-300 focus:ring-sky-500 cursor-pointer accent-sky-600"
                />
                <div>
                  <span className="font-semibold text-xs text-slate-900 block">
                    Cartiglio essenziale normato (max 1 cm)
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    UNI EN ISO 7200 &amp; 5457 · Titolo e Disegnatore
                  </span>
                </div>
              </label>

              {settings.showTitleBlock && (
                <button
                  type="button"
                  onClick={() => setIsCartiglioSectionExpanded((v) => !v)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
                  title="Espandi/Riduci personalizzazione cartiglio"
                >
                  {isCartiglioSectionExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>

            {/* EXPANDED CARTIGLIO CUSTOMIZATION SUBSECTION */}
            {settings.showTitleBlock && isCartiglioSectionExpanded && (
              <div className="p-3 space-y-3 bg-slate-50/50">
                {/* 1. POSIZIONE DEL CARTIGLIO */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                    Posizione del Cartiglio nel Foglio
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          cartiglioPosition: 'bottom_right',
                        })
                      }
                      className={`p-2 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                        cartiglioPos === 'bottom_right'
                          ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 text-xs'
                      }`}
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <rect
                          x="11"
                          y="13"
                          width="10"
                          height="8"
                          fill="currentColor"
                          fillOpacity="0.4"
                        />
                      </svg>
                      <span className="text-[11px] leading-tight">
                        In basso a destra (Standard)
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ cartiglioPosition: 'top' })
                      }
                      className={`p-2 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                        cartiglioPos === 'top'
                          ? 'bg-sky-600 text-white border-sky-600 font-semibold shadow-xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 text-xs'
                      }`}
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <line x1="3" y1="8" x2="21" y2="8" />
                      </svg>
                      <span className="text-[11px]">In alto</span>
                    </button>
                  </div>
                </div>

                <div className="p-2.5 bg-sky-50/70 border border-sky-200 rounded-lg text-[10.5px] text-sky-800 leading-snug">
                  Il cartiglio visualizza <strong>esclusivamente</strong> i valori inseriti nei campi <em>Titolo</em> e <em>Disegnatore</em> della Sezione 01, con altezza massima di <strong>1 cm (10 mm)</strong> e cornice compatta rigorosamente aderente al testo.
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SEZIONE 05: INQUADRATURA DEL DISEGNO (ZOOM & PAN) */}
        <section className="p-4 border-t border-slate-200/80 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <span className="w-1.5 h-3.5 bg-sky-500 rounded-full" />
              <span>05. Inquadratura disegno (Zoom vista)</span>
            </div>
            {settings.drawingViewTransform && (settings.drawingViewTransform.zoom !== 1 || settings.drawingViewTransform.panX !== 0 || settings.drawingViewTransform.panY !== 0) && (
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-700">
                Personalizzata
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
              <span>Zoom tavola:</span>
              <span className="font-mono font-semibold text-slate-900">
                {Math.round((settings.drawingViewTransform?.zoom ?? 1.0) * 100)}%
              </span>
            </div>

            {(settings.drawingViewTransform && (settings.drawingViewTransform.zoom !== 1 || settings.drawingViewTransform.panX !== 0 || settings.drawingViewTransform.panY !== 0)) && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ drawingViewTransform: { zoom: 1.0, panX: 0, panY: 0 } })}
                className="w-full py-1.5 px-2.5 text-xs font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Ripristina l'inquadratura originale 1:1 centrata"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ripristina Inquadratura Predefinita</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* FOOTER ACTIONS */}
      <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0">
        <button
          type="button"
          onClick={handleResetDefaults}
          className="w-full py-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Ripristina Impaginazione Predefinita</span>
        </button>
      </div>
    </aside>
  );
};
