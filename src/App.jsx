import React, { useState, useCallback, useEffect, useRef } from 'react';
import CanvasEngine from './components/CanvasEngine';
import Header from './components/Header';
import AudioPlayer from './components/AudioPlayer';
import PreloaderRitual from './components/PreloaderRitual';
import { audioEngine } from './audio/AudioEngine';

import { useCityWorld } from './world/useCityWorld';

export default function App() {
  const labelAudio = useRef(null);
  const [hasEntered, setHasEntered] = useState(false);
  const { world, offline } = useCityWorld();
  const [isAmbientActive, setIsAmbientActive] = useState(false);
  const [mapLayer, setMapLayer] = useState(null);
  const [farmTarget, setFarmTarget] = useState(null);

  // Subscribe to audio engine state
  useEffect(() => {
    const unsubscribe = audioEngine.subscribe((state) => {
      setIsAmbientActive(state.isAmbientActive);
    });
    return unsubscribe;
  }, []);

  // Enter the Citadel Ritual
  const handleEnter = useCallback((withMusic) => {
    setHasEntered(true);
    if (!withMusic) return;
    audioEngine.init();
    audioEngine.toggleAmbient(true);
    if (labelAudio.current) {
      labelAudio.current.volume = 0.55;
      labelAudio.current.play().catch(() => {});
    }
  }, []);

  // Ambient sound toggle
  const handleToggleAmbient = useCallback(() => {
    audioEngine.toggleAmbient();
  }, []);

  // Modulate ambient filter by cursor position
  const handleCursorMove = useCallback((normX, normY) => {
    audioEngine.modulateAmbient(normX, normY);
  }, []);

  const selectMapLayer = useCallback((mode) => {
    if (mode === 'radio') {
      document.getElementById('label-track')?.focus();
      return;
    }
    setMapLayer((previous) => previous === mode ? null : mode);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#080706] text-[#E8E2D2]">
      {/* 1. Fullscreen Canvas Engine with Reveal-Only Glyphs & Watermark Crop */}
      <CanvasEngine
        world={world}
        mapLayer={mapLayer}
        onHotspotClick={selectMapLayer}
        onCursorMove={handleCursorMove}
        flyTarget={farmTarget}
        onCameraInput={() => setFarmTarget(null)}
      />

      {/* 2. Top Minimalist Header */}
      <Header
        world={world}
        offline={offline}
        isAmbientActive={isAmbientActive}
        onToggleAmbient={handleToggleAmbient}
        onLocateFarm={setFarmTarget}
        onOpenModal={selectMapLayer}
      />

      {/* 3. Bottom Glassmorphism Audio Player with Quiet Text Navigation */}
      <AudioPlayer
        audioRef={labelAudio}
        mapLayer={mapLayer}
        onOpenModal={selectMapLayer}
      />

      {/* 5. Preloader Ritual Screen */}
      {!hasEntered && (
        <PreloaderRitual onEnter={handleEnter} />
      )}
    </main>
  );
}
