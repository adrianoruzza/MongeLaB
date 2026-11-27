import React from 'react';
import { SheetVisualStyle } from '../types/geometry';

interface LineColorModeIconProps {
  mode?: SheetVisualStyle | 'face_colors';
  className?: string;
}

/**
 * Icona dedicata alla gestione del colore delle linee e allo stile visuale:
 * Raffigura uno strumento di disegno tecnico (matita di precisione) con punta colorata
 * e una linea continua tracciata alla base, il cui colore rispecchia visivamente la modalità attiva:
 * - 'face_colors': ambra/arancione (#f59e0b)
 * - 'technical_bw': monocromatico bianco/ardesia (#e2e8f0)
 * - 'blueprint': cianografia blu (#38bdf8)
 * - 'standard': verde smeraldo didattico (#10b981)
 */
export const LineColorModeIcon: React.FC<LineColorModeIconProps> = ({
  mode = 'standard',
  className = 'w-3.5 h-3.5',
}) => {
  let indicatorColor = '#10b981';
  if (mode === 'technical_section') {
    indicatorColor = '#f43f5e';
  } else if (mode === 'face_colors') {
    indicatorColor = '#f59e0b';
  } else if (mode === 'technical_bw') {
    indicatorColor = '#e2e8f0';
  } else if (mode === 'blueprint') {
    indicatorColor = '#38bdf8';
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Corpo matita di precisione inclinato a 45° */}
      <path
        d="M 17.5 3 L 21 6.5 L 8.5 19 L 3.5 20.5 L 5 15.5 Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tratto interno del fusto della matita */}
      <line
        x1="7"
        y1="13.5"
        x2="19"
        y2="1.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeOpacity="0.3"
      />
      {/* Punta conica colorata con il colore della modalità attiva */}
      <path
        d="M 3.5 20.5 L 7 19.5 L 4.5 17 Z"
        fill={indicatorColor}
        stroke={indicatorColor}
        strokeWidth="0.8"
      />
      {/* Linea geometrica tracciata sottostante con il colore della modalità attiva */}
      <path
        d="M 2 22.5 L 22 22.5"
        stroke={indicatorColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
};
