import React from 'react';

interface DanantaraLogoProps {
  className?: string;
  size?: number;
  showBackground?: boolean;
}

export const DanantaraLogo: React.FC<DanantaraLogoProps> = ({ 
  className = '', 
  size = 40,
  showBackground = true
}) => {
  return (
    <div 
      className={`flex items-center justify-center shrink-0 ${
        showBackground 
          ? 'bg-[#1E293B] p-2 rounded-xl border border-slate-700/60 shadow-xs' 
          : ''
      }`}
    >
      <svg 
        width={size} 
        height={size} 
        viewBox="0 0 1000 1000" 
        fill="none" 
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        referrerPolicy="no-referrer"
      >
        {/* Outer stylized D block (Black background of the logo) */}
        <path 
          d="M 500,40 C 720,40 920,200 920,480 C 920,740 720,900 500,900 C 320,900 180,800 60,620 L 60,340 C 180,160 320,40 500,40 Z" 
          fill="#000000" 
        />
        
        {/* Red wing swoop (Eagle's crown) */}
        <path 
          d="M 60,420 C 180,310 520,260 820,420 C 650,445 280,550 210,550 C 140,550 90,490 60,420 Z" 
          fill="#FF0000" 
        />
        
        {/* White wing swoop (Eagle's chest) */}
        <path 
          d="M 210,565 C 280,565 650,450 905,515 C 880,580 480,780 480,780 C 480,780 280,670 210,565 Z" 
          fill="#FFFFFF" 
        />
      </svg>
    </div>
  );
};
