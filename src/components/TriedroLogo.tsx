import React from 'react';

interface TriedroLogoProps {
  className?: string;
  size?: number;
}

/**
 * Icona ufficiale dell'applicazione MongeLab (dal file grafico fornito),
 * mantenuta con proporzioni originali tramite object-contain.
 */
export const TriedroLogo: React.FC<TriedroLogoProps> = ({
  className = 'w-6 h-6',
  size = 28,
}) => {
  return (
    <img
      src={`${import.meta.env.BASE_URL}app-icon-v4.png`}
      alt="MongeLab"
      width={size}
      height={size}
      draggable={false}
      className={`${className} object-contain select-none block`}
    />
  );
};
