import React, { useEffect, useState } from 'react';
import { ExternalLink, Send, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { feature, label, releases } from '../audio/labelCatalog';

export default function Modals({ activeModal, onClose }) {
  useEffect(() => {
    if (!activeModal) return;
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [activeModal, onClose]);
  if (!activeModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 select-none">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#080706]/85 backdrop-blur-xl transition-opacity animate-in fade-in duration-300"
      />

      {/* Modal Dialog Card */}
      <div
        role="dialog" aria-modal="true" aria-label="Zolotaya Orda"
        className="relative z-10 w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl glass-panel border border-[#D4AF37]/35 shadow-[0_25px_70px_rgba(0,0,0,0.9)] p-6 sm:p-8 md:p-10 text-[#E8E2D2] animate-in zoom-in-95 duration-300"
        style={{
          boxShadow: '0 25px 80px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(243, 229, 171, 0.15)'
        }}
      >
        {/* Ambient Brand Stamp Watermark in Modal Background */}
        <div className="absolute right-[-60px] bottom-[-60px] pointer-events-none opacity-5">
          <BrandLogo size={380} />
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 sm:top-6 sm:right-6 w-9 h-9 rounded-full glass-panel flex items-center justify-center text-[#B8AF98] hover:text-[#FFF5C2] hover:border-[#D4AF37]/60 transition-all cursor-pointer z-20"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Content Switcher */}
        {activeModal === 'citadel' && <CitadelModal />}
        {activeModal === 'vault' && <VaultModal />}
        {activeModal === 'bazaar' && <NomadsModal />}
        {activeModal === 'dragon' && <RitualsModal />}
      </div>
    </div>
  );
}


const linkStyle = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-[#D4AF37]/45 px-4 text-xs text-[#FFF5C2] hover:bg-[#D4AF37]/15 focus-visible:outline-2 focus-visible:outline-[#FFF5C2]';

function SourceLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkStyle}>
      {children} <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}

function PanelHeading({ subtitle, children }) {
  return (
    <div className="mb-6 pr-10">
      <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]">{subtitle}</p>
      <h2 className="font-cinzel text-2xl font-bold text-[#FFF5C2] sm:text-3xl">{children}</h2>
    </div>
  );
}

function CitadelModal() {
  return (
    <>
      <PanelHeading subtitle="Independent electronic music label">Zolotaya Orda</PanelHeading>
      <p className="max-w-2xl leading-relaxed text-[#DDD0B8]">
        Deep organic grooves and Eastern influences shape releases across organic house,
        downtempo and electronica. Explore the record catalog and the mix archive.
      </p>
      <ul className="my-5 flex flex-wrap gap-2">
        {label.genres.map((genre) => <li key={genre} className="rounded-full border border-[#D4AF37]/30 px-2.5 py-1 text-xs">{genre}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <SourceLink href={label.beatport}>Beatport</SourceLink>
        <SourceLink href={label.traxsource}>Traxsource</SourceLink>
        <SourceLink href={label.soundcloud}>SoundCloud archive</SourceLink>
        <a className={linkStyle} href={'mailto:' + label.email + '?subject=Zolotaya%20Orda%20demo'}>
          <Send size={13} aria-hidden="true" /> Email a demo
        </a>
      </div>
      <p className="mt-3 text-xs text-[#D6C7A7]">{label.email}</p>
    </>
  );
}

function ReleaseList({ items }) {
  return (
    <ul className="divide-y divide-[#D4AF37]/20 rounded-lg border border-[#D4AF37]/25 bg-[#130e09]/55 px-3">
      {items.map(({ title, artist, url }) => (
        <li key={title} className="flex min-h-14 items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#FFF5C2]">{title}</p>
            <p className="text-xs text-[#D6C7A7]">{artist}</p>
          </div>
          {url && <a href={url} target="_blank" rel="noreferrer" aria-label={'Open ' + title + ' on Beatport'} className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D4AF37]/35 hover:bg-[#D4AF37]/20"><ExternalLink size={14} /></a>}
        </li>
      ))}
    </ul>
  );
}

function VaultModal() {
  return (
    <>
      <PanelHeading subtitle="Zolotaya Orda · Releases">The Vault</PanelHeading>
      <div className="mb-4 flex flex-wrap gap-2">
        <SourceLink href={label.beatport}>Full Beatport catalog</SourceLink>
        <SourceLink href={label.traxsource}>Traxsource catalog</SourceLink>
      </div>
      <ReleaseList items={releases} />
    </>
  );
}

function NomadsModal() {
  const artists = [...new Set(releases.flatMap(({ artist }) => artist.split(', ')))]
    .filter((artist) => artist !== 'Various artists').sort((a, b) => a.localeCompare(b));
  const [artist, setArtist] = useState('');
  const items = artist ? releases.filter((release) => release.artist.split(', ').includes(artist)) : releases;
  return (
    <>
      <PanelHeading subtitle="Zolotaya Orda · Release credits">Artists & releases</PanelHeading>
      <label className="mb-4 block max-w-xs text-xs text-[#D6C7A7]">
        Artist
        <select value={artist} onChange={(event) => setArtist(event.target.value)} className="mt-1 w-full rounded-md border border-[#D4AF37]/45 bg-[#1b130c] p-2 text-sm text-[#FFF5C2]">
          <option value="">All artists</option>
          {artists.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <ReleaseList items={items} />
    </>
  );
}

function RitualsModal() {
  return (
    <>
      <PanelHeading subtitle="Zolotaya Orda · Mix archive">The Rituals</PanelHeading>
      <p className="mb-4 text-sm text-[#DDD0B8]">{feature.series} · {feature.title} · {feature.date}</p>
      <SourceLink href={label.soundcloud}>Open the mix archive</SourceLink>
    </>
  );
}
