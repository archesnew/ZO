import React, { useRef, useCallback, useEffect, useState } from 'react';
import GoldenHordeCity3D, { CITIES_CONFIG } from './GoldenHordeCity3D';

import { feature, label, releases } from '../audio/labelCatalog';
import { plotAt, BUILDINGS } from '../world/catalog';

const artistNames = [...new Set(releases.flatMap(({ artist }) => artist.split(', ')))]
  .filter((name) => name !== 'Various artists').sort((a, b) => a.localeCompare(b));
const layers = {
  vault: releases.map(({ title, artist }) => ({ title, description: artist })),
  bazaar: artistNames.map((name) => ({
    title: name, description: releases.filter(({ artist }) => artist.split(', ').includes(name)).map(({ title }) => title).join(' · ')
  })),
  citadel: [{ title: 'Zolotaya Orda', description: 'Независимый музыкальный лейбл · ' + label.genres.join(' · ') }],
  dragon: [{ title: feature.title, description: feature.series + ' · ' + feature.date }]
};

function mapMarkers(layer, world) {
  if (layer === 'work') return [
    ...(world?.lots ?? []).map((lot, index) => ({ lot, index }))
      .concat((world?.streetWells ?? []).map(lot => ({lot, index:lot.host, pocket:true})))
      .filter(({ lot }) => lot && ['ready', 'repair', 'upgrade'].includes(lot.status))
      .sort((a, b) => (b.lot.built ?? -1) - (a.lot.built ?? -1) || b.index - a.index)
      .slice(0, 10).map(({ lot, index, pocket }) => ({
        ...(pocket ? lot : plotAt(index, world.districts)), id: (pocket ? 'info-well-' : 'info-work-') + index, compact:true, title: lot.name ?? (lot.garden ? 'усадьба с огородом' : BUILDINGS[lot.kind].name),
        description: plotAt(index, world.districts).district, height: 1.8 + ((lot.floors ?? 1) - 1) * 0.65
      }))
  ];
  return (layers[layer] ?? []).map((item, index) => {
    const turn = index * 2.399963;
    const radius = 5.7 + Math.sqrt(index) * 3.65;
    const x = Math.cos(turn) * radius;
    const z = Math.sin(turn) * radius * 0.74;
    return { ...item, id: 'info-' + layer + '-' + index, x, z, height: 1.9 };
  });
}

export default function CanvasEngine({
  world,
  mapLayer,
  onHotspotClick,
  onCursorMove,
  onCameraInput,
  flyTarget = null
}) {
  const cursorNormRef = useRef({ x: 0.5, y: 0.5 });
  const markerRefs = useRef({});
  const [selected, setSelected] = useState(null);
  const markers = mapMarkers(mapLayer, world);
  const selectedMarker = markers.find(({ id }) => id === selected);

  useEffect(() => {
    const close = (event) => {
      if (event.key !== 'Escape') return;
      if (selectedMarker) setSelected(null);
      else if (mapLayer) onHotspotClick(mapLayer);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mapLayer, onHotspotClick, selectedMarker]);

  // Update 3D-projected city link positions directly in DOM for 60fps smoothness
  const handleCitiesProjected = useCallback((projectedCities) => {
    const used = [];
    projectedCities.forEach((city) => {
      const el = markerRefs.current[city.id];
      if (el) {
        if (!CITIES_CONFIG.some(c=>c.id===city.id)) {
          const x = city.screenX;
          const y = city.screenY;
          const width = window.innerWidth;
          const height = window.innerHeight;
          const workLabel = city.compact || city.id.startsWith('info-work-') || city.id.startsWith('info-farm-');
          const half = workLabel ? el.offsetWidth / 2 : width < 640 ? 56 : 76;
          const offscreen = x < half || x > width - half || y < 118 || y > height - 118;
          const overlap = used.some(([px, py, previousHalf]) => Math.abs(x - px) < half + previousHalf
            && Math.abs(y - py) < (workLabel ? 13 : 37));
          el.style.visibility = offscreen || overlap ? 'hidden' : 'visible';
          if (!offscreen && !overlap) used.push([x, y, half]);
        }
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
      onPointerDown={onCameraInput}
      onPointerMove={handlePointerMove}
      onTouchMove={handleTouchMove}
      onTouchStart={handleTouchMove}
    >
      {/* 1. High-Altitude Three.js Living Golden Horde Metropolis */}
      <GoldenHordeCity3D
        world={world}
        cursorNormRef={cursorNormRef}
        flyTarget={flyTarget}
        onCitiesProjected={handleCitiesProjected}
        infoMarkers={markers}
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
        {CITIES_CONFIG.filter((city) => !mapLayer || city.id === 'port').map((city) => {
          const isRight = city.direction === 'right';
          const isFocused = flyTarget === city.id;

          if (city.id === 'port') return (
            <a key={city.id} href={'mailto:' + label.email + '?subject=Zolotaya%20Orda%20demo'}
              ref={(el) => { markerRefs.current[city.id] = el; }}
              className="pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-md border border-[#e1b863]/85 bg-[#21150d]/95 px-2.5 py-1.5 text-xs font-semibold text-[#fff1c3] shadow-lg focus-visible:outline-2"
            >
              {city.title} <span className="block text-[10px] font-normal text-[#e0bd7f]">Отправить демо</span>
            </a>
          );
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
        {markers.map((item) => (
          <button type="button" key={item.id} ref={(el) => { markerRefs.current[item.id] = el; }}
            aria-pressed={selected === item.id} onClick={() => setSelected(selected === item.id ? null : item.id)}
            title={item.title} style={{ visibility: 'hidden' }}
            className={mapLayer === 'work' || item.compact ? 'pointer-events-auto absolute left-0 top-0 whitespace-nowrap p-1 text-[10px] font-semibold text-[#fff1c3] [text-shadow:0_1px_3px_#000,0_0_4px_#000]' : 'pointer-events-auto absolute left-0 top-0 max-w-36 truncate rounded border border-[#D4AF37]/70 bg-[#141008]/90 px-2 py-1.5 text-xs text-[#fff1c3] shadow-md'}
          >{item.title}</button>
        ))}
        {selectedMarker && (
          <aside className="pointer-events-auto absolute inset-x-3 bottom-32 mx-auto max-w-sm rounded-lg border border-[#D4AF37]/60 bg-[#17110b]/95 p-3 text-sm text-[#fff1c3] shadow-lg sm:bottom-20">
            <div className="flex items-start justify-between gap-2"><strong>{selectedMarker.title}</strong><button type="button" onClick={() => setSelected(null)} aria-label="Закрыть описание" className="px-1 text-[#e0bd7f]">×</button></div>
            <p className="mt-1 text-xs text-[#d7c7a6]">{selectedMarker.description}</p>
          </aside>
        )}
        {mapLayer === 'work' && markers.length === 0 && (
          <p className="absolute inset-x-3 bottom-32 text-center text-sm text-[#fff1c3]">Общественные постройки ещё не готовы.</p>
        )}
      </div>
    </div>
  );
}
