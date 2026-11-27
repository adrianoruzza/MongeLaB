import React from 'react';

interface AuthorSignatureProps {
  className?: string;
  isDark?: boolean;
  bottomOffset?: number | string;
  rightOffset?: number | string;
}

/**
 * Marchio discreto dell'applicazione MongeLab CAD.
 * Posizionato in modo sobrio con offset dinamico per non sovrapporsi
 * alle barre degli strumenti, ai controlli delle animazioni o ai pannelli CAD.
 */
export const AuthorSignature: React.FC<AuthorSignatureProps> = ({
  className = '',
  isDark = false,
  bottomOffset = '14px',
  rightOffset = '16px',
}) => {
  return (
    <div
      className={`absolute z-20 pointer-events-none select-none flex items-center transition-all duration-300 ease-out ${
        isDark ? 'text-slate-400/80' : 'text-slate-500/85'
      } ${className}`}
      style={{
        bottom: bottomOffset,
        right: rightOffset,
      }}
      aria-label="MongeLab CAD"
    >
      <span className="text-[11px] font-medium tracking-tight font-sans select-none">
        MongeLab CAD
      </span>
    </div>
  );
};
