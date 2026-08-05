import React from 'react';

interface AgriLogoSymbolProps {
  className?: string;
  size?: number | string;
  color?: string;
}

export const AgriLogoSymbol: React.FC<AgriLogoSymbolProps> = ({ 
  className = "w-7 h-7", 
  size,
  color
}) => {
  return (
    <svg 
      viewBox="0 0 120 120" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg" 
      className={className}
      width={size}
      height={size}
      style={color ? { color } : undefined}
    >
      {/* Outer concentric arch */}
      <path 
        d="M 18 60 C 18 36.8 36.8 18 60 18 C 83.2 18 102 36.8 102 60" 
        stroke="currentColor" 
        strokeWidth="7" 
        strokeLinecap="round"
      />
      
      {/* Inner concentric arch */}
      <path 
        d="M 32 60 C 32 44.5 44.5 32 60 32 C 75.5 32 88 44.5 88 60" 
        stroke="currentColor" 
        strokeWidth="7" 
        strokeLinecap="round"
      />

      {/* Center Sprout / Leaves */}
      {/* Center Leaf */}
      <path 
        d="M 60 38 C 53 46 53 53 60 58 C 67 53 67 46 60 38 Z" 
        fill="currentColor"
      />
      {/* Left Leaf */}
      <path 
        d="M 52 48 C 43 47 41 53 47 57 C 53 57 55 52 52 48 Z" 
        fill="currentColor"
      />
      {/* Right Leaf */}
      <path 
        d="M 68 48 C 77 47 79 53 73 57 C 67 57 65 52 68 48 Z" 
        fill="currentColor"
      />

      {/* Field Furrows / Agriculture Waves at bottom */}
      {/* Row 1 - Top Left & Right */}
      <path 
        d="M 15 67 C 32 64 48 68 58 74" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />
      <path 
        d="M 105 67 C 88 64 72 68 62 74" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />

      {/* Row 2 - Mid Left & Right */}
      <path 
        d="M 21 80 C 35 77 48 80 58 86" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />
      <path 
        d="M 99 80 C 85 77 72 80 62 86" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />

      {/* Row 3 - Bottom Left & Right */}
      <path 
        d="M 30 92 C 40 90 50 92 58 96" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />
      <path 
        d="M 90 92 C 80 90 70 92 62 96" 
        stroke="currentColor" 
        strokeWidth="6" 
        strokeLinecap="round"
      />
    </svg>
  );
};
