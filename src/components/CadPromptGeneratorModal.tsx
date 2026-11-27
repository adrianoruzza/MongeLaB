import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';
import {
  interpretTraceToMongeScene,
} from '../engine/promptGeneratorEngine';
import { SectionPlaneConfig, SolidInstance } from '../types/geometry';

export interface CadPromptGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  triedroSize: number;
  onApplyScene: (result: {
    solids: SolidInstance[];
    sectionConfig: SectionPlaneConfig | null;
    sheetTitle: string;
    switchTo2D?: boolean;
  }) => void;
  isFront?: boolean;
  onFocus?: () => void;
}

export const CadPromptGeneratorModal: React.FC<CadPromptGeneratorModalProps> = ({
  isOpen,
  onClose,
  triedroSize,
  onApplyScene,
  isFront,
  onFocus,
}) => {
  const [prompt, setPrompt] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async (textToUse?: string) => {
    const rawInput = textToUse !== undefined ? textToUse : prompt;
    const cleanPrompt = rawInput.trim();

    if (!cleanPrompt) {
      setErrorMsg('Inserisci la descrizione della tavola da disegnare.');
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);

    try {
      // 1. Se l'app gira con backend opzionale (non in build statica GitHub Pages), interroga l'endpoint AI del server
      let applied = false;
      const isStaticOnly = import.meta.env.VITE_STATIC_ONLY === 'true';
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

      if (!isStaticOnly) {
        try {
          const res = await fetch(`${apiBase}/api/ai/generate-plate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: cleanPrompt, triedroSize }),
            signal: AbortSignal.timeout(12000),
          });

          if (res.ok) {
            const json = await res.json();
            if (json.success && json.data) {
              const d = json.data;
              if (d.isAmbiguous) {
                setErrorMsg(d.clarificationMessage || 'Traccia incompleta: specifica solido o dimensioni.');
                setIsProcessing(false);
                return;
              } else if (d.solids && d.solids.length > 0) {
                const localResult = interpretTraceToMongeScene(cleanPrompt, triedroSize);
                if (localResult.success && localResult.solids.length > 0) {
                  onApplyScene({
                    solids: localResult.solids,
                    sectionConfig: localResult.sectionConfig,
                    sheetTitle: localResult.sheetTitle,
                    switchTo2D: false,
                  });
                  applied = true;
                  onClose();
                  return;
                }
              }
            }
          }
        } catch {
          // Fallback sul motore analitico locale integrato
        }
      }

      // 2. Motore analitico locale integrato (sempre attivo offline e su hosting statico)
      if (!applied) {
        const localResult = interpretTraceToMongeScene(cleanPrompt, triedroSize);
        if (localResult.success && localResult.solids.length > 0) {
          onApplyScene({
            solids: localResult.solids,
            sectionConfig: localResult.sectionConfig,
            sheetTitle: localResult.sheetTitle,
            switchTo2D: false,
          });
          onClose();
          return;
        } else if (localResult.clarification?.message) {
          setErrorMsg(localResult.clarification.message);
        } else {
          setErrorMsg('Impossibile interpretare la traccia fornita.');
        }
      }
    } catch {
      setErrorMsg('Si è verificato un errore durante l\'interpretazione della traccia.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setPrompt('');
    setErrorMsg(null);
  };

  return (
    <DraggableFloatingWindow
      id="cad-prompt-generator-window"
      title="Dimmi cosa devi disegnare"
      subtitle="Generazione da traccia in linguaggio naturale"
      icon={<Sparkles className="w-4 h-4 text-amber-400" />}
      isOpen={isOpen}
      onClose={onClose}
      onFocus={onFocus}
      widthClass="w-[95vw] sm:w-[480px] md:w-[500px]"
      maxHeightClass="max-h-[calc(100vh-4rem)]"
      className={isFront ? 'ring-2 ring-sky-500/50' : ''}
    >
      <div className="p-4 space-y-3.5 text-xs">
        {/* Box di inserimento testo */}
        <div className="space-y-1.5" data-no-drag>
          <div className="flex items-center justify-between">
            <label
              htmlFor="prompt-input"
              className="font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Descrivi la tavola da disegnare</span>
            </label>
            {prompt.length > 0 && (
              <button
                type="button"
                onClick={handleReset}
                className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Pulisci</span>
              </button>
            )}
          </div>

          <div className="relative">
            <textarea
              id="prompt-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder="Es: Prisma esagonale sormontato da una piramide quadrangolare..."
              rows={4}
              className="w-full p-3 rounded-lg bg-slate-950/80 border border-slate-700/80 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/60 focus:border-sky-500 transition-all resize-y select-auto leading-relaxed"
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Ctrl+Invio per avviare rapidamente</span>
            <span>{prompt.length} caratteri</span>
          </div>
        </div>

        {/* Messaggio di errore o chiarimento discreto */}
        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-800/60 text-rose-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Pulsanti azione inferiori */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800" data-no-drag>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer text-xs"
          >
            Chiudi
          </button>

          <button
            type="button"
            disabled={isProcessing || prompt.trim().length === 0}
            onClick={() => handleGenerate()}
            className={`px-4 py-2 rounded-lg font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md ${
              isProcessing || prompt.trim().length === 0
                ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                : 'bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white shadow-sky-900/30'
            }`}
          >
            {isProcessing ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Generazione...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Avvia generazione</span>
              </>
            )}
          </button>
        </div>
      </div>
    </DraggableFloatingWindow>
  );
};
