import React from 'react';
import BrandLogo from './BrandLogo';
import { Volume2, VolumeX, Sun, Moon, Send } from 'lucide-react';

export default function Header({
  isNight,
  onToggleNight,
  isAmbientActive,
  onToggleAmbient,
  onOpenModal
}) {
  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-5 sm:px-8 py-5 pointer-events-none select-none">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Left: Brand Identity floating cleanly over sky */}
        <div
          onClick={() => onOpenModal('citadel')}
          className="flex items-center gap-3.5 pointer-events-auto cursor-pointer group"
        >
          <BrandLogo
            size={38}
            glow={true}
            className="group-hover:scale-105 transition-transform duration-300"
          />
          <div className="flex flex-col">
            <span className="font-cinzel text-base sm:text-lg font-bold tracking-[0.24em] text-[#FFF5C2] drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
              ZOLOTAYA ORDA
            </span>
            <span className="text-[9px] font-mono tracking-[0.3em] text-[#D4AF37]/80 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
              Kazan · Silk Road Soundscapes
            </span>
          </div>
        </div>

        {/* Right: Three Minimalist Contour Buttons in Unified Luxury Style */}
        <div className="flex items-center gap-2 sm:gap-3 pointer-events-auto">
          {/* 1. Contour Submit Demo Button */}
          <button
            onClick={() => onOpenModal('citadel')}
            className="group flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#D4AF37]/45 hover:border-[#D4AF37] bg-[#080706]/35 hover:bg-[#D4AF37]/15 backdrop-blur-md transition-all duration-300 cursor-pointer shadow-lg"
          >
            <Send className="w-3 h-3 text-[#D4AF37] group-hover:text-[#FFF5C2] transition-colors" />
            <span className="font-cinzel text-[11px] font-semibold tracking-wider text-[#F3E5AB] group-hover:text-[#FFF5C2] transition-colors">
              SUBMIT DEMO
            </span>
          </button>

          {/* 2. Golden Hour / Nomad Night Switcher */}
          <button
            onClick={onToggleNight}
            className="group flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#D4AF37]/35 hover:border-[#D4AF37]/80 bg-[#080706]/35 backdrop-blur-md transition-all duration-300 cursor-pointer shadow-lg"
            title={isNight ? 'Switch to Golden Hour' : 'Switch to Nomad Night'}
          >
            {isNight ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[#F3E5AB] group-hover:rotate-12 transition-transform" />
                <span className="hidden sm:inline font-cinzel text-[11px] tracking-wider text-[#E8E2D2]">
                  NOMAD NIGHT
                </span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[#D4AF37] group-hover:rotate-45 transition-transform" />
                <span className="hidden sm:inline font-cinzel text-[11px] tracking-wider text-[#E8E2D2]">
                  GOLDEN HOUR
                </span>
              </>
            )}
          </button>

          {/* 3. Ambient Atmosphere Sound Toggle */}
          <button
            onClick={onToggleAmbient}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md transition-all duration-300 cursor-pointer shadow-lg ${
              isAmbientActive
                ? 'border-[#D4AF37]/75 bg-[#D4AF37]/20 text-[#FFF5C2]'
                : 'border-[#D4AF37]/30 bg-[#080706]/35 text-[#A89F8B] hover:text-[#E8E2D2]'
            }`}
            title="Toggle Ambient Atmosphere"
          >
            {isAmbientActive ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#D4AF37] animate-pulse" />
                <span className="hidden sm:inline font-cinzel text-[11px] tracking-wider">
                  SOUND ON
                </span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-[#736B5E]" />
                <span className="hidden sm:inline font-cinzel text-[11px] tracking-wider">
                  SOUND OFF
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
