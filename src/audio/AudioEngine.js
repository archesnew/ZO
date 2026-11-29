// Web Audio API Engine for Zolotaya Orda
// Handles ambient wind/water drone synthesis + interactive ethno-downtempo generative music player

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.isInitialized = false;

    // Ambient state
    this.ambientGain = null;
    this.ambientFilter = null;
    this.ambientNoise = null;
    this.isAmbientActive = false;
    this.ambientVolume = 0.35;

    // Music playback state
    this.isPlaying = false;
    this.currentTrackIndex = 0;
    this.playbackTime = 0;
    this.trackDuration = 224; // standard 3:44 duration
    this.musicGain = null;
    this.musicVolume = 0.8;
    this.analyser = null;

    // Synth sequencer intervals
    this.sequenceTimer = null;
    this.playbackInterval = null;
    this.listeners = new Set();

    // Track Catalog
    this.tracks = [
      {
        id: 'zo-001',
        title: 'Zoloto Stepey (Golden Steppes)',
        artist: 'Tengri Waves ft. Miras',
        cat: 'ZO-001',
        bpm: 118,
        key: 'D min',
        genre: 'Organic House',
        duration: 236,
        cover: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=300&auto=format&fit=crop&q=80',
        desc: 'Deep hypnotic desert groove with organic morin khuur strings and warm analog sub-bass.'
      },
      {
        id: 'zo-002',
        title: 'Citadel Mirage',
        artist: 'Altai Dreams',
        cat: 'ZO-002',
        bpm: 104,
        key: 'G min',
        genre: 'Downtempo',
        duration: 278,
        cover: 'https://images.unsplash.com/photo-1509114397022-ed747cca3f65?w=300&auto=format&fit=crop&q=80',
        desc: 'Meditative silk road melodies woven with ambient tribal textures and ceremonial chimes.'
      },
      {
        id: 'zo-003',
        title: 'Karakorum Nights',
        artist: 'Volga Nomad',
        cat: 'ZO-003',
        bpm: 122,
        key: 'A min',
        genre: 'Melodic Organic',
        duration: 312,
        cover: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=300&auto=format&fit=crop&q=80',
        desc: 'Nocturnal electronica driven by frame drums, resonant plucks and expansive spatial delays.'
      },
      {
        id: 'zo-radio',
        title: 'Orda Radio: Silk Road 24/7',
        artist: 'Zolotaya Orda Curated Stream',
        cat: 'ZO-LIVE',
        bpm: 112,
        key: 'Modal',
        genre: 'Continuous Mix',
        duration: 9999,
        cover: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=300&auto=format&fit=crop&q=80',
        desc: 'Endless generative ambient stream broadcasting live from the floating citadel.'
      },
      {
        id: 'zo-secret',
        title: 'Secret Dubplate: Dragonfire Ritual',
        artist: 'Khan & Shaman (Unreleased VIP)',
        cat: 'ZO-DUB-00',
        bpm: 124,
        key: 'D min',
        duration: 254,
        cover: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=80',
        desc: 'Exclusive unreleased dubplate reserved for the guardians of the citadel.'
      }
    ];
  }

  // Initialize Web Audio Context upon first user gesture
  init() {
    if (this.isInitialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master analyzer for visualizer
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;

      // Master music gain node
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.musicVolume, this.ctx.currentTime);
      this.musicGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Setup ambient generator
      this.setupAmbientGenerator();

      this.isInitialized = true;
      this.notify();
    } catch (err) {
      console.warn('Web Audio initialization error:', err);
    }
  }

  setupAmbientGenerator() {
    if (!this.ctx) return;

    // Create pink noise buffer (wind + water spray simulation)
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      output[i] *= 0.035; // calibrate level
      b6 = white * 0.115926;
    }

    this.ambientNoise = this.ctx.createBufferSource();
    this.ambientNoise.buffer = noiseBuffer;
    this.ambientNoise.loop = true;

    // Resonant bandpass filter simulating mountain breeze and waterfall canyon
    this.ambientFilter = this.ctx.createBiquadFilter();
    this.ambientFilter.type = 'bandpass';
    this.ambientFilter.frequency.setValueAtTime(420, this.ctx.currentTime);
    this.ambientFilter.Q.setValueAtTime(1.8, this.ctx.currentTime);

    // Warm sub-drone oscillator (73.4Hz - D2)
    const droneOsc = this.ctx.createOscillator();
    droneOsc.type = 'sine';
    droneOsc.frequency.setValueAtTime(73.416, this.ctx.currentTime); // D2

    const droneGain = this.ctx.createGain();
    droneGain.gain.setValueAtTime(0.04, this.ctx.currentTime);
    droneOsc.connect(droneGain);

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(0, this.ctx.currentTime);

    // Routing
    this.ambientNoise.connect(this.ambientFilter);
    this.ambientFilter.connect(this.ambientGain);
    droneGain.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);

    this.ambientNoise.start(0);
    droneOsc.start(0);
  }

  // Modulate ambient sound based on cursor movement
  modulateAmbient(normX, normY) {
    if (!this.ctx || !this.ambientFilter || !this.isAmbientActive) return;
    try {
      // Map cursor X to frequency sweep (280Hz - 750Hz)
      const targetFreq = 280 + normX * 470;
      // Map cursor Y to Q resonance (1.2 - 2.8)
      const targetQ = 1.2 + (1 - normY) * 1.6;

      this.ambientFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.2);
      this.ambientFilter.Q.setTargetAtTime(targetQ, this.ctx.currentTime, 0.2);
    } catch {
      // ignore
    }
  }

  toggleAmbient(forceState) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this.isAmbientActive = forceState !== undefined ? forceState : !this.isAmbientActive;

    const targetGain = this.isAmbientActive ? (this.isPlaying ? this.ambientVolume * 0.25 : this.ambientVolume) : 0;
    this.ambientGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.8);
    this.notify();
  }

  // Generative music synthesizer for organic house / downtempo
  startSynthesizer() {
    if (!this.ctx) return;
    this.stopSynthesizer();

    const currentTrack = this.tracks[this.currentTrackIndex];
    const bpm = currentTrack.bpm || 116;
    const stepDuration = 60 / bpm / 2; // 8th note

    // Ethno scale frequencies (D minor pentatonic / Dorian: D, F, G, A, C)
    const scale = [146.83, 174.61, 196.00, 220.00, 261.63, 293.66, 349.23, 392.00, 440.00];
    let step = 0;

    const scheduleStep = () => {
      if (!this.isPlaying || !this.ctx) return;

      const now = this.ctx.currentTime;

      // 1. Organic Frame Drum / Deep Kick on beats 1 and 3 (step % 4 === 0)
      if (step % 4 === 0) {
        const kickOsc = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kickOsc.frequency.setValueAtTime(120, now);
        kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.24);

        kickGain.gain.setValueAtTime(0.55, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        kickOsc.connect(kickGain);
        kickGain.connect(this.musicGain);

        kickOsc.start(now);
        kickOsc.stop(now + 0.35);
      }

      // 2. Shaker / Sand texture on off-beats
      if (step % 2 === 1) {
        const shaker = this.ctx.createOscillator();
        const shakerGain = this.ctx.createGain();
        const shakerFilter = this.ctx.createBiquadFilter();

        shakerFilter.type = 'highpass';
        shakerFilter.frequency.setValueAtTime(5000, now);

        shaker.type = 'sawtooth';
        shaker.frequency.setValueAtTime(1000 + Math.random() * 500, now);

        shakerGain.gain.setValueAtTime(0.025, now);
        shakerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

        shaker.connect(shakerFilter);
        shakerFilter.connect(shakerGain);
        shakerGain.connect(this.musicGain);

        shaker.start(now);
        shaker.stop(now + 0.08);
      }

      // 3. Sub Bass groove
      if (step % 4 === 0 || step % 8 === 6) {
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        const bassFilter = this.ctx.createBiquadFilter();

        bassFilter.type = 'lowpass';
        bassFilter.frequency.setValueAtTime(220, now);

        const bassNotes = [73.42, 65.41, 87.31, 73.42]; // D2, C2, F2, D2
        const note = bassNotes[Math.floor(step / 8) % bassNotes.length];

        bassOsc.type = 'sawtooth';
        bassOsc.frequency.setValueAtTime(note, now);

        bassGain.gain.setValueAtTime(0.22, now);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + stepDuration * 1.8);

        bassOsc.connect(bassFilter);
        bassFilter.connect(bassGain);
        bassGain.connect(this.musicGain);

        bassOsc.start(now);
        bassOsc.stop(now + stepDuration * 2);
      }

      // 4. Melodic Pluck / Morin Khuur Lead
      if (Math.random() > 0.45 && (step % 2 === 0 || step % 3 === 0)) {
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        const leadFilter = this.ctx.createBiquadFilter();

        leadFilter.type = 'bandpass';
        leadFilter.frequency.setValueAtTime(800 + (step % 8) * 120, now);
        leadFilter.Q.setValueAtTime(3.5, now);

        const randomNote = scale[Math.floor(Math.random() * scale.length)];
        leadOsc.type = 'sine';
        leadOsc.frequency.setValueAtTime(randomNote, now);

        leadGain.gain.setValueAtTime(0.12, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        leadOsc.connect(leadFilter);
        leadFilter.connect(leadGain);
        leadGain.connect(this.musicGain);

        leadOsc.start(now);
        leadOsc.stop(now + 0.45);
      }

      step++;
    };

    this.sequenceTimer = setInterval(scheduleStep, stepDuration * 1000);

    // Track timer
    this.playbackInterval = setInterval(() => {
      this.playbackTime += 1;
      if (this.playbackTime >= currentTrack.duration) {
        this.nextTrack();
      }
      this.notify();
    }, 1000);
  }

  stopSynthesizer() {
    if (this.sequenceTimer) {
      clearInterval(this.sequenceTimer);
      this.sequenceTimer = null;
    }
    if (this.playbackInterval) {
      clearInterval(this.playbackInterval);
      this.playbackInterval = null;
    }
  }

  playTrack(index) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    if (index >= 0 && index < this.tracks.length) {
      this.currentTrackIndex = index;
    }
    this.isPlaying = true;
    this.playbackTime = 0;

    // Smoothly duck ambient if active
    if (this.isAmbientActive && this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(this.ambientVolume * 0.2, this.ctx.currentTime, 0.6);
    }

    this.startSynthesizer();
    this.notify();
  }

  pause() {
    this.isPlaying = false;
    this.stopSynthesizer();

    // Restore ambient gain if active
    if (this.isAmbientActive && this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.ambientVolume, this.ctx.currentTime, 0.8);
    }

    this.notify();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.playTrack(this.currentTrackIndex);
    }
  }

  nextTrack() {
    const nextIdx = (this.currentTrackIndex + 1) % this.tracks.length;
    this.playTrack(nextIdx);
  }

  prevTrack() {
    const prevIdx = (this.currentTrackIndex - 1 + this.tracks.length) % this.tracks.length;
    this.playTrack(prevIdx);
  }

  seek(seconds) {
    this.playbackTime = Math.max(0, Math.min(seconds, this.tracks[this.currentTrackIndex].duration));
    this.notify();
  }

  setVolume(vol) {
    this.musicVolume = vol;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.1);
    }
    this.notify();
  }

  getFrequencyData() {
    if (!this.analyser) return new Uint8Array(16);
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    return data;
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify() {
    const state = {
      isInitialized: this.isInitialized,
      isAmbientActive: this.isAmbientActive,
      isPlaying: this.isPlaying,
      currentTrack: this.tracks[this.currentTrackIndex],
      currentTrackIndex: this.currentTrackIndex,
      playbackTime: this.playbackTime,
      musicVolume: this.musicVolume,
      tracks: this.tracks
    };
    this.listeners.forEach(cb => cb(state));
  }
}

export const audioEngine = new AudioEngine();
