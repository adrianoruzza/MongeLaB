import React from 'react';
import {
  Download,
  Share,
  CheckCircle2,
  X,
  Monitor,
  Smartphone,
  Tablet,
  Sparkles,
  Info,
} from 'lucide-react';
import { TriedroLogo } from './TriedroLogo';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
}) => {
  if (!isOpen) return null;

  const handleInstallClick = async () => {
    const res = await onInstall();
    if (res === 'accepted') {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150 select-none">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-white">
        {/* Header con gradiente scuro e logo MongeLab */}
        <div className="relative p-5 pb-4 bg-gradient-to-b from-slate-800 to-slate-900 border-b border-slate-800 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-950/60 border border-slate-700 rounded-xl shadow-inner shrink-0">
              <TriedroLogo size={36} className="w-9 h-9" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                <span>MongeLab PWA</span>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  v2.0
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Installa sul tuo dispositivo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Chiudi"
            aria-label="Chiudi finestra"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo modale */}
        <div className="p-5 space-y-4 text-xs">
          {/* Caso 1: Applicazione già installata */}
          {isInstalled ? (
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-emerald-200 text-sm">
                  Applicazione già installata
                </p>
                <p className="text-slate-300 leading-relaxed text-[11px]">
                  MongeLab è già installata sul dispositivo e sta funzionando in modalità finestra autonoma (standalone).
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Vantaggi dell'installazione */}
              <div className="grid grid-cols-3 gap-2 py-1">
                <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/50 text-center space-y-1">
                  <Monitor className="w-4 h-4 text-sky-400 mx-auto" />
                  <p className="font-semibold text-[11px] text-slate-200">PC Windows</p>
                  <p className="text-[10px] text-slate-400">Finestra CAD dedicata</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/50 text-center space-y-1">
                  <Tablet className="w-4 h-4 text-amber-400 mx-auto" />
                  <p className="font-semibold text-[11px] text-slate-200">Tablet</p>
                  <p className="text-[10px] text-slate-400">Area disegno estesa</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/50 text-center space-y-1">
                  <Smartphone className="w-4 h-4 text-emerald-400 mx-auto" />
                  <p className="font-semibold text-[11px] text-slate-200">Smartphone</p>
                  <p className="text-[10px] text-slate-400">Icona in Home</p>
                </div>
              </div>

              {/* Azione di installazione: Browser supportati con prompt nativo */}
              {isInstallable && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white rounded-xl font-semibold shadow-lg shadow-sky-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer text-sm"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Installa ora l&apos;applicazione</span>
                  </button>
                  <p className="text-[10px] text-slate-400 text-center">
                    Richiede la conferma del browser per completare l&apos;installazione.
                  </p>
                </div>
              )}

              {/* Istruzioni guidate per iOS / iPadOS Safari */}
              {isIOS && (
                <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 space-y-2.5">
                  <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-sky-400" />
                    <span>Istruzioni per iPhone e iPad (Safari):</span>
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300 text-[11px] leading-relaxed">
                    <li>
                      Tocca l&apos;icona <strong>Condividi</strong>{' '}
                      <span className="inline-block px-1 py-0.5 rounded bg-slate-700 text-slate-200 font-mono text-[10px]">
                        [↑]
                      </span>{' '}
                      nella barra degli strumenti di Safari.
                    </li>
                    <li>
                      Scorri il menu delle opzioni verso il basso e seleziona{' '}
                      <strong>&laquo;Aggiungi alla schermata Home&raquo;</strong>.
                    </li>
                    <li>
                      Conferma premendo <strong>&laquo;Aggiungi&raquo;</strong> in alto a destra.
                    </li>
                  </ol>
                </div>
              )}

              {/* Istruzioni per PC Windows / Browser desktop senza prompt automatico */}
              {!isInstallable && !isIOS && (
                <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 space-y-2 text-[11px] text-slate-300 leading-relaxed">
                  <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-amber-400" />
                    <span>Installazione manuale dal browser:</span>
                  </p>
                  <p>
                    Se il prompt automatico non appare, puoi installare MongeLab direttamente:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-400 text-[10.5px]">
                    <li>
                      <strong>Google Chrome / Edge:</strong> Clicca sull&apos;icona di installazione{' '}
                      <span className="font-mono text-slate-300">[⊕]</span> posizionata all&apos;estremità destra della barra degli indirizzi URL.
                    </li>
                    <li>
                      Oppure apri il menu del browser (tre puntini <span className="font-mono">⋮</span>) e seleziona <strong>&laquo;Installa MongeLab...&raquo;</strong>.
                    </li>
                  </ul>
                </div>
              )}

              {/* Nota sull'operatività offline */}
              <div className="p-2.5 rounded-lg bg-sky-950/30 border border-sky-500/20 text-[10.5px] text-sky-300/90 flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Funzionamento Offline:</strong> tutte le funzionalità geometriche (costruzione 3D, proiezioni 2D su PO, PV, PL, sezioni, quotature ed esportazioni PNG/SVG/PDF) vengono elaborate interamente in locale sul tuo processore.
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between">
          <span className="text-[10px] text-slate-400">
            MongeLab · Web CAD PWA
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
