import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * 1. Lettere dei vertici: lettera maiuscola «A»
 */
export const LetterAIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M 5 19 L 12 4 L 19 19" />
    <path d="M 7.5 14 H 16.5" />
  </svg>
);

/**
 * 2. Linee nascoste: linea composta da segmenti tratteggiati ben distinti
 */
export const HiddenLinesIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {/* Linea tratteggiata orizzontale con tratti regolari visibili */}
    <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="3.2 2.8" />
  </svg>
);

/**
 * 3. Linee di costruzione: linea sottile, leggera e continua (linee di proiezione e richiamo)
 */
export const ConstructionLinesIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    aria-hidden="true"
  >
    {/* Linea principale di costruzione sottile e leggera */}
    <line x1="2" y1="12" x2="22" y2="12" strokeWidth="1.2" strokeOpacity="0.9" />
    {/* Linea di richiamo ausiliaria sottile parallela */}
    <line x1="2" y1="7" x2="22" y2="7" strokeWidth="0.9" strokeOpacity="0.45" />
    <line x1="2" y1="17" x2="22" y2="17" strokeWidth="0.9" strokeOpacity="0.45" />
  </svg>
);

/**
 * 4. Assi di simmetria: linea con tratto-punto (lungo-punto-lungo), chiaramente distinguibile dalla linea nascosta
 */
export const SymmetryAxisIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {/* Tratto lungo iniziale */}
    <line x1="2.5" y1="12" x2="9.5" y2="12" strokeWidth="1.8" />
    {/* Punto mediano centrale */}
    <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
    {/* Tratto lungo finale */}
    <line x1="14.5" y1="12" x2="21.5" y2="12" strokeWidth="1.8" />
    {/* Piccolo marcatore verticale di centro */}
    <line x1="12" y1="8" x2="12" y2="9.5" strokeWidth="1.4" strokeOpacity="0.5" />
    <line x1="12" y1="14.5" x2="12" y2="16" strokeWidth="1.4" strokeOpacity="0.5" />
  </svg>
);

/**
 * 5. Arco di compasso: rappresentato con due archi paralleli concentrici per ribaltamento col compasso
 */
export const CompassArcsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {/* Due archi paralleli concentrici (raggio 9 e raggio 16 con centro comune a (3, 21)) */}
    <path d="M 3 12 A 9 9 0 0 1 12 21" />
    <path d="M 3 5 A 16 16 0 0 1 19 21" />
  </svg>
);

/**
 * 6. Retta a 45°: una retta inclinata a 45° con riferimenti ortogonali del ribaltamento
 */
export const Line45Icon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {/* Squadratura / assi cartesiani d'angolo */}
    <path d="M 4 5 V 20 H 19" strokeWidth="1.1" strokeOpacity="0.35" />
    {/* Retta a 45° marcata */}
    <line x1="4" y1="20" x2="19" y2="5" strokeWidth="2.2" />
    {/* Piccolo arco indicatore dell'angolo a 45° */}
    <path d="M 9.5 20 A 5.5 5.5 0 0 0 7.8 16.2" strokeWidth="1.1" strokeOpacity="0.75" />
  </svg>
);

/**
 * 7. Mostra quote millimetriche: simbolo tecnico con linee di riferimento e frecce dimensionali contrapposte
 */
export const DimensionsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {/* Linee di richiamo / riferimento laterali */}
    <line x1="3" y1="5" x2="3" y2="19" strokeWidth="1.3" />
    <line x1="21" y1="5" x2="21" y2="19" strokeWidth="1.3" />
    {/* Linea di quota principale */}
    <line x1="3" y1="12" x2="21" y2="12" strokeWidth="1.5" />
    {/* Freccia sinistra */}
    <path d="M 7 9.5 L 3.5 12 L 7 14.5" strokeWidth="1.6" />
    {/* Freccia destra */}
    <path d="M 17 9.5 L 20.5 12 L 17 14.5" strokeWidth="1.6" />
  </svg>
);

/**
 * 8. Mostra cartiglio normato: simbolo stilizzato di riquadro cartiglio in basso a destra della tavola
 */
export const TitleBlockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {/* Squadratura perimetrale del foglio tecnico */}
    <rect x="2.5" y="3.5" width="19" height="17" rx="1.2" strokeWidth="1.2" strokeOpacity="0.45" />
    {/* Riquadro del cartiglio normato posizionato nell'angolo inferiore destro */}
    <rect
      x="10.5"
      y="12.5"
      width="11"
      height="8"
      strokeWidth="1.8"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* Suddivisioni interne del cartiglio (dati studente, scala, data) */}
    <line x1="10.5" y1="16.5" x2="21.5" y2="16.5" strokeWidth="1.1" />
    <line x1="15" y1="12.5" x2="15" y2="20.5" strokeWidth="1.1" />
  </svg>
);
