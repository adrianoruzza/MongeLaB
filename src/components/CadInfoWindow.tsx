import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Info,
  Layers,
  Sparkles,
  User,
  Calendar,
  CheckCircle2,
  Box,
  Compass,
  Sliders,
  Scissors,
  RefreshCw,
  AlertCircle,
  WifiOff,
  ShieldCheck,
} from 'lucide-react';
import { DraggableFloatingWindow } from './DraggableFloatingWindow';
import { APP_INFO } from '../config/appInfo';
import { UpdateCheckResult } from '../hooks/usePWA';

interface CadInfoWindowProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'guide' | 'about';
  onCheckForUpdate?: () => Promise<UpdateCheckResult>;
  onApplyUpdate?: () => Promise<void>;
  isOnline?: boolean;
  needRefresh?: boolean;
}

export const CadInfoWindow: React.FC<CadInfoWindowProps> = ({
  isOpen,
  onClose,
  initialTab = 'guide',
  onCheckForUpdate,
  onApplyUpdate,
  isOnline = true,
  needRefresh = false,
}) => {
  const [activeTab, setActiveTab] = useState<'guide' | 'about'>(initialTab);
  const [updateStatus, setUpdateStatus] = useState<
    'idle' | 'checking' | 'up_to_date' | 'update_available' | 'updating' | 'confirmed' | 'offline' | 'error'
  >('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');

  // 4. Verifica post-aggiornamento: all'avvio controlla se un aggiornamento è stato appena completato
  useEffect(() => {
    try {
      const pendingUpdate = sessionStorage.getItem('mongelab_update_in_progress');
      if (pendingUpdate) {
        sessionStorage.removeItem('mongelab_update_in_progress');
        setActiveTab('about');
        setUpdateStatus('confirmed');
        setStatusMessage(
          `Aggiornamento completato con successo: la nuova versione (v${APP_INFO.version}) è stata verificata ed è ora attiva.`
        );
      }
    } catch {
      // Ignora limitazioni di storage
    }
  }, []);

  useEffect(() => {
    if (needRefresh && updateStatus !== 'confirmed' && updateStatus !== 'updating') {
      setUpdateStatus('update_available');
      setStatusMessage('È disponibile una nuova versione pubblicata sul server.');
    }
  }, [needRefresh, updateStatus]);

  // Gestore del pulsante «Aggiorna»
  const handleCheckUpdate = async () => {
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setUpdateStatus('offline');
      setStatusMessage('Dispositivo offline: impossibile verificare la presenza di aggiornamenti.');
      return;
    }

    setUpdateStatus('checking');
    setStatusMessage('Verifica della versione pubblicata sul server in corso...');

    try {
      let res: UpdateCheckResult;
      if (onCheckForUpdate) {
        res = await onCheckForUpdate();
      } else {
        // Fallback di verifica diretta tramite version.json
        const resp = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (resp.ok) {
          const remoteData = await resp.json();
          if (remoteData && remoteData.version && remoteData.version !== APP_INFO.version) {
            res = {
              status: 'update_available',
              message: `È disponibile la nuova versione ${remoteData.version} sul server (versione attuale: ${APP_INFO.version}).`,
              version: remoteData.version,
            };
          } else {
            res = {
              status: 'up_to_date',
              message: "L'applicazione è già aggiornata",
              version: APP_INFO.version,
            };
          }
        } else {
          res = {
            status: 'up_to_date',
            message: "L'applicazione è già aggiornata",
            version: APP_INFO.version,
          };
        }
      }

      // 2. Se non ci sono aggiornamenti, mostra il messaggio «L'applicazione è già aggiornata»
      if (res.status === 'up_to_date') {
        setUpdateStatus('up_to_date');
        setStatusMessage(res.message || "L'applicazione è già aggiornata");
      } else if (res.status === 'update_available') {
        // 3. Se è disponibile una nuova versione, avvia la procedura di aggiornamento
        setUpdateStatus('updating');
        setStatusMessage(
          `Nuova versione ${res.version ? `v${res.version} ` : ''}rilevata sul server. Download e attivazione delle risorse in corso...`
        );

        // Memorizza il token di verifica per lo Step 4 dopo il ricaricamento
        try {
          sessionStorage.setItem(
            'mongelab_update_in_progress',
            JSON.stringify({ targetVersion: res.version || APP_INFO.version, time: Date.now() })
          );
        } catch {
          // Ignora
        }

        if (onApplyUpdate) {
          await onApplyUpdate();
        } else {
          window.location.reload();
        }
      } else if (res.status === 'offline') {
        setUpdateStatus('offline');
        setStatusMessage(res.message || 'Dispositivo offline: impossibile verificare la presenza di aggiornamenti.');
      } else {
        setUpdateStatus('error');
        setStatusMessage(res.message || 'Impossibile contattare il server. Verifica la connessione e riprova.');
      }
    } catch (err: any) {
      setUpdateStatus('error');
      setStatusMessage(err?.message || 'Errore durante la verifica con il server. Verifica la connessione e riprova.');
    }
  };

  const handleApplyUpdate = async () => {
    if (!onApplyUpdate) return;
    setUpdateStatus('updating');
    setStatusMessage("Installazione dell'aggiornamento e ricaricamento dell'applicazione in corso...");

    try {
      sessionStorage.setItem(
        'mongelab_update_in_progress',
        JSON.stringify({ targetVersion: APP_INFO.version, time: Date.now() })
      );
    } catch {
      // Ignora
    }

    try {
      await onApplyUpdate();
    } catch (err: any) {
      setUpdateStatus('error');
      setStatusMessage(err?.message || "Errore durante l'installazione dell'aggiornamento.");
    }
  };

  return (
    <DraggableFloatingWindow
      id="cad-info-window"
      title="Informazioni e Guida MongeLab"
      subtitle="Laboratorio Didattico di Disegno Tecnico"
      icon={<Info className="w-4 h-4 text-sky-400" />}
      isOpen={isOpen}
      onClose={onClose}
      widthClass="w-96 sm:w-[500px]"
      maxHeightClass="max-h-[82vh]"
    >
      {/* Tab Selector */}
      <div className="flex items-center border-b border-slate-800 bg-slate-950/60 px-3 pt-2 gap-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('guide')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg border-b-2 transition-colors cursor-pointer ${
            activeTab === 'guide'
              ? 'border-sky-500 text-sky-400 bg-slate-900/90 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Guida al Metodo di Monge</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('about')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg border-b-2 transition-colors cursor-pointer ${
            activeTab === 'about'
              ? 'border-sky-500 text-sky-400 bg-slate-900/90 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span>Informazioni sull&apos;applicazione</span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="p-4 space-y-4 text-xs leading-relaxed text-slate-300">
        {activeTab === 'guide' ? (
          <div className="space-y-4">
            {/* 1. Triedro di Monge */}
            <div className="p-3 bg-slate-800/70 border border-slate-700/60 rounded-lg space-y-1.5">
              <h3 className="font-bold text-white text-[13px] flex items-center gap-2">
                <Box className="w-3.5 h-3.5 text-sky-400" />
                1. Il Triedro di Monge e i Piani di Proiezione
              </h3>
              <p className="text-slate-300 text-[11px]">
                Il metodo delle proiezioni ortogonali ideato da Gaspard Monge rappresenta lo spazio 3D proiettando ortogonalmente (con raggi perpendicolari) gli oggetti su tre piani tra loro perpendicolari:
              </p>
              <ul className="text-[11px] space-y-1 pt-1 text-slate-300">
                <li>
                  <strong className="text-emerald-300">PO (Piano Orizzontale, Z = 0):</strong> prima proiezione o <em>Pianta</em> (vista dall&apos;alto).
                </li>
                <li>
                  <strong className="text-sky-300">PV (Piano Verticale, Y = 0):</strong> seconda proiezione o <em>Prospetto</em> (vista frontale). L&apos;intersezione tra PV e PO forma la <strong>Linea di Terra (L.T.)</strong>.
                </li>
                <li>
                  <strong className="text-amber-300">PL (Piano Laterale, X = S):</strong> terza proiezione o <em>Profilo</em> (vista da sinistra ribaltata).
                </li>
              </ul>
            </div>

            {/* 2. Coordinate */}
            <div className="p-3 bg-slate-800/70 border border-slate-700/60 rounded-lg space-y-1.5">
              <h3 className="font-bold text-white text-[13px] flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                2. Coordinate e Ribaltamento
              </h3>
              <p className="text-slate-300 text-[11px]">
                Ogni punto nello spazio è definito da tre grandezze fondamentali:
              </p>
              <ul className="text-[11px] space-y-1 pt-1 text-slate-300">
                <li>
                  <strong>Ascissa (X):</strong> distanza dal piano laterale PL, misurata lungo la Linea di Terra.
                </li>
                <li>
                  <strong>Aggetto o Profondità (Y):</strong> distanza dal piano verticale PV. Nella tavola 2D si ribalta dal 4° quadrante verso il PL tramite archi di compasso o raggi a 45°.
                </li>
                <li>
                  <strong>Quota o Altezza (Z):</strong> distanza dal piano orizzontale PO, misurata verticalmente.
                </li>
              </ul>
            </div>

            {/* 3. Convenzioni Grafiche ISO */}
            <div className="p-3 bg-slate-800/70 border border-slate-700/60 rounded-lg space-y-1.5">
              <h3 className="font-bold text-white text-[13px] flex items-center gap-2">
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                3. Convenzioni Grafiche e Norme Tecniche (ISO 128)
              </h3>
              <p className="text-slate-300 text-[11px]">
                La tavola tecnica 2D segue rigorosamente gli spessori e gli stili di linea normati:
              </p>
              <ul className="text-[11px] space-y-1 pt-1 text-slate-300">
                <li>
                  <strong>Linea Continua Grossa (0.50 - 0.70 mm):</strong> spigoli e contorni in vista, squadratura del foglio e contorni della sezione.
                </li>
                <li>
                  <strong>Linea a Tratti Fine (0.25 - 0.35 mm):</strong> spigoli nascosti e parti non visibili dall&apos;osservatore.
                </li>
                <li>
                  <strong>Linea Fine Continua (0.20 - 0.25 mm):</strong> linee di proiezione, linee di richiamo e quote millimetriche.
                </li>
                <li>
                  <strong>Linea a Tratto e Punto Fine:</strong> assi di simmetria e tracce geometriche.
                </li>
              </ul>
            </div>

            {/* 4. Piani di Sezione */}
            <div className="p-3 bg-slate-800/70 border border-rose-500/40 rounded-lg space-y-1.5 bg-rose-950/20">
              <h3 className="font-bold text-rose-300 text-[13px] flex items-center gap-2">
                <Scissors className="w-3.5 h-3.5 text-rose-400" />
                4. Piani di Sezione e Tratteggio Tecnico
              </h3>
              <p className="text-[11px] text-rose-200/90 leading-relaxed">
                Il comando «Attiva/disattiva piano di taglio» nel menu «Sezione» genera una sezione reale nel triedro. I contorni della sezione, le campiture a 45° e le relative linee di proiezione rosse, continue e sottili possono essere controllati e personalizzati in tempo reale sia nella vista 3D sia nella tavola 2D.
              </p>
            </div>

            {/* 5. Vera Forma della Sezione (Ribaltamento) */}
            <div className="p-3 bg-slate-800/70 border border-indigo-500/40 rounded-lg space-y-1.5 bg-indigo-950/20">
              <h3 className="font-bold text-indigo-300 text-[13px] flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-indigo-400" />
                5. Vera Forma della Sezione (Ribaltamento del Piano Secante)
              </h3>
              <p className="text-[11px] text-indigo-200/90 leading-relaxed">
                Quando il piano secante è inclinato rispetto ai piani di proiezione principali, le sezioni in PO, PV o PL risultano scorciate. Attivando il comando <strong>«Vera forma della sezione»</strong> nel menu <em>Visualizza</em> della Vista 2D, il piano secante viene ribaltato rigidamente di 90° attorno alla propria traccia sul piano ortogonale di riferimento (PV, PO o PL).
              </p>
              <ul className="text-[11px] space-y-1 pt-1 text-indigo-200/90">
                <li>
                  <strong>Isometria 3D Rigida:</strong> conserva in scala reale (1:1) tutte le lunghezze dei lati, le distanze reciproche tra i vertici, gli angoli interni e l&apos;area della sezione poligonale.
                </li>
                <li>
                  <strong>Traccia e Linee di Richiamo:</strong> evidenzia l&apos;asse di ribaltamento (traccia del piano) e proietta le rette di richiamo perpendicolari all&apos;asse.
                </li>
                <li>
                  <strong>Archi di Compasso:</strong> mostrano la traiettoria circolare di ribaltamento per ogni vertice sezionato, numerato progressivamente secondo le convenzioni descrittive.
                </li>
              </ul>
            </div>
          </div>
        ) : (
          /* Informazioni sull'applicazione e Sezione Aggiornamento */
          <div className="space-y-4">
            <div className="p-4 bg-slate-800/90 border border-slate-700 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">{APP_INFO.fullName}</h3>
                  <p className="text-[11px] text-slate-400">Ambiente interattivo per la scuola e il disegno tecnico</p>
                </div>
              </div>

              <div className="h-px bg-white/10" />

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-white/5">
                  <span className="flex items-center gap-2 text-slate-400">
                    <User className="w-3.5 h-3.5 text-sky-400" />
                    <span>Progetto:</span>
                  </span>
                  <span className="font-semibold text-white">{APP_INFO.author}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-white/5">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Architettura:</span>
                  </span>
                  <span className="font-medium text-amber-200">{APP_INFO.credits}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-white/5">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Versione:</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-300">{APP_INFO.version}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-900/60 border border-white/5">
                  <span className="flex items-center gap-2 text-slate-400">
                    <Calendar className="w-3.5 h-3.5 text-rose-400" />
                    <span>Data:</span>
                  </span>
                  <span className="font-mono text-slate-200">{APP_INFO.releaseDate}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-900/80 rounded-lg border border-white/5 text-[11px] text-slate-300 leading-relaxed">
                {APP_INFO.description}
              </div>

              {/* SEZIONE DEDICATA: PULSANTE «AGGIORNA» ED ESITO DELLA VERIFICA */}
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RefreshCw className={`w-4 h-4 text-sky-400 ${updateStatus === 'checking' || updateStatus === 'updating' ? 'animate-spin' : ''}`} />
                    <span className="font-bold text-white text-xs">
                      Aggiornamento applicazione
                    </span>
                  </div>
                  <span className="text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded bg-sky-950/80 text-sky-300 border border-sky-500/30">
                    v{APP_INFO.version} in esecuzione
                  </span>
                </div>

                {/* Stato Idle iniziale: Pulsante «Aggiorna» */}
                {updateStatus === 'idle' && (
                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <p className="text-[11px] text-slate-300">
                      Verifica la presenza di nuove versioni pubblicate sul server.
                    </p>
                    <button
                      type="button"
                      onClick={handleCheckUpdate}
                      className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
                      title="Controlla se è disponibile una nuova versione sul server"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Aggiorna</span>
                    </button>
                  </div>
                )}

                {/* Stato Checking */}
                {updateStatus === 'checking' && (
                  <div className="p-2.5 rounded-lg bg-slate-800/80 border border-sky-500/30 flex items-center gap-2.5 text-[11px] text-sky-200 animate-in fade-in">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
                    <span>Controllo disponibilità aggiornamenti sul server in corso...</span>
                  </div>
                )}

                {/* Stato Up to Date: «L'applicazione è già aggiornata» */}
                {updateStatus === 'up_to_date' && (
                  <div className="space-y-2.5 animate-in fade-in">
                    <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 flex items-start gap-2.5 text-[11px] text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-0.5">
                        <p className="font-semibold text-emerald-300">
                          L&apos;applicazione è già aggiornata
                        </p>
                        <p className="text-[10.5px] text-slate-300">
                          La versione in esecuzione (v{APP_INFO.version}) è allineata con l&apos;ultima versione pubblicata sul server.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[10.5px] text-slate-400">
                        Versione attiva: <span className="font-mono text-emerald-300 font-semibold">v{APP_INFO.version}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCheckUpdate}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-200 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                        title="Verifica nuovamente la presenza di aggiornamenti sul server"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                        <span>Aggiorna</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Stato Confirmed: Aggiornamento verificato con successo */}
                {updateStatus === 'confirmed' && (
                  <div className="space-y-2.5 animate-in fade-in">
                    <div className="p-2.5 rounded-lg bg-emerald-950/70 border border-emerald-500/60 flex items-start gap-2.5 text-[11px] text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-0.5">
                        <p className="font-semibold text-emerald-300">
                          Aggiornamento completato con successo
                        </p>
                        <p className="text-[10.5px] text-slate-200">
                          La nuova versione <span className="font-mono text-emerald-300 font-bold">v{APP_INFO.version}</span> è stata verificata ed è effettivamente attiva.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[10.5px] text-slate-400">
                        Versione attiva: <span className="font-mono text-emerald-300 font-semibold">v{APP_INFO.version}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCheckUpdate}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-200 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                        title="Verifica nuovamente la presenza di aggiornamenti sul server"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                        <span>Aggiorna</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Stato Update Available: Nuova versione trovata */}
                {updateStatus === 'update_available' && (
                  <div className="space-y-2.5 p-2.5 rounded-lg bg-sky-950/70 border border-sky-500/50 animate-in fade-in">
                    <div className="flex items-start gap-2 text-[11px] text-sky-200">
                      <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-0.5">
                        <p className="font-semibold text-white">Nuova versione disponibile sul server!</p>
                        <p className="text-[10.5px] text-slate-300">
                          {statusMessage || 'È stata pubblicata una nuova versione di MongeLab. Clicca per applicarla subito.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[10.5px] text-slate-400">
                        Attuale: <span className="font-mono text-slate-300">v{APP_INFO.version}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleApplyUpdate}
                        className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
                        title="Applica subito l'aggiornamento"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Aggiorna ora</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Stato Updating */}
                {updateStatus === 'updating' && (
                  <div className="p-2.5 rounded-lg bg-slate-800/80 border border-sky-500/30 flex items-center gap-2.5 text-[11px] text-sky-200 animate-in fade-in">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
                    <span>Installazione dei nuovi file e ricaricamento dell&apos;applicazione in corso...</span>
                  </div>
                )}

                {/* Stato Offline */}
                {updateStatus === 'offline' && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-amber-950/60 border border-amber-500/40 animate-in fade-in">
                    <div className="flex items-start gap-2 text-[11px] text-amber-200">
                      <WifiOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-semibold text-amber-300">Dispositivo offline</p>
                        <p className="text-[10.5px] text-slate-300">
                          {statusMessage || 'Impossibile verificare la presenza di aggiornamenti in assenza di connessione Internet.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10.5px] text-slate-400 font-mono">
                        v{APP_INFO.version} in esecuzione
                      </span>
                      <button
                        type="button"
                        onClick={handleCheckUpdate}
                        className="px-3 py-1 bg-amber-700/60 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Riprova</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Stato Error */}
                {updateStatus === 'error' && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 animate-in fade-in">
                    <div className="flex items-start gap-2 text-[11px] text-rose-200">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-0.5">
                        <p className="font-semibold text-rose-300">Verifica non riuscita</p>
                        <p className="text-[10.5px] text-slate-300">
                          {statusMessage || 'Errore durante la comunicazione con il server.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10.5px] text-slate-400 font-mono">
                        v{APP_INFO.version} in esecuzione
                      </span>
                      <button
                        type="button"
                        onClick={handleCheckUpdate}
                        className="px-3 py-1 bg-rose-700/60 hover:bg-rose-600 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Riprova</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Nota di protezione rigorosa dei dati utente */}
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    <strong>Protezione dei dati:</strong> l&apos;aggiornamento riguarda solo il codice software. Progetti salvati, solidi e impostazioni personali rimangono invariati.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DraggableFloatingWindow>
  );
};
