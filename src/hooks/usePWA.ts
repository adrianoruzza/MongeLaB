import { useEffect, useState, useCallback } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP_INFO } from '../config/appInfo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type UpdateCheckResult =
  | { status: 'up_to_date'; message: string; version: string }
  | { status: 'update_available'; message: string; version?: string }
  | { status: 'offline'; message: string }
  | { status: 'error'; message: string };

export function usePWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);

  // Service Worker Registration & Update Handling via VitePWA
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (r) {
        setSwRegistration(r);
        // Controlla periodicamente gli aggiornamenti ogni ora
        setInterval(() => {
          r.update().catch(() => {});
        }, 60 * 60 * 1000);
      }
    },
    onRegisterError(error) {
      console.warn('PWA Service Worker registration error:', error);
    },
  });

  useEffect(() => {
    // Rileva se l'applicazione è già aperta in modalità standalone (PWA installata)
    const checkStandalone = () => {
      const isStandaloneMedia = window.matchMedia('(display-mode: standalone)').matches;
      const isIOSStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      const isDocumentReferrer = document.referrer.includes('android-app://');
      return isStandaloneMedia || isIOSStandalone || isDocumentReferrer;
    };

    setIsInstalled(checkStandalone());

    // Rileva dispositivi iOS / iPadOS
    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);

    // Gestione connettività online/offline
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Evento nativo del browser prima dell'installazione
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Funzione di installazione PWA ufficiale
  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
          return 'accepted';
        }
        return 'dismissed';
      } catch (err) {
        console.warn('Prompt install error:', err);
        return 'manual';
      }
    }
    return 'manual';
  }, [deferredPrompt]);

  // Controllo analitico e reale degli aggiornamenti pubblicati sul server
  const checkForUpdate = useCallback(async (): Promise<UpdateCheckResult> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        status: 'offline',
        message: 'Dispositivo offline: impossibile verificare la presenza di aggiornamenti.',
      };
    }

    try {
      // 1. Controlla se una nuova versione è già pronta e in attesa
      if (needRefresh) {
        return {
          status: 'update_available',
          message: 'È disponibile una nuova versione pubblicata sul server.',
        };
      }

      // 2. Chiedi al Service Worker di interrogare il server per nuovi manifest / script
      let swWaitingOrInstalling = false;
      if (swRegistration) {
        try {
          await swRegistration.update();
          if (swRegistration.waiting || swRegistration.installing) {
            swWaitingOrInstalling = true;
          }
        } catch (e) {
          console.warn('swRegistration.update error:', e);
        }
      } else if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
            if (reg.waiting || reg.installing) {
              swWaitingOrInstalling = true;
            }
          }
        } catch (e) {
          console.warn('navigator.serviceWorker.getRegistration error:', e);
        }
      }

      if (swWaitingOrInstalling || needRefresh) {
        return {
          status: 'update_available',
          message: 'È disponibile una nuova versione pubblicata sul server.',
        };
      }

      // 3. Verifica diretta sul server tramite file version.json con anti-cache
      const baseUrl = import.meta.env.BASE_URL;
      try {
        const resp = await fetch(`${baseUrl}version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (resp.ok) {
          const remoteData = await resp.json();
          if (remoteData && remoteData.version && remoteData.version !== APP_INFO.version) {
            return {
              status: 'update_available',
              message: `È disponibile la nuova versione ${remoteData.version} sul server (versione attuale: ${APP_INFO.version}).`,
              version: remoteData.version,
            };
          }
        }
      } catch {
        // Se version.json fallisce per rete, verifica connessione generale
        const ping = await fetch(`${baseUrl}?t=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
        if (!ping.ok) {
          return {
            status: 'error',
            message: 'Impossibile contattare il server. Verifica la connessione e riprova.',
          };
        }
      }

      // 4. Se tutto è allineato e nessun aggiornamento è presente:
      return {
        status: 'up_to_date',
        message: "L'applicazione è già aggiornata",
        version: APP_INFO.version,
      };
    } catch (err: any) {
      return {
        status: 'error',
        message: `Errore durante la verifica degli aggiornamenti: ${err?.message || 'controlla la connessione'}.`,
      };
    }
  }, [needRefresh, swRegistration]);

  // Esegue l'aggiornamento reale mantenendo intatti tutti i dati utente
  const applyUpdate = useCallback(async (): Promise<void> => {
    try {
      await updateServiceWorker(true);
    } catch (err) {
      console.warn('updateServiceWorker error:', err);
      // Fallback: ricarica la pagina forzando il bypass della cache
      window.location.reload();
    }
  }, [updateServiceWorker]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isOnline,
    promptInstall,
    needRefresh,
    setNeedRefresh,
    updateServiceWorker,
    checkForUpdate,
    applyUpdate,
  };
}
