import React, { useState } from 'react';
import BrandLogo from './BrandLogo';
import { audioEngine } from '../audio/AudioEngine';
import confetti from 'canvas-confetti';
import {
  X,
  Play,
  Pause,
  ExternalLink,
  Send,
  Sparkles,
  CheckCircle,
  Radio,
  Calendar,
  MapPin,
  Clock,
  Compass,
  Download,
  Lock,
  Music,
  Share2
} from 'lucide-react';

export default function Modals({ activeModal, onClose }) {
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
        {activeModal === 'radio' && <RadioModal />}
        {activeModal === 'dubplate' && <DubplateModal />}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 1. THE CITADEL: Philosophy & Working Demo Submission
// ----------------------------------------------------
function CitadelModal() {
  const [formData, setFormData] = useState({
    artistName: '',
    email: '',
    trackTitle: '',
    bpm: '',
    demoLink: '',
    message: ''
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.demoLink || !formData.email) return;

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
      // Celebrate with golden confetti
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#D4AF37', '#F3E5AB', '#FFF5C2', '#AA7C11']
      });
    }, 900);
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex items-start gap-4">
        <BrandLogo size={56} glow={true} className="flex-shrink-0" />
        <div>
          <span className="text-[11px] font-mono tracking-widest text-[#D4AF37] uppercase">
            Headquarters · Kazan / Worldwide
          </span>
          <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider mt-0.5">
            THE CITADEL
          </h2>
          <p className="text-xs sm:text-sm text-[#A89F8B] font-cormorant italic text-lg mt-1">
            "Echoes of the Great Silk Road, forged in analog synthesizers and ancient nomadic pulse."
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Philosophy Column */}
        <div className="lg:col-span-5 flex flex-col gap-4 text-xs sm:text-sm text-[#C9BFAC] leading-relaxed">
          <p>
            Founded at the crossroads of East and West in ancient <strong className="text-[#F3E5AB]">Kazan</strong>,
            <span className="text-[#D4AF37] font-semibold"> Zolotaya Orda</span> is a sanctuary for timeless sound.
            We curate organic house, shamanic downtempo, and spiritual electronica inspired by Volga Bulgaria, the Golden Horde, and Central Asian mythologies.
          </p>
          <p>
            We celebrate organic acoustic textures — the bowed horsehead fiddle (morin khuur), the resonant plucked dombra, overtone throat chants, and temple bells — intertwined with deep, hypnotic 4/4 grooves and cinematic soundscapes.
          </p>

          <div className="p-4 rounded-2xl glass-panel-subtle border border-[#D4AF37]/20 flex flex-col gap-2 mt-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#D4AF37]">
              Sound Pillars
            </span>
            <div className="flex flex-wrap gap-1.5">
              {['Organic House', 'Downtempo', 'Tribal Electronica', '104–122 BPM', 'Spiritual Drones'].map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full text-[10px] bg-[#1C1712] text-[#F3E5AB] border border-[#D4AF37]/25"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Demo Submission Column */}
        <div className="lg:col-span-7 rounded-2xl p-6 glass-panel-subtle border border-[#D4AF37]/30">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-cinzel text-base font-semibold text-[#FFF5C2] tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              SUBMIT UNRELEASED DEMO
            </h3>
            <span className="text-[10px] font-mono text-[#D4AF37]/75 uppercase">
              A&R Direct Pipeline
            </span>
          </div>

          {isSubmitted ? (
            <div className="py-8 flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#F3E5AB]">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h4 className="font-cinzel text-lg font-bold text-[#FFF5C2]">
                DEMO TRANSMISSION RECEIVED
              </h4>
              <p className="text-xs text-[#A89F8B] max-w-sm">
                The A&R council of Zolotaya Orda has logged your manuscript into the citadel vault. We will respond within 7 days if the energy aligns.
              </p>
              <button
                onClick={() => setIsSubmitted(false)}
                className="mt-2 text-xs text-[#D4AF37] underline hover:text-[#FFF5C2] cursor-pointer"
              >
                Send another demo
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                    Artist / Project Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nomad Spirit"
                    value={formData.artistName}
                    onChange={(e) => setFormData({ ...formData, artistName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                    Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="artist@sanctuary.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                    Track Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Whispers of the Steppe"
                    value={formData.trackTitle}
                    onChange={(e) => setFormData({ ...formData, trackTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                    BPM / Key
                  </label>
                  <input
                    type="text"
                    placeholder="116 BPM, D min"
                    value={formData.bpm}
                    onChange={(e) => setFormData({ ...formData, bpm: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                  Private Stream Link (SoundCloud / Dropbox / Drive) *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://soundcloud.com/your-name/secret-track/s-token"
                  value={formData.demoLink}
                  onChange={(e) => setFormData({ ...formData, demoLink: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#A89F8B] uppercase mb-1">
                  Story & Cultural Context
                </label>
                <textarea
                  rows="2"
                  placeholder="Tell us about the instruments, throat singing or spiritual intent behind this work..."
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14100C] border border-[#D4AF37]/25 text-xs text-[#FFF5C2] placeholder-[#736B5E] focus:outline-none focus:border-[#D4AF37] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 w-full py-3 rounded-xl font-cinzel text-xs font-bold tracking-widest text-[#080706] bg-gradient-to-r from-[#F3E5AB] via-[#D4AF37] to-[#AA7C11] hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-[#080706] border-t-transparent rounded-full animate-spin" />
                    TRANSMITTING TO THE CITADEL...
                  </span>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    TRANSMIT DEMO TO A&R COUNCIL
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 2. THE VAULT: Curated Discography & Mini Player
// ----------------------------------------------------
function VaultModal() {
  const [filter, setFilter] = useState('All');
  const [currentPlayingId, setCurrentPlayingId] = useState(
    audioEngine.tracks[audioEngine.currentTrackIndex]?.id
  );

  const releases = [
    {
      id: 'zo-001',
      trackIndex: 0,
      cat: 'ZO-001',
      title: 'Zoloto Stepey EP',
      artist: 'Tengri Waves ft. Miras',
      genre: 'Organic House',
      bpm: 118,
      key: 'D min',
      date: 'Autumn 2026',
      cover: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=500&auto=format&fit=crop&q=80',
      description: 'Hypnotic rolling bassline paired with authentic Tatar dombra, Kazakh kyl-kobyz and atmospheric desert chants.',
      beatport: 'https://beatport.com',
      bandcamp: 'https://bandcamp.com'
    },
    {
      id: 'zo-002',
      trackIndex: 1,
      cat: 'ZO-002',
      title: 'Citadel Mirage EP',
      artist: 'Altai Dreams',
      genre: 'Downtempo',
      bpm: 104,
      key: 'G min',
      date: 'Late 2026',
      cover: 'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?w=500&auto=format&fit=crop&q=80',
      description: 'Slow-burning ceremonial journey blending throat singing with deep analog sub-harmonics.',
      beatport: 'https://beatport.com',
      bandcamp: 'https://bandcamp.com'
    },
    {
      id: 'zo-003',
      trackIndex: 2,
      cat: 'ZO-003',
      title: 'Karakorum Nights',
      artist: 'Volga Nomad',
      genre: 'Tribal',
      bpm: 122,
      key: 'A min',
      date: 'Recent Release',
      cover: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=500&auto=format&fit=crop&q=80',
      description: 'High-energy organic groove designed for desert sunrises and temple dancefloors.',
      beatport: 'https://beatport.com',
      bandcamp: 'https://bandcamp.com'
    },
    {
      id: 'zo-004',
      trackIndex: 0,
      cat: 'ZO-004',
      title: 'Shamanic Portal',
      artist: 'Zuma Dionys & Tengri Waves',
      genre: 'Organic House',
      bpm: 116,
      key: 'C min',
      date: 'Exclusive Collaboration',
      cover: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&auto=format&fit=crop&q=80',
      description: 'Legendary collaboration combining slow tribal percussion, sacred flutes, and deep transcendental bass.',
      beatport: 'https://beatport.com',
      bandcamp: 'https://bandcamp.com'
    },
    {
      id: 'zo-005',
      trackIndex: 1,
      cat: 'ZO-005',
      title: 'Volga Mist Meditations',
      artist: 'Bulgar Ensemble',
      genre: 'Ambient',
      bpm: 96,
      key: 'F min',
      date: 'Archive 2026',
      cover: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=500&auto=format&fit=crop&q=80',
      description: 'Lush ambient textures recreating the eternal misty shores of the ancient Volga river.',
      beatport: 'https://beatport.com',
      bandcamp: 'https://bandcamp.com'
    }
  ];

  const filtered = filter === 'All' ? releases : releases.filter((r) => r.genre === filter);

  const handlePlayRelease = (release) => {
    audioEngine.playTrack(release.trackIndex);
    setCurrentPlayingId(release.id);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono tracking-widest text-[#D4AF37] uppercase">
            Official Discography
          </span>
          <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider">
            THE VAULT
          </h2>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-full glass-panel-subtle border border-[#D4AF37]/20">
          {['All', 'Organic House', 'Downtempo', 'Tribal', 'Ambient'].map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 rounded-full text-xs font-cinzel transition-all cursor-pointer ${
                filter === cat
                  ? 'bg-[#D4AF37] text-[#080706] font-bold'
                  : 'text-[#C9BFAC] hover:text-[#FFF5C2]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Releases */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((rel) => {
          const isThisPlaying = audioEngine.isPlaying && currentPlayingId === rel.id;

          return (
            <div
              key={rel.id}
              className="group relative rounded-2xl glass-panel-subtle p-4 border border-[#D4AF37]/20 hover:border-[#D4AF37]/60 transition-all duration-300 flex flex-col justify-between"
            >
              <div>
                {/* Artwork with play overlay */}
                <div className="relative aspect-square rounded-xl overflow-hidden mb-3 bg-[#120E0A]">
                  <img
                    src={rel.cover}
                    alt={rel.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080706]/90 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />

                  {/* Play Button Overlay */}
                  <button
                    onClick={() => handlePlayRelease(rel)}
                    className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#D4AF37] flex items-center justify-center text-[#080706] shadow-xl transform hover:scale-110 transition-transform">
                      {isThisPlaying ? (
                        <Pause className="w-5 h-5 fill-[#080706]" />
                      ) : (
                        <Play className="w-5 h-5 fill-[#080706] translate-x-0.5" />
                      )}
                    </div>
                  </button>

                  {/* Catalog Badge */}
                  <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded font-mono text-[9px] tracking-widest text-[#FFF5C2] bg-[#080706]/75 border border-[#D4AF37]/30">
                    {rel.cat}
                  </div>

                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono text-[#D4AF37]">
                    <span>{rel.bpm} BPM</span>
                    <span>{rel.key}</span>
                  </div>
                </div>

                {/* Release Meta */}
                <h3 className="font-cinzel text-base font-bold text-[#FFF5C2] group-hover:text-[#F3E5AB] transition-colors">
                  {rel.title}
                </h3>
                <p className="text-xs text-[#D4AF37]/90 font-medium mb-2">{rel.artist}</p>
                <p className="text-[11px] text-[#A89F8B] line-clamp-2 leading-relaxed mb-3">
                  {rel.description}
                </p>
              </div>

              {/* Links & Action */}
              <div className="pt-3 border-t border-[#D4AF37]/15 flex items-center justify-between text-[10px]">
                <span className="font-mono text-[#736B5E]">{rel.genre}</span>
                <div className="flex items-center gap-2">
                  <a
                    href={rel.beatport}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#D4AF37] hover:underline flex items-center gap-1"
                  >
                    <span>Beatport</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  <span className="text-[#736B5E]">•</span>
                  <a
                    href={rel.bandcamp}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#D4AF37] hover:underline flex items-center gap-1"
                  >
                    <span>Bandcamp</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 3. NOMADS: Artist Roster & Residents
// ----------------------------------------------------
function NomadsModal() {
  const artists = [
    {
      name: 'Tengri Waves',
      origin: 'Kazan, Tatarstan',
      role: 'Founding Resident',
      bio: 'Pioneer of the Volga Sound, weaving ancient Bulgarian motifs, flute melodies and driving desert tech.',
      genres: 'Organic House · Melodic Tribal',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80'
    },
    {
      name: 'Altai Dreams',
      origin: 'Barnaul, Altai',
      role: 'Master of Strings',
      bio: 'Classical multi-instrumentalist who bridges mountain throat-singing with deep analog synthesis.',
      genres: 'Downtempo · Ceremonial',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80'
    },
    {
      name: 'Volga Nomad',
      origin: 'Samara Bend',
      role: 'Resident Producer',
      bio: 'Crafting hypnotic 4/4 tribal rhythms infused with river folklore and resonant frame drum recordings.',
      genres: 'Desert Tech · Organic',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80'
    },
    {
      name: 'Miras & Shamanic Pulse',
      origin: 'Istanbul / Kazan',
      role: 'Duo Residents',
      bio: 'Transcontinental soundscapes exploring the mystical poetry of Rumi and nomadic dance rites.',
      genres: 'Spiritual Electronica',
      avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80'
    }
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <span className="text-[11px] font-mono tracking-widest text-[#D4AF37] uppercase">
          Citadel Roster
        </span>
        <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider">
          THE NOMADS
        </h2>
        <p className="text-xs sm:text-sm text-[#A89F8B] font-cormorant italic text-lg mt-1">
          "The guardians of frequency, carrying the torch across continents and sacred gatherings."
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {artists.map((art) => (
          <div
            key={art.name}
            className="rounded-2xl glass-panel-subtle p-5 border border-[#D4AF37]/20 hover:border-[#D4AF37]/50 transition-all flex gap-4 items-start"
          >
            <img
              src={art.avatar}
              alt={art.name}
              className="w-20 h-20 rounded-2xl object-cover border border-[#D4AF37]/30 flex-shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-cinzel text-base font-bold text-[#FFF5C2] truncate">
                  {art.name}
                </span>
                <span className="text-[9px] font-mono tracking-widest text-[#D4AF37] px-2 py-0.5 rounded bg-[#1C1712] border border-[#D4AF37]/20 whitespace-nowrap">
                  {art.role}
                </span>
              </div>
              <span className="text-[10px] font-mono text-[#A89F8B] mb-2">{art.origin}</span>
              <p className="text-xs text-[#C9BFAC] leading-relaxed mb-3 line-clamp-3">
                {art.bio}
              </p>
              <span className="text-[10px] font-mono text-[#D4AF37]/80">{art.genres}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 4. RITUALS: Showcases & Gatherings
// ----------------------------------------------------
function RitualsModal() {
  const events = [
    {
      title: 'Kazan Kremlin Nights: Solstice Ritual',
      date: 'June 21, 2027',
      location: 'Kazan Citadel Open Air · Volga Embankment',
      time: '20:00 — Sunrise',
      desc: '12-hour open air gathering beneath the ancient minarets featuring full label live roster and ceremonial tea tents.',
      status: 'RSVP Open'
    },
    {
      title: 'Cappadocia Sunrise Gathering',
      date: 'August 14–16, 2027',
      location: 'Red Valley · Cappadocia, Turkey',
      time: 'Dusk till Dawn',
      desc: 'Intimate cave sanctuary festival with floating hot-air balloons and deep organic downtempo.',
      status: 'Waitlist'
    },
    {
      title: 'Nomad Gathering: Dubai Desert Mirage',
      date: 'November 2027',
      location: 'Al Qudra Dunes · UAE',
      time: 'Sunset to 06:00',
      desc: 'Bedouin carpets, desert campfires, and quadraphonic sound system in the heart of the golden sands.',
      status: 'Announced'
    }
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <span className="text-[11px] font-mono tracking-widest text-[#D4AF37] uppercase">
          Live Gatherings & Showcases
        </span>
        <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider">
          THE RITUALS
        </h2>
        <p className="text-xs sm:text-sm text-[#A89F8B] font-cormorant italic text-lg mt-1">
          "Where the music leaves the recorded medium and becomes a communal trance."
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {events.map((ev) => (
          <div
            key={ev.title}
            className="p-5 rounded-2xl glass-panel-subtle border border-[#D4AF37]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex flex-col gap-1.5 max-w-xl">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-mono text-[#D4AF37] px-2.5 py-0.5 rounded bg-[#1C1712] border border-[#D4AF37]/30">
                  {ev.date}
                </span>
                <span className="text-xs text-[#A89F8B] flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#D4AF37]" />
                  {ev.location}
                </span>
              </div>
              <h3 className="font-cinzel text-base font-bold text-[#FFF5C2]">{ev.title}</h3>
              <p className="text-xs text-[#C9BFAC]">{ev.desc}</p>
            </div>

            <button
              onClick={() => alert(`RSVP registered for: ${ev.title}. Welcome to the ritual.`)}
              className="px-5 py-2.5 rounded-xl font-cinzel text-xs font-semibold text-[#080706] bg-gradient-to-r from-[#F3E5AB] to-[#D4AF37] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap flex-shrink-0"
            >
              {ev.status}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 5. ORDA RADIO: Continuous Stream Modal
// ----------------------------------------------------
function RadioModal() {
  const isPlayingRadio =
    audioEngine.isPlaying && audioEngine.tracks[audioEngine.currentTrackIndex]?.cat === 'ZO-LIVE';

  const handleToggleRadio = () => {
    const radioIdx = audioEngine.tracks.findIndex((t) => t.cat === 'ZO-LIVE');
    if (radioIdx !== -1) {
      if (isPlayingRadio) {
        audioEngine.pause();
      } else {
        audioEngine.playTrack(radioIdx);
      }
    }
  };

  return (
    <div className="flex flex-col items-center text-center py-6 gap-6 max-w-lg mx-auto">
      <div className="relative">
        <div className="absolute -inset-6 bg-[#D4AF37]/20 rounded-full blur-2xl animate-pulse" />
        <div className="w-24 h-24 rounded-full glass-panel border border-[#D4AF37] flex items-center justify-center">
          <Radio className="w-10 h-10 text-[#F3E5AB] animate-pulse" />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="font-mono text-xs text-emerald-400 tracking-widest uppercase">
            BROADCASTING FROM THE CITADEL
          </span>
        </div>
        <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider">
          ORDA RADIO 24/7
        </h2>
        <p className="text-xs sm:text-sm text-[#A89F8B] font-cormorant italic text-lg mt-2">
          "Continuous unreleased organic house mixes, desert ambient and sacred field recordings from the Silk Road."
        </p>
      </div>

      <button
        onClick={handleToggleRadio}
        className="px-8 py-3.5 rounded-full font-cinzel text-xs font-bold tracking-widest text-[#080706] bg-gradient-to-r from-[#F3E5AB] via-[#D4AF37] to-[#AA7C11] hover:brightness-110 transition-all flex items-center gap-2 shadow-xl cursor-pointer"
      >
        {isPlayingRadio ? (
          <>
            <Pause className="w-4 h-4 fill-[#080706]" />
            PAUSE LIVE TRANSMISSION
          </>
        ) : (
          <>
            <Play className="w-4 h-4 fill-[#080706]" />
            LISTEN TO LIVE STREAM
          </>
        )}
      </button>

      <div className="text-[11px] font-mono text-[#D4AF37]/60">
        Live listeners: 1,482 Nomads worldwide · 320 kbps High Definition Audio
      </div>
    </div>
  );
}

// ----------------------------------------------------
// 6. SECRET DUBPLATE: Easter Egg VIP Dub
// ----------------------------------------------------
function DubplateModal() {
  const [unlocked, setUnlocked] = useState(false);

  const handlePlayDubplate = () => {
    const secretIdx = audioEngine.tracks.findIndex((t) => t.cat === 'ZO-DUB-00');
    if (secretIdx !== -1) {
      audioEngine.playTrack(secretIdx);
      setUnlocked(true);
      confetti({
        particleCount: 50,
        spread: 80,
        colors: ['#D4AF37', '#FFF5C2']
      });
    }
  };

  return (
    <div className="flex flex-col items-center text-center py-6 gap-6 max-w-lg mx-auto">
      <div className="relative">
        <BrandLogo size={80} glow={true} glowIntensity="high" bassReact={true} />
      </div>

      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[10px] font-mono uppercase tracking-widest mb-2">
          <Lock className="w-3 h-3 text-amber-400" />
          Vault Guardian Easter Egg
        </div>
        <h2 className="font-cinzel text-2xl sm:text-3xl font-bold text-[#FFF5C2] tracking-wider">
          SECRET DUBPLATE
        </h2>
        <p className="text-xs sm:text-sm text-[#A89F8B] font-cormorant italic text-lg mt-2">
          "You discovered the Horseman on the bazaar square. This unreleased dubplate is reserved exclusively for secret citadel gatherings."
        </p>
      </div>

      <div className="p-5 rounded-2xl glass-panel-subtle border border-[#D4AF37]/40 w-full text-left flex flex-col gap-2">
        <span className="text-[10px] font-mono text-[#D4AF37] uppercase">Catalog Code: ZO-DUB-00</span>
        <h4 className="font-cinzel text-base font-bold text-[#FFF5C2]">
          Dragonfire Ritual (Unreleased VIP Mix)
        </h4>
        <span className="text-xs text-[#A89F8B]">Khan & Shaman · 124 BPM · D minor</span>
      </div>

      <button
        onClick={handlePlayDubplate}
        className="px-8 py-3.5 rounded-full font-cinzel text-xs font-bold tracking-widest text-[#080706] bg-gradient-to-r from-[#F3E5AB] via-[#D4AF37] to-[#AA7C11] hover:brightness-110 transition-all flex items-center gap-2 shadow-xl cursor-pointer"
      >
        <Play className="w-4 h-4 fill-[#080706]" />
        PLAY SECRET DUBPLATE IN PLAYER
      </button>

      {unlocked && (
        <span className="text-xs text-[#F3E5AB] animate-pulse">
          ✓ Loaded into Citadel Bottom Player. Enjoy the ceremony.
        </span>
      )}
    </div>
  );
}
