import React, { useState, useCallback, useEffect } from 'react';
import CanvasEngine from './components/CanvasEngine';
import Header from './components/Header';
import AudioPlayer from './components/AudioPlayer';
import Modals from './components/Modals';
import PreloaderRitual from './components/PreloaderRitual';
import { audioEngine } from './audio/AudioEngine';

export default function App() {
  const [hasEntered, setHasEntered] = useState(false);
  const [isNight, setIsNight] = useState(false);
  const [isAmbientActive, setIsAmbientActive] = useState(false);
  const [activeModal, setActiveModal] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);

  // Subscribe to audio engine state
  useEffect(() => {
    const unsubscribe = audioEngine.subscribe((state) => {
      setIsAmbientActive(state.isAmbientActive);
    });
    return unsubscribe;
  }, []);

  // Enter the Citadel Ritual
  const handleEnter = useCallback(() => {
    setHasEntered(true);
    audioEngine.init();
    audioEngine.toggleAmbient(true);
  }, []);

  // Day / Night Switcher
  const handleToggleNight = useCallback(() => {
    setIsNight((prev) => !prev);
  }, []);

  // Ambient sound toggle
  const handleToggleAmbient = useCallback(() => {
    audioEngine.toggleAmbient();
  }, []);

  // Modulate ambient filter by cursor position
  const handleCursorMove = useCallback((normX, normY) => {
    audioEngine.modulateAmbient(normX, normY);
  }, []);

  // Open modal window
  const handleOpenModal = useCallback((modalId) => {
    setActiveModal(modalId);
  }, []);

  // Close modal
  const handleCloseModal = useCallback(() => {
    setActiveModal(null);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#080706] text-[#E8E2D2]">
      {/* 1. Fullscreen Canvas Engine with Reveal-Only Glyphs & Watermark Crop */}
      <CanvasEngine
        isNight={isNight}
        isLiveActive={hasEntered}
        onHotspotClick={handleOpenModal}
        onCursorMove={handleCursorMove}
        flyTarget={flyTarget}
      />

      {/* 2. Top Minimalist Header */}
      <Header
        isNight={isNight}
        onToggleNight={handleToggleNight}
        isAmbientActive={isAmbientActive}
        onToggleAmbient={handleToggleAmbient}
        onOpenModal={handleOpenModal}
      />

      {/* 3. Bottom Glassmorphism Audio Player with Quiet Text Navigation */}
      <AudioPlayer
        onOpenModal={handleOpenModal}
        onHoverNav={setFlyTarget}
      />

      {/* 4. Interactive Modals (Citadel, Vault, Nomads, Rituals, Radio, Secret Dubplate) */}
      <Modals activeModal={activeModal} onClose={handleCloseModal} />

      {/* 5. Preloader Ritual Screen */}
      {!hasEntered && (
        <PreloaderRitual onEnter={handleEnter} isReady={true} />
      )}
    </main>
  );
}
