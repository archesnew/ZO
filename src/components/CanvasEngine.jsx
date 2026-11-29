import React, { useRef, useCallback } from 'react';
import GoldenHordeCity3D, { CITIES_CONFIG } from './GoldenHordeCity3D';

export default function CanvasEngine({
  isNight = false,
  onHotspotClick,
  onCursorMove,
  flyTarget = null
}) {
  const cursorNormRef = useRef({ x: 0.5, y: 0.5 });
  const markerRefs = useRef({});

  // Update 3D-projected city link positions directly in DOM for 60fps smoothness
  const handleCitiesProjected = useCallback((projectedCities) => {
    projectedCities.forEach((city) => {
      const el = markerRefs.current[city.id];
      if (el) {
        el.style.transform = `translate3d(${city.screenX}px, ${city.screenY}px, 0) translate(-50%, -100%)`;
      }
    });
  }, []);

  const handlePointerMove = useCallback((e) => {
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    cursorNormRef.current.x = nx;
    cursorNormRef.current.y = ny;

    if (onCursorMove) {
      onCursorMove(nx, ny);
    }
  }, [onCursorMove]);

  const handleTouchMove = useCallback((e) => {
    if (e.touches && e.touches.length > 0) {
      const touch = e.touches[0];
      const nx = touch.clientX / Math.max(1, window.innerWidth);
      const ny = touch.clientY / Math.max(1, window.innerHeight);
      cursorNormRef.current.x = nx;
      cursorNormRef.current.y = ny;

      if (onCursorMove) {
        onCursorMove(nx, ny);
      }
    }
  }, [onCursorMove]);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden select-none cursor-crosshair bg-[#080706]"
      onPointerMove={handlePointerMove}
      onTouchMove={handleTouchMove}
      onTouchStart={handleTouchMove}
    >
      {/* 1. High-Altitude Three.js Living Golden Horde Metropolis */}
      <GoldenHordeCity3D
        isNight={isNight}
        cursorNormRef={cursorNormRef}
        flyTarget={flyTarget}
        onCitiesProjected={handleCitiesProjected}
      />

      {/* 2. Subtle Atmospheric Vignette */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(8, 7, 6, 0) 52%, rgba(8, 7, 6, 0.52) 100%)'
        }}
      />

      {/* 3. Always-Visible Clickable 3D City Links */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {CITIES_CONFIG.map((city) => {
          const isRight = city.direction === 'right';
          const isFocused = flyTarget === city.id;

          return (
            <button
              key={city.id}
              type="button"
              ref={(el) => {
                markerRefs.current[city.id] = el;
              }}
              onClick={() => onHotspotClick && onHotspotClick(city.id)}
              className="group absolute top-0 left-0 pointer-events-auto cursor-pointer select-none focus:outline-none"
              style={{ willChange: 'transform' }}
            >
              <div className="relative flex items-center">
                {/* Glowing Beacon Diamond */}
                <div className="relative flex items-center justify-center w-6 h-6 flex-shrink-0">
                  <div
                    className={`absolute w-5 h-5 rounded-full pointer-events-none transition-transform duration-500 ${
                      isFocused ? 'scale-150' : 'group-hover:scale-150'
                    }`}
                    style={{
                      background:
                        'radial-gradient(circle, rgba(243, 229, 171, 0.45) 0%, rgba(212, 175, 55, 0) 70%)'
                    }}
                  />
                  <div
                    className={`w-2.5 h-2.5 rotate-45 transition-transform duration-500 ease-out ${
                      isFocused ? 'rotate-90 scale-125' : 'group-hover:rotate-90 group-hover:scale-125'
                    }`}
                    style={{
                      background: '#F3E5AB',
                      boxShadow: '0 0 12px rgba(212, 175, 55, 0.9), 0 0 4px #FFF5C2'
                    }}
                  />
                  <div
                    className={`absolute w-4 h-4 border border-[#FFF5C2]/75 rotate-45 transition-all duration-500 pointer-events-none ${
                      isFocused
                        ? 'opacity-100 scale-110'
                        : 'opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-110'
                    }`}
                  />
                </div>

                {/* Hairline & City Name Link */}
                <div
                  className={`flex items-center gap-2 whitespace-nowrap transition-transform duration-300 ${
                    isRight ? 'flex-row translate-x-1' : 'flex-row-reverse -translate-x-1'
                  }`}
                >
                  <div
                    className="w-5 h-[1px] flex-shrink-0"
                    style={{
                      background: isRight
                        ? 'linear-gradient(90deg, rgba(212, 175, 55, 0.95) 0%, rgba(212, 175, 55, 0.25) 100%)'
                        : 'linear-gradient(270deg, rgba(212, 175, 55, 0.95) 0%, rgba(212, 175, 55, 0.25) 100%)'
                    }}
                  />

                  <div
                    className={`flex flex-col px-2.5 py-1 bg-[#080706]/60 backdrop-blur-[4px] border-l-2 border-[#D4AF37]/80 group-hover:border-[#FFF5C2] group-hover:bg-[#080706]/85 transition-all ${
                      isRight ? 'text-left' : 'text-right border-l-0 border-r-2'
                    }`}
                  >
                    <span
                      className="font-cinzel text-[10px] font-bold tracking-[0.14em] text-[#FFF5C2] group-hover:text-[#F3E5AB] transition-colors"
                      style={{
                        textShadow: '0 2px 8px rgba(0, 0, 0, 0.95)'
                      }}
                    >
                      {city.title}
                    </span>
                    <span className="text-[8px] font-medium tracking-[0.22em] text-[#D4AF37]/90 uppercase">
                      {city.subtitle}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
