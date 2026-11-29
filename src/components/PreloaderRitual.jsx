import React, { useState } from 'react';
import BrandLogo from './BrandLogo';
import { Volume2, Sparkles, Compass } from 'lucide-react';

export default function PreloaderRitual({ onEnter, isReady = true }) {
  const [isFading, setIsFading] = useState(false);

  const handleEnter = () => {
    setIsFading(true);
    setTimeout(() => {
      onEnter();
    }, 900);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080706] transition-opacity duration-1000 ease-out select-none ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundImage: 'radial-gradient(circle at 50% 45%, rgba(30, 24, 18, 0.7) 0%, rgba(8, 7, 6, 0.98) 75%)'
      }}
    >
      {/* Subtle background sacred geometry rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20 overflow-hidden">
        <div className="w-[580px] h-[580px] rounded-full border border-[#D4AF37]/30 animate-spin-slow" />
        <div className="absolute w-[440px] h-[440px] rounded-full border border-dashed border-[#F3E5AB]/25 animate-spin-slow [animation-direction:reverse] [animation-duration:36s]" />
        <div className="absolute w-[320px] h-[320px] rounded-full border border-[#D4AF37]/20" />
      </div>

      {/* Floating dust motes in preloader */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30">
        <div className="absolute top-1/4 left-1/3 w-1 h-1 bg-[#F3E5AB] rounded-full blur-[1px] animate-pulse" />
        <div className="absolute top-2/3 right-1/4 w-1.5 h-1.5 bg-[#D4AF37] rounded-full blur-[1px] animate-pulse [animation-delay:1.2s]" />
        <div className="absolute top-1/2 right-1/3 w-1 h-1 bg-[#AA7C11] rounded-full blur-[1px] animate-pulse [animation-delay:2.1s]" />
      </div>

      {/* Core Emblem & Brand */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-lg">
        {/* Emblem with glow */}
        <div className="relative mb-6 transform hover:scale-105 transition-transform duration-700">
          <div className="absolute -inset-6 bg-[#D4AF37]/15 rounded-full blur-2xl pointer-events-none animate-pulse-slow" />
          <BrandLogo size={160} glow={true} glowIntensity="high" />
        </div>

        {/* Title */}
        <h1 className="font-cinzel text-3xl sm:text-4xl md:text-5xl font-bold tracking-[0.22em] text-[#F3E5AB] mb-2 drop-shadow-[0_2px_15px_rgba(212,175,55,0.4)]">
          ZOLOTAYA ORDA
        </h1>

        {/* Heritage subtitle */}
        <p className="text-xs sm:text-sm uppercase tracking-[0.35em] text-[#D4AF37]/75 font-medium mb-3">
          Independent Music Label · Kazan / Worldwide
        </p>

        {/* Philosophy line */}
        <p className="font-cormorant italic text-lg sm:text-xl text-[#B8AF98] max-w-md leading-relaxed mb-10">
          "Where nomadic myth, organic pulse, and sacred electronica dissolve the boundaries of time."
        </p>

        {/* Enter Button */}
        <button
          onClick={handleEnter}
          disabled={!isReady}
          className="group relative px-9 py-4 rounded-full overflow-hidden transition-all duration-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            background: 'linear-gradient(180deg, rgba(38, 30, 20, 0.8) 0%, rgba(18, 14, 10, 0.95) 100%)',
            border: '1px solid rgba(212, 175, 55, 0.45)',
            boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.8), 0 0 25px rgba(212, 175, 55, 0.25)'
          }}
        >
          {/* Subtle gold sheen on hover */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#F3E5AB]/15 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 ease-out" />

          <div className="relative flex flex-col items-center gap-1">
            <span className="font-cinzel text-sm sm:text-base font-semibold tracking-[0.25em] text-[#FFF5C2] group-hover:text-[#F3E5AB] transition-colors">
              ENTER THE CITADEL
            </span>
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-[#D4AF37]/70">
              <Volume2 className="w-3 h-3 text-[#D4AF37] animate-pulse" />
              <span>Sound Experience · Click to Awaken</span>
            </div>
          </div>
        </button>

        {/* Coordinates stamp */}
        <div className="mt-12 text-[10px] font-mono tracking-widest text-[#D4AF37]/35 uppercase">
          55°47'N 49°06'E · SILK ROAD HERITAGE ARCHIVE
        </div>
      </div>
    </div>
  );
}
