import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripHorizontal, X } from 'lucide-react';

// In-memory cache to preserve the last position for each floating window across openings in the session
const sessionWindowPositions: Record<string, { x: number; y: number }> = {};
let globalTopZIndex = 80;

export interface DraggableFloatingWindowProps {
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultPosition?: { x: number; y: number };
  widthClass?: string;
  maxHeightClass?: string;
  className?: string;
  onFocus?: () => void;
}

export const DraggableFloatingWindow: React.FC<DraggableFloatingWindowProps> = ({
  id,
  title,
  subtitle,
  icon,
  isOpen,
  onClose,
  children,
  headerActions,
  defaultPosition,
  widthClass = 'w-80 sm:w-96',
  maxHeightClass = 'max-h-[calc(100vh-5rem)]',
  className = '',
  onFocus,
}) => {
  const windowRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const [zIndex, setZIndex] = useState<number>(() => ++globalTopZIndex);

  // Calcolo posizione iniziale con salvataggio sessione
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (sessionWindowPositions[id]) {
      return sessionWindowPositions[id];
    }
    if (defaultPosition) {
      return defaultPosition;
    }
    if (typeof window !== 'undefined') {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const targetW = Math.min(380, w - 32);
      return {
        x: Math.max(16, w - targetW - 24),
        y: Math.max(50, Math.min(80, h * 0.1)),
      };
    }
    return { x: 40, y: 60 };
  });

  const positionRef = useRef<{ x: number; y: number }>(position);
  positionRef.current = position;

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);

  const bringToFront = useCallback(() => {
    globalTopZIndex += 1;
    setZIndex(globalTopZIndex);
    onFocus?.();
  }, [onFocus]);

  // Mantieni la finestra all'interno dei limiti visibili dello schermo (viewport clamping)
  const clampPosition = useCallback((x: number, y: number): { x: number; y: number } => {
    if (typeof window === 'undefined') return { x, y };
    const winEl = windowRef.current;
    const width = winEl ? winEl.offsetWidth : 360;
    const height = winEl ? winEl.offsetHeight : 300;

    const minX = 8;
    const maxX = Math.max(minX, window.innerWidth - width - 8);
    const minY = 38; // sotto la barra menu superiore (38px)
    const maxY = Math.max(minY, window.innerHeight - height - 8);

    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }, []);

  // Quando la finestra si apre, portala in primo piano e assicurati che sia nei limiti
  useEffect(() => {
    if (isOpen) {
      bringToFront();
      const current = sessionWindowPositions[id] ?? positionRef.current;
      const clamped = clampPosition(current.x, current.y);
      setPosition(clamped);
      sessionWindowPositions[id] = clamped;
    }
  }, [isOpen, id, bringToFront, clampPosition]);

  // Riposiziona se la finestra del browser viene ridimensionata
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      const current = positionRef.current;
      const clamped = clampPosition(current.x, current.y);
      setPosition(clamped);
      sessionWindowPositions[id] = clamped;
      if (windowRef.current) {
        windowRef.current.style.left = `${clamped.x}px`;
        windowRef.current.style.top = `${clamped.y}px`;
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen, clampPosition, id]);

  // Pulizia globale se il componente viene smontato mentre è in corso un drag
  useEffect(() => {
    return () => {
      isDraggingRef.current = false;
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Inizia il drag solo con il pulsante sinistro primario (button === 0)
    if (e.button !== 0) return;

    // Non iniziare il drag se l'utente ha cliccato su controlli interattivi interni
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('select') ||
      target.closest('[data-no-drag]')
    ) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    bringToFront();

    // Rileva la posizione iniziale effettiva dal DOM o dallo stato
    const winEl = windowRef.current;
    let initialX = positionRef.current.x;
    let initialY = positionRef.current.y;
    if (winEl) {
      const rect = winEl.getBoundingClientRect();
      initialX = rect.left;
      initialY = rect.top;
    }

    const startPointerX = e.clientX;
    const startPointerY = e.clientY;
    let currentClamped = { x: initialX, y: initialY };

    isDraggingRef.current = true;
    setIsDragging(true);

    const onPointerMove = (ev: PointerEvent) => {
      if (!isDraggingRef.current) return;
      ev.preventDefault();

      const dx = ev.clientX - startPointerX;
      const dy = ev.clientY - startPointerY;
      const targetX = initialX + dx;
      const targetY = initialY + dy;

      currentClamped = clampPosition(targetX, targetY);

      // Aggiornamento DOM diretto per trascinamento a 60 FPS fluido e privo di latenze
      if (windowRef.current) {
        windowRef.current.style.left = `${currentClamped.x}px`;
        windowRef.current.style.top = `${currentClamped.y}px`;
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!isDraggingRef.current) return;
      ev.preventDefault();
      isDraggingRef.current = false;
      setIsDragging(false);

      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      // Sincronizza lo stato React e salva la posizione nella sessione
      setPosition(currentClamped);
      sessionWindowPositions[id] = currentClamped;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  if (!isOpen) return null;

  const content = (
    <div
      ref={windowRef}
      onPointerDown={bringToFront}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex,
      }}
      className={`bg-slate-900/95 border border-slate-700/80 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-200 backdrop-blur-md select-none ring-1 ring-white/10 ${widthClass} ${maxHeightClass} ${className}`}
      role="region"
      aria-label={typeof title === 'string' ? title : id}
    >
      {/* Intestazione trascinabile con feedback visivo grab/grabbing */}
      <div
        ref={headerRef}
        onPointerDown={handlePointerDown}
        style={{ touchAction: 'none' }}
        className={`flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800 bg-slate-900/95 shrink-0 select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        } hover:bg-slate-850 transition-colors`}
        title="Trascina l'intestazione per spostare la finestra"
      >
        <div className="flex items-center gap-2 min-w-0 pr-2 flex-1">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-400 opacity-70 shrink-0" />
          {icon && (
            <div className="shrink-0 text-slate-300">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-semibold text-white tracking-wide truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] text-slate-400 truncate leading-tight">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Azioni e pulsante chiusura (esenti dal drag) */}
        <div className="flex items-center gap-1.5 shrink-0" data-no-drag>
          {headerActions}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
            title="Chiudi finestra"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Contenuto scorrevole interno (controlli, inputs, sliders perfettamente interattivi) */}
      <div className="flex-1 overflow-y-auto select-auto" data-no-drag>
        {children}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }

  return content;
};
