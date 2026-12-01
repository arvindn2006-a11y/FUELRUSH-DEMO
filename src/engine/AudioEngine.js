const ENGINE_PROFILES = {
  muscle_v8: { baseFreq: 38, maxFreq: 165, waveA: 'sawtooth', waveB: 'square', detune: 9, filterHz: 420, turbo: 0.1 },
  twin_turbo_v8: { baseFreq: 48, maxFreq: 215, waveA: 'sawtooth', waveB: 'triangle', detune: 14, filterHz: 620, turbo: 0.85 },
  flat6_rasp: { baseFreq: 55, maxFreq: 245, waveA: 'sawtooth', waveB: 'sawtooth', detune: 19, filterHz: 780, turbo: 0.35 },
  v10_screamer: { baseFreq: 64, maxFreq: 310, waveA: 'sawtooth', waveB: 'sawtooth', detune: 7, filterHz: 980, turbo: 0.2 },
  v12_hyper: { baseFreq: 70, maxFreq: 345, waveA: 'sawtooth', waveB: 'square', detune: 11, filterHz: 1120, turbo: 0.55 },
  hybrid_hyper: { baseFreq: 58, maxFreq: 290, waveA: 'triangle', waveB: 'sawtooth', detune: 5, filterHz: 900, turbo: 1.0 }
};

function makeDistortionCurve(amount = 24) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.settings = {
      masterVolume: 0.85,
      musicVolume: 0.55,
      engineVolume: 0.85,
      sfxVolume: 0.9,
      muted: false
    };

    this.engineNodes = null;
    this.noiseBuffer = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicPlaying = false;
    this.currentProfile = 'twin_turbo_v8';
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.ctx) return;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, this.ctx.currentTime, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.28, this.ctx.currentTime, 0.05);
    this.engineMasterGain.gain.setTargetAtTime(this.settings.engineVolume * 0.42, this.ctx.currentTime, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.7, this.ctx.currentTime, 0.04);
  }

  ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.engineMasterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.engineMasterGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise
    const bufSize = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.applySettings(this.settings);
    return true;
  }

  async unlock() {
    if (!this.ensureContext()) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.unlocked = this.ctx.state === 'running';
    return this.unlocked;
  }

  startEngine(profileName = 'twin_turbo_v8') {
    if (!this.ensureContext()) return;
    this.stopEngine();
    this.currentProfile = profileName;
    const prof = ENGINE_PROFILES[profileName] || ENGINE_PROFILES.twin_turbo_v8;
    const now = this.ctx.currentTime;

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const turboOsc = this.ctx.createOscillator();

    oscA.type = prof.waveA;
    oscB.type = prof.waveB;
    oscB.detune.value = prof.detune;
    subOsc.type = 'sine';
    turboOsc.type = 'sine';

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(18);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = prof.filterHz;
    filter.Q.value = 3.2;

    const engGain = this.ctx.createGain();
    engGain.gain.setValueAtTime(0.001, now);
    engGain.gain.linearRampToValueAtTime(0.45, now + 0.15);

    const turboGain = this.ctx.createGain();
    turboGain.gain.value = 0.0;

    // Continuous tyre screech + wind + nitro noise channels
    const tyreNoise = this.ctx.createBufferSource();
    tyreNoise.buffer = this.noiseBuffer;
    tyreNoise.loop = true;
    const tyreFilter = this.ctx.createBiquadFilter();
    tyreFilter.type = 'bandpass';
    tyreFilter.frequency.value = 1350;
    tyreFilter.Q.value = 5.5;
    const tyreGain = this.ctx.createGain();
    tyreGain.gain.value = 0;

    const nitroNoise = this.ctx.createBufferSource();
    nitroNoise.buffer = this.noiseBuffer;
    nitroNoise.loop = true;
    const nitroFilter = this.ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 1.1;
    const nitroGain = this.ctx.createGain();
    nitroGain.gain.value = 0;

    const windNoise = this.ctx.createBufferSource();
    windNoise.buffer = this.noiseBuffer;
    windNoise.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;

    oscA.connect(shaper);
    oscB.connect(shaper);
    subOsc.connect(filter);
    shaper.connect(filter);
    filter.connect(engGain);
    engGain.connect(this.engineMasterGain);

    turboOsc.connect(turboGain);
    turboGain.connect(this.engineMasterGain);

    tyreNoise.connect(tyreFilter);
    tyreFilter.connect(tyreGain);
    tyreGain.connect(this.sfxGain);

    nitroNoise.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(this.sfxGain);

    windNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.sfxGain);

    oscA.start(now);
    oscB.start(now);
    subOsc.start(now);
    turboOsc.start(now);
    tyreNoise.start(now);
    nitroNoise.start(now);
    windNoise.start(now);

    this.engineNodes = {
      prof, oscA, oscB, subOsc, turboOsc, filter, engGain, turboGain,
      tyreNoise, tyreGain, nitroNoise, nitroGain, windNoise, windGain
    };
  }

  updateEngine({ rpm = 1500, speedRatio = 0, throttle = false, nitro = false, driftIntensity = 0, raining = false }) {
    if (!this.engineNodes || !this.ctx) return;
    const n = this.engineNodes;
    const p = n.prof;
    const now = this.ctx.currentTime;

    const rpmNorm = Math.max(0, Math.min(1, (rpm - 1000) / 8000));
    const freq = p.baseFreq + rpmNorm * (p.maxFreq - p.baseFreq) * (nitro ? 1.16 : 1.0);

    n.oscA.frequency.setTargetAtTime(freq, now, 0.04);
    n.oscB.frequency.setTargetAtTime(freq * 1.5, now, 0.04);
    n.subOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
    n.filter.frequency.setTargetAtTime(p.filterHz * (0.65 + rpmNorm * 1.5 + (throttle ? 0.35 : 0)), now, 0.05);
    n.engGain.gain.setTargetAtTime(0.28 + (throttle ? 0.26 : 0.04) + rpmNorm * 0.16, now, 0.05);

    // Turbo spool / hybrid whine
    const turboFreq = 650 + rpmNorm * 2200 + speedRatio * 900;
    n.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.06);
    n.turboGain.gain.setTargetAtTime(p.turbo * (throttle ? 0.065 : 0.015) * rpmNorm, now, 0.06);

    // Tyre screech
    n.tyreGain.gain.setTargetAtTime(Math.min(0.45, driftIntensity * 0.38), now, 0.04);

    // Nitro roar
    n.nitroGain.gain.setTargetAtTime(nitro ? 0.34 : 0.0, now, 0.05);

    // Wind & rain road ambience
    const ambGain = Math.min(0.22, speedRatio * 0.14 + (raining ? 0.08 : 0));
    n.windGain.gain.setTargetAtTime(ambGain, now, 0.08);
  }

  stopEngine() {
    if (!this.engineNodes) return;
    const n = this.engineNodes;
    try {
      n.oscA.stop();
      n.oscB.stop();
      n.subOsc.stop();
      n.turboOsc.stop();
      n.tyreNoise.stop();
      n.nitroNoise.stop();
      n.windNoise.stop();
    } catch {
      // Ignore already stopped
    }
    this.engineNodes = null;
  }

  playGearShift() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playFuelPickup() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.22, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.19);
    });
  }

  playFuelStation() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.28, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.26);
    });
  }

  playNitroPad() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  playCollision(intensity = 1.0) {
    if (!this.ctx || !this.unlocked || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(90, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * Math.min(1, intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.32);
  }

  playCountdown(isGo = false) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGo ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.38 : 0.16));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.4 : 0.18));
  }

  playIntroRev() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(55, now);
    osc1.frequency.exponentialRampToValueAtTime(240, now + 1.1);
    osc1.frequency.exponentialRampToValueAtTime(110, now + 1.8);
    osc2.frequency.setValueAtTime(82, now);
    osc2.frequency.exponentialRampToValueAtTime(360, now + 1.1);
    osc2.frequency.exponentialRampToValueAtTime(165, now + 1.8);

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(300, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 1.1);

    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

    osc1.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.engineMasterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 2.05);
    osc2.stop(now + 2.05);
  }

  playWin() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      g.gain.setValueAtTime(0.28, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.5);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.52);
    });
  }

  playLose() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [320, 260, 195].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      g.gain.setValueAtTime(0.2, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.35);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.36);
    });
  }

  playUiClick() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playThunder() {
    if (!this.ctx || !this.unlocked || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(180, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 1.6);
  }

  startMusic() {
    if (this.musicPlaying) return;
    if (!this.ensureContext()) return;
    this.musicPlaying = true;
    const bassNotes = [55, 55, 65.41, 55, 73.42, 73.42, 65.41, 49];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || !this.unlocked || this.settings.muted || this.settings.musicVolume <= 0.01) return;
      const now = this.ctx.currentTime;
      const note = bassNotes[this.musicStep % bassNotes.length];
      this.musicStep++;

      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(360, now);
      filt.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }, 220);
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new AudioEngine();

