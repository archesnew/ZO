import React from 'react';
import { ArrowRight, Volume2 } from 'lucide-react';
import BrandLogo from './BrandLogo';

export default function PreloaderRitual({ onEnter }) {
  return (
    <div className="absolute inset-0 z-[60] flex items-end justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-start sm:p-8 lg:p-12">
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0b0907]/85 via-[#0b0907]/15 to-transparent" />
      <section aria-labelledby="welcome-title" className="relative w-full max-w-lg rounded-xl border border-[#D4AF37]/35 bg-[#16110c]/90 p-5 text-[#FFF5C2] shadow-xl backdrop-blur-md sm:p-7">
        <div className="mb-4 flex items-center gap-3">
          <span className="shrink-0"><BrandLogo size={38} /></span>
          <div className="min-w-0">
            <p className="text-xs text-[#d6bf89]">Независимый музыкальный лейбл</p>
            <h1 id="welcome-title" className="font-cinzel text-xl font-bold tracking-wide sm:text-2xl">Zolotaya Orda</h1>
          </div>
        </div>
        <p className="mb-5 text-sm leading-relaxed text-[#e5d8ba] sm:text-base">
          Исследуй живой город на Волге, слушай релизы и смотри, как меняется город в летописи.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button autoFocus type="button" onClick={() => onEnter(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f1daa0] px-4 text-sm font-semibold text-[#20170d] hover:bg-[#fff1c3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF5C2]">
            <Volume2 size={16} aria-hidden="true" /> Войти с музыкой
          </button>
          <button type="button" onClick={() => onEnter(false)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#D4AF37]/45 px-3 text-sm text-[#FFF5C2] hover:bg-[#D4AF37]/15 focus-visible:outline-2 focus-visible:outline-[#FFF5C2]">
            Без звука <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
