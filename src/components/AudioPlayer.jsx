import React, { useEffect, useState, useRef } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import BrandLogo from './BrandLogo';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Volume1,
  VolumeX
} from 'lucide-react';

export default function AudioPlayer({
  onOpenModal,
  onHoverNav
}) {
  const [playerState, setPlayerState] = useState({
    isPlaying: audioEngine.isPlaying,
    currentTrack: audioEngine.tracks[audioEngine.currentTrackIndex],
    playbackTime: audioEngine.playbackTime,
    volume: audioEngine.musicVolume
  });

  const [spectrumData, setSpectrumData] = useState(new Uint8Array(6));
  const animFrameRef = useRef(null);
  const progressBarRef = useRef(null);

  useEffect(() => {
    const unsubscribe = audioEngine.subscribe((state) => {
      setPlayerState({
        isPlaying: state.isPlaying,
        currentTrack: state.currentTrack,
        playbackTime: state.playbackTime,
        volume: state.musicVolume
      });
    });

    const updateSpectrum = () => {
      const data = audioEngine.getFrequencyData();
      if (data && data.length > 0) {
        const sampled = new Uint8Array(6);
        const step = Math.floor(data.length / 6);
        for (let i = 0; i < 6; i++) {
          sampled[i] = data[i * step] || 0;
        }
        setSpectrumData(sampled);
      }
      animFrameRef.current = requestAnimationFrame(updateSpectrum);
    };

    animFrameRef.current = requestAnimationFrame(updateSpectrum);

    return () => {
      unsubscribe();
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const formatTime = (seconds) => {
    if (!seconds && seconds !== 0) return '0:00';
    if (seconds >= 9999) return 'LIVE';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePlayToggle = () => {
    audioEngine.togglePlay();
  };

  const handleNext = () => {
    audioEngine.nextTrack();
  };

  const handlePrev = () => {
    audioEngine.prevTrack();
  };

  const handleProgressClick = (e) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = pct * (playerState.currentTrack.duration || 200);
    audioEngine.seek(newTime);
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    audioEngine.setVolume(val);
  };

  const duration = playerState.currentTrack.duration || 200;
  const progressPct = duration >= 9999 ? 100 : Math.min(100, (playerState.playbackTime / duration) * 100);

  // Quiet navigation links mapped to hotspot IDs
  const navItems = [
    { label: 'CITADEL', id: 'citadel' },
    { label: 'VAULT', id: 'vault' },
    { label: 'NOMADS', id: 'bazaar' },
    { label: 'RITUALS', id: 'dragon' },
    { label: 'RADIO', id: 'radio' }
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 px-3 sm:px-6 pb-3 pt-1 select-none pointer-events-none">
      <div
        className="max-w-5xl mx-auto h-[48px] sm:h-[52px] rounded-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-6 pointer-events-auto border border-[#D4AF37]/25 shadow-[0_15px_40px_rgba(0,0,0,0.85)]"
        style={{
          background: 'rgba(10, 8, 6, 0.72)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)'
        }}
      >
        {/* Left: Reactive Brand Logo + Track Meta */}
        <div
          onClick={() => onOpenModal && onOpenModal('vault')}
          className="flex items-center gap-2.5 min-w-0 max-w-[210px] sm:max-w-[240px] cursor-pointer group"
          title="Open Releases"
        >
          <div className="flex-shrink-0">
            <BrandLogo size={26} bassReact={true} glow={playerState.isPlaying} />
          </div>

          <div className="flex items-center gap-1.5 truncate text-xs">
            <span className="font-cinzel font-semibold text-[#FFF5C2] truncate tracking-wide group-hover:text-[#F3E5AB] transition-colors">
              {playerState.currentTrack.title}
            </span>
            <span className="text-[#D4AF37]/40 hidden sm:inline">•</span>
            <span className="text-[#A89F8B] text-[11px] truncate hidden sm:inline">
              {playerState.currentTrack.artist}
            </span>
          </div>
        </div>

        {/* Center: Play Controls & Scrubber */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          <button
            onClick={handlePrev}
            className="text-[#998F7C] hover:text-[#FFF5C2] transition-colors cursor-pointer p-1"
            title="Previous Track"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handlePlayToggle}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer transform hover:scale-108 flex-shrink-0"
            style={{
              background: playerState.isPlaying
                ? 'radial-gradient(circle, #FFF5C2 0%, #D4AF37 80%)'
                : 'rgba(38, 30, 20, 0.85)',
              border: '1px solid rgba(212, 175, 55, 0.65)',
              boxShadow: playerState.isPlaying
                ? '0 0 14px rgba(212, 175, 55, 0.6)'
                : '0 0 8px rgba(0, 0, 0, 0.5)'
            }}
            title={playerState.isPlaying ? 'Pause' : 'Play'}
          >
            {playerState.isPlaying ? (
              <Pause className="w-3.5 h-3.5 text-[#080706] fill-[#080706]" />
            ) : (
              <Play className="w-3.5 h-3.5 text-[#FFF5C2] fill-[#FFF5C2] translate-x-0.5" />
            )}
          </button>

          <button
            onClick={handleNext}
            className="text-[#998F7C] hover:text-[#FFF5C2] transition-colors cursor-pointer p-1"
            title="Next Track"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          {/* Scrubber */}
          <div className="hidden md:flex items-center gap-2 w-32 lg:w-40">
            <span className="font-mono text-[9px] text-[#8C8270] w-6 text-right">
              {formatTime(playerState.playbackTime)}
            </span>

            <div
              ref={progressBarRef}
              onClick={handleProgressClick}
              className="relative flex-1 h-1 bg-[#1A1612] rounded-full cursor-pointer overflow-hidden group"
            >
              <div
                className="h-full bg-gradient-to-r from-[#AA7C11] via-[#D4AF37] to-[#FFF5C2] rounded-full relative"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <span className="font-mono text-[9px] text-[#8C8270] w-6">
              {formatTime(playerState.currentTrack.duration)}
            </span>
          </div>
        </div>

        {/* Right: Quiet Bodiless Text Navigation (CITADEL · VAULT · NOMADS · RITUALS · RADIO) */}
        <div className="flex items-center gap-3">
          <nav className="flex items-center">
            {navItems.map((item, idx) => (
              <React.Fragment key={item.id}>
                <button
                  onMouseEnter={() => onHoverNav && onHoverNav(item.id)}
                  onMouseLeave={() => onHoverNav && onHoverNav(null)}
                  onClick={() => onOpenModal && onOpenModal(item.id)}
                  className="font-cinzel text-[10px] sm:text-[11px] tracking-[0.2em] text-[#C9BFAC]/70 hover:text-[#FFF5C2] transition-colors cursor-pointer py-1"
                >
                  {item.label}
                </button>
                {idx < navItems.length - 1 && (
                  <span className="text-[#D4AF37]/35 text-[9px] mx-1 sm:mx-2 pointer-events-none">
                    ·
                  </span>
                )}
              </React.Fragment>
            ))}
          </nav>

          {/* Mini Volume Slider */}
          <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-[#D4AF37]/20">
            {playerState.volume === 0 ? (
              <VolumeX className="w-3 h-3 text-[#736B5E]" />
            ) : (
              <Volume2 className="w-3 h-3 text-[#D4AF37]" />
            )}

            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={playerState.volume}
              onChange={handleVolumeChange}
              className="w-12 h-1 bg-[#1A1612] accent-[#D4AF37] rounded-lg appearance-none cursor-pointer"
              title="Volume"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
