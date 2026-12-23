import React, { useState } from 'react';
import { Pause, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import previews from '../audio/previews.json';

const layers = [['О лейбле', 'citadel'], ['Релизы', 'vault'], ['Артисты', 'bazaar'], ['Работа города', 'work'], ['Миксы', 'dragon']];
const button = 'grid size-9 shrink-0 place-items-center rounded-full text-[#fff1c3] hover:bg-[#D4AF37]/20 focus-visible:outline-2 focus-visible:outline-[#fff1c3]';

function formatTime(value) {
  const seconds = Math.floor(Number.isFinite(value) ? value : 0);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export default function AudioPlayer({ audioRef, mapLayer, onOpenModal }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);
  const selected = previews[index];

  function play(audio) {
    audio?.play().catch((failure) => {
      if (failure.name !== 'AbortError' && failure.name !== 'NotAllowedError') setError(true);
    });
  }

  function pick(next, autoplay) {
    const audio = audioRef.current;
    if (!audio || next === index) return;
    setIndex(next);
    setError(false);
    setTime(0);
    setDuration(0);
    audio.src = previews[next].src;
    if (autoplay) play(audio);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
      <section aria-label="Плеер и слои карты" className="pointer-events-auto mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#D4AF37]/40 bg-[#141008]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-lg sm:px-3">
        <audio ref={audioRef} preload="metadata" src={previews[0].src}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
          onEnded={() => { setPlaying(false); pick((index + 1) % previews.length, true); }}
          onError={() => { setError(true); setPlaying(false); }}
        />
        <div className="flex min-w-0 flex-[1_1_260px] items-center gap-1.5 sm:gap-2">
          <button type="button" aria-label={playing ? 'Пауза' : 'Воспроизвести'} className={button + ' border border-[#D4AF37]/55'} onClick={() => playing ? audioRef.current?.pause() : play(audioRef.current)}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <label className="min-w-0 grow">
            <span className="sr-only">Выбрать трек</span>
            <select id="label-track" value={index} onChange={(event) => pick(Number(event.target.value), playing)} className="w-full truncate rounded border border-[#D4AF37]/20 bg-[#1b130c] px-1.5 py-1 text-xs text-[#fff1c3]">
              {previews.map(({ title, artist, src }, slot) => <option key={src} value={slot}>{artist} — {title}</option>)}
            </select>
          </label>
          <button type="button" className={button + ' hidden sm:grid'} aria-label="Следующий трек" onClick={() => pick((index + 1) % previews.length, playing)}><SkipForward size={16} /></button>
          <div className="hidden min-w-16 flex-1 items-center gap-1 sm:flex">
            <input type="range" min="0" max={duration || 1} step="0.1" value={Math.min(time, duration)} disabled={!duration} aria-label="Позиция трека" className="min-w-0 flex-1 accent-[#d8ac50]"
              onChange={(event) => { if (audioRef.current) audioRef.current.currentTime = Number(event.target.value); }} />
            <span className="font-mono text-[10px] tabular-nums text-[#dfc597]">{formatTime(time)}</span>
          </div>
          <button type="button" className={button} aria-label={muted ? 'Включить звук' : 'Выключить звук'} aria-pressed={muted} onClick={() => {
            if (!audioRef.current) return;
            audioRef.current.muted = !muted;
            setMuted(!muted);
          }}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
        </div>
        <nav aria-label="Слои карты" className="flex flex-wrap items-center gap-0.5">
          {layers.map(([name, mode]) => (
            <button type="button" key={mode} aria-pressed={mapLayer === mode} onClick={() => onOpenModal(mode)}
              className="min-h-8 rounded px-1.5 text-[11px] text-[#e2cfaa] hover:bg-[#D4AF37]/15 aria-pressed:bg-[#D4AF37]/25 aria-pressed:text-[#fff1c3] focus-visible:outline-2">
              {name}
            </button>
          ))}
        </nav>
        {error && <span role="status" className="basis-full text-xs text-[#f0bc80]">Превью «{selected.title}» недоступно</span>}
      </section>
    </div>
  );
}
