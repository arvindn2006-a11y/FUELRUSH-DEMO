/**
 * Multi-Layer Procedural Web Audio Engine & Exhaust Synthesizer.
 * Uses custom PeriodicWave harmonic tables per cylinder architecture (Muscle V8,
 * Twin-Turbo V8, Flat-6, V10 Screamer, V12 Hyper, Hybrid Electric), separate
 * Engine Intake & Exhaust Resonance buses, asymmetric soft-clipping exhaust
 * saturation, idle cam-lope modulation, deceleration overrun crackles, turbo
 * spool + blow-off flutter, gear-shift bark, nitro jet thrust, tyre screech,
 * road/rain ambience, and independent Master / Engine / Exhaust / Music / SFX controls.
 */
const ENGINE_PROFILES = {
  muscle_v8: {
    baseFreq: 32, maxFreq: 145, pitchScale: 0.78, useAlt: false,
    harmonics: [0, 1.0, 0.85, 0.42, 0.65, 0.25, 0.45, 0.18, 0.22],
    exhaustHz: 260, intakeHz: 680, drive: 26, lopeHz: 8.5, turbo: 0.08, ev: 0.0, crackle: 0.9
  },
  twin_turbo_v8: {
    baseFreq: 40, maxFreq: 195, pitchScale: 0.94, useAlt: false,
    harmonics: [0, 0.9, 1.0, 0.55, 0.72, 0.35, 0.48, 0.28, 0.16],
    exhaustHz: 330, intakeHz: 1050, drive: 20, lopeHz: 6.5, turbo: 0.92, ev: 0.0, crackle: 0.75
  },
  flat6_rasp: {
    baseFreq: 46, maxFreq: 225, pitchScale: 1.04, useAlt: true,
    harmonics: [0, 0.7, 0.6, 1.0, 0.45, 0.55, 0.78, 0.32, 0.42],
    exhaustHz: 380, intakeHz: 1350, drive: 18, lopeHz: 5.0, turbo: 0.35, ev: 0.0, crackle: 0.8
  },
  v10_screamer: {
    baseFreq: 52, maxFreq: 278, pitchScale: 1.18, useAlt: true,
    harmonics: [0, 0.6, 0.8, 0.5, 0.4, 1.0, 0.5, 0.35, 0.65],
    exhaustHz: 440, intakeHz: 1650, drive: 15, lopeHz: 4.0, turbo: 0.15, ev: 0.0, crackle: 0.65
  },
  v12_hyper: {
    baseFreq: 58, maxFreq: 310, pitchScale: 1.28, useAlt: false,
    harmonics: [0, 0.7, 0.9, 0.65, 0.55, 0.7, 1.0, 0.45, 0.55],
    exhaustHz: 500, intakeHz: 1900, drive: 14, lopeHz: 3.5, turbo: 0.48, ev: 0.0, crackle: 0.85
  },
  hybrid_hyper: {
    baseFreq: 48, maxFreq: 255, pitchScale: 1.12, useAlt: true,
    harmonics: [0, 0.85, 0.95, 0.5, 0.65, 0.45, 0.55, 0.3, 0.2],
    exhaustHz: 360, intakeHz: 1400, drive: 14, lopeHz: 4.0, turbo: 0.65, ev: 0.95, crackle: 0.45
  }
};

function makeWarmExhaustCurve(drive = 18) {
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Asymmetric soft-clipping for natural combustion warmth without harsh buzz
    const biased = x + 0.08 * x * x;
    curve[i] = Math.tanh(biased * (1 + drive * 0.14));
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
      exhaustVolume: 0.90,
      sfxVolume: 0.90,
      muted: false
    };

    this.engineNodes = null;
    this.samplePacks = new Map(); // profileName -> { idle, low, mid, high, shift, crackle, blowoff } AudioBuffers
    this.activeSampleNodes = null;
    this.noiseBuffer = null;
    this.waveCache = new Map();
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicPlaying = false;
    this.lastThrottle = false;
    this.crackleCooldown = 0;
  }

  async preloadRecordedAudio(onProgress) {
    if (!this.ensureContext()) return;
    if (this.samplePacks.has('core_recorded')) return;

    const urls = {
      rpm0: './audio/engine_rpm_0.wav',
      rpm1: './audio/engine_rpm_1.wav',
      rpm2: './audio/engine_rpm_2.wav',
      rpm3: './audio/engine_rpm_3.wav',
      rpm4: './audio/engine_rpm_4.wav',
      rpm5: './audio/engine_rpm_5.wav',
      start: './audio/engine_start.mp3'
    };

    const entries = Object.entries(urls);
    const decoded = {};
    let done = 0;
    for (const [key, url] of entries) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Missing recorded engine audio: ${url}`);
      const ab = await res.arrayBuffer();
      decoded[key] = await this.ctx.decodeAudioData(ab);
      done += 1;
      onProgress?.(done / entries.length, url.split('/').pop());
    }
    this.samplePacks.set('core_recorded', decoded);
  }

  async loadEngineSamplePack(profileName, urls) {
    if (!this.ensureContext()) return;
    const decoded = {};
    for (const [key, url] of Object.entries(urls)) {
      if (!url) continue;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch audio stem ${url}`);
      const ab = await res.arrayBuffer();
      decoded[key] = await this.ctx.decodeAudioData(ab);
    }
    this.samplePacks.set(profileName, decoded);
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.musicGain.gain.setTargetAtTime((this.settings.musicVolume ?? 0.55) * 0.25, now, 0.05);
    this.engineMasterGain.gain.setTargetAtTime((this.settings.engineVolume ?? 0.85) * 0.45, now, 0.04);
    this.exhaustMasterGain.gain.setTargetAtTime((this.settings.exhaustVolume ?? 0.90) * 0.62, now, 0.04);
    this.sfxGain.gain.setTargetAtTime((this.settings.sfxVolume ?? 0.90) * 0.72, now, 0.04);
  }

  ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.engineMasterGain = this.ctx.createGain();
    this.exhaustMasterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    // Gentle master compressor prevents clipping when exhaust + nitro + collisions stack
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;

    this.musicGain.connect(this.compressor);
    this.engineMasterGain.connect(this.compressor);
    this.exhaustMasterGain.connect(this.compressor);
    this.sfxGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    const bufSize = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufSize; i++) {
      // Pink-ish noise feels much warmer for exhaust roar & road rumble
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = lastOut * 2.4;
    }

    this.applySettings(this.settings);
    return true;
  }

  getEngineWave(profileName, prof) {
    if (this.waveCache.has(profileName)) return this.waveCache.get(profileName);
    const real = new Float32Array(prof.harmonics.length);
    const imag = new Float32Array(prof.harmonics);
    const wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    this.waveCache.set(profileName, wave);
    return wave;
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
    const prof = ENGINE_PROFILES[profileName] || ENGINE_PROFILES.twin_turbo_v8;
    const wave = this.getEngineWave(profileName, prof);
    const now = this.ctx.currentTime;

    // 1. Engine Intake / Combustion Layer -> Engine Bus
    const intakeOscA = this.ctx.createOscillator();
    const intakeOscB = this.ctx.createOscillator();
    intakeOscA.setPeriodicWave(wave);
    intakeOscB.setPeriodicWave(wave);
    intakeOscB.detune.value = 11;

    const intakeFilter = this.ctx.createBiquadFilter();
    intakeFilter.type = 'bandpass';
    intakeFilter.frequency.value = prof.intakeHz;
    intakeFilter.Q.value = 1.8;

    const intakeGain = this.ctx.createGain();
    intakeGain.gain.setValueAtTime(0.001, now);
    intakeGain.gain.linearRampToValueAtTime(0.45, now + 0.15);

    // 2. Deep Exhaust Resonance Layer -> Exhaust Bus
    const exhaustOsc = this.ctx.createOscillator();
    const subPulseOsc = this.ctx.createOscillator();
    exhaustOsc.setPeriodicWave(wave);
    subPulseOsc.type = 'triangle';

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeWarmExhaustCurve(prof.drive);
    shaper.oversample = '2x';

    const exhaustFilter = this.ctx.createBiquadFilter();
    exhaustFilter.type = 'lowpass';
    exhaustFilter.frequency.value = prof.exhaustHz;
    exhaustFilter.Q.value = 2.6;

    // Subtle idle cam-lope modulation
    const lopeOsc = this.ctx.createOscillator();
    lopeOsc.type = 'sine';
    lopeOsc.frequency.value = prof.lopeHz;
    const lopeGain = this.ctx.createGain();
    lopeGain.gain.value = 0.08;

    const exhaustGain = this.ctx.createGain();
    exhaustGain.gain.setValueAtTime(0.001, now);
    exhaustGain.gain.linearRampToValueAtTime(0.55, now + 0.15);

    // Filtered exhaust noise breath (airflow out of tailpipes)
    const exhaustNoise = this.ctx.createBufferSource();
    exhaustNoise.buffer = this.noiseBuffer;
    exhaustNoise.loop = true;
    const exNoiseFilt = this.ctx.createBiquadFilter();
    exNoiseFilt.type = 'lowpass';
    exNoiseFilt.frequency.value = 320;
    const exNoiseGain = this.ctx.createGain();
    exNoiseGain.gain.value = 0.08;

    // 3. Turbo Spool & Hybrid Electric Motor Layer -> Engine Bus
    const turboOsc = this.ctx.createOscillator();
    turboOsc.type = 'sine';
    const turboGain = this.ctx.createGain();
    turboGain.gain.value = 0;

    // 4. Tyre Screech, Nitro Jet, Road/Rain Wind -> SFX Bus
    const tyreNoise = this.ctx.createBufferSource();
    tyreNoise.buffer = this.noiseBuffer;
    tyreNoise.loop = true;
    const tyreFilter = this.ctx.createBiquadFilter();
    tyreFilter.type = 'bandpass';
    tyreFilter.frequency.value = 1480;
    tyreFilter.Q.value = 6.2;
    const tyreGain = this.ctx.createGain();
    tyreGain.gain.value = 0;

    const nitroNoise = this.ctx.createBufferSource();
    nitroNoise.buffer = this.noiseBuffer;
    nitroNoise.loop = true;
    const nitroFilter = this.ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 440;
    nitroFilter.Q.value = 0.9;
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

    // Routing
    intakeOscA.connect(intakeFilter);
    intakeOscB.connect(intakeFilter);
    intakeFilter.connect(intakeGain);
    intakeGain.connect(this.engineMasterGain);

    turboOsc.connect(turboGain);
    turboGain.connect(this.engineMasterGain);

    exhaustOsc.connect(shaper);
    subPulseOsc.connect(shaper);
    shaper.connect(exhaustFilter);
    exhaustFilter.connect(exhaustGain);
    lopeOsc.connect(lopeGain);
    lopeGain.connect(exhaustGain.gain);
    exhaustGain.connect(this.exhaustMasterGain);

    exhaustNoise.connect(exNoiseFilt);
    exNoiseFilt.connect(exNoiseGain);
    exNoiseGain.connect(this.exhaustMasterGain);

    tyreNoise.connect(tyreFilter);
    tyreFilter.connect(tyreGain);
    tyreGain.connect(this.sfxGain);

    nitroNoise.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(this.exhaustMasterGain);

    windNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.sfxGain);

    [intakeOscA, intakeOscB, exhaustOsc, subPulseOsc, lopeOsc, turboOsc, exhaustNoise, tyreNoise, nitroNoise, windNoise].forEach(n => n.start(now));

    const pack = this.samplePacks.get('core_recorded');
    let sampleLoops = null;
    if (pack) {
      const exhaustLowpass = this.ctx.createBiquadFilter();
      exhaustLowpass.type = 'lowpass';
      exhaustLowpass.frequency.value = prof.exhaustHz;
      exhaustLowpass.Q.value = 1.8;
      exhaustLowpass.connect(this.exhaustMasterGain);

      const intakeHighShelf = this.ctx.createBiquadFilter();
      intakeHighShelf.type = 'bandpass';
      intakeHighShelf.frequency.value = prof.intakeHz;
      intakeHighShelf.Q.value = 0.85;
      intakeHighShelf.connect(this.engineMasterGain);

      const bands = [pack.rpm0, pack.rpm1, pack.rpm2, pack.rpm3, pack.rpm4, pack.rpm5];
      sampleLoops = bands.map((buf, idx) => {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.playbackRate.value = prof.pitchScale;
        const g = this.ctx.createGain();
        g.gain.value = idx === 0 ? 0.8 : 0.0001;
        src.connect(g);
        g.connect(exhaustLowpass);
        g.connect(intakeHighShelf);
        src.start(now);
        return { src, gain: g };
      });

      if (prof.useAlt && pack.alt) {
        const altSrc = this.ctx.createBufferSource();
        altSrc.buffer = pack.alt;
        altSrc.loop = true;
        altSrc.playbackRate.value = prof.pitchScale * 0.92;
        const altGain = this.ctx.createGain();
        altGain.gain.value = 0.18;
        altSrc.connect(altGain);
        altGain.connect(intakeHighShelf);
        altSrc.start(now);
        sampleLoops.push({ src: altSrc, gain: altGain, isAlt: true });
      }

      // Mute procedural oscillators when real recorded RPM loops are active
      intakeGain.gain.setValueAtTime(0, now);
      exhaustGain.gain.setValueAtTime(0, now);
      this.activeSampleNodes = { sampleLoops, exhaustLowpass, intakeHighShelf };
    } else {
      this.activeSampleNodes = null;
    }

    this.engineNodes = {
      prof,
      hasRecordedLoops: !!sampleLoops,
      intakeOscA, intakeOscB, intakeFilter, intakeGain,
      exhaustOsc, subPulseOsc, exhaustFilter, exhaustGain, lopeOsc, lopeGain,
      exhaustNoise, exNoiseFilt, exNoiseGain,
      turboOsc, turboGain,
      tyreNoise, tyreGain,
      nitroNoise, nitroFilter, nitroGain,
      windNoise, windGain
    };
  }

  updateEngine({ rpm = 1500, speedRatio = 0, throttle = false, nitro = false, driftIntensity = 0, raining = false }) {
    if (!this.engineNodes || !this.ctx) return;
    const n = this.engineNodes;
    const p = n.prof;
    const now = this.ctx.currentTime;

    const rpmNorm = Math.max(0, Math.min(1, (rpm - 1000) / 8000));
    const freq = p.baseFreq + rpmNorm * (p.maxFreq - p.baseFreq) * (nitro ? 1.15 : 1.0);

    // 1. Real Recorded RPM Sample Crossfading (6 bands: 0..5)
    if (n.hasRecordedLoops && this.activeSampleNodes) {
      const { sampleLoops, exhaustLowpass, intakeHighShelf } = this.activeSampleNodes;
      const bandPos = rpmNorm * 5; // 0.0 .. 5.0
      const masterBoost = (0.55 + (throttle ? 0.35 : 0.0) + (nitro ? 0.2 : 0));

      for (let i = 0; i < 6; i++) {
        const dist = Math.abs(bandPos - i);
        const weight = Math.max(0, 1 - dist);
        const targetGain = weight * masterBoost;
        const rate = p.pitchScale * (0.90 + (bandPos - i) * 0.14) * (nitro ? 1.08 : 1.0);
        sampleLoops[i].gain.gain.setTargetAtTime(targetGain, now, 0.045);
        sampleLoops[i].src.playbackRate.setTargetAtTime(Math.max(0.5, Math.min(2.0, rate)), now, 0.045);
      }
      if (sampleLoops[6]?.isAlt) {
        sampleLoops[6].gain.gain.setTargetAtTime(0.14 + rpmNorm * 0.28, now, 0.05);
        sampleLoops[6].src.playbackRate.setTargetAtTime(p.pitchScale * (0.85 + rpmNorm * 0.35), now, 0.05);
      }
      exhaustLowpass.frequency.setTargetAtTime(p.exhaustHz * (0.75 + rpmNorm * 1.4), now, 0.05);
      intakeHighShelf.frequency.setTargetAtTime(p.intakeHz * (0.65 + rpmNorm * 1.1), now, 0.05);
    } else {
      // Fallback procedural frequency tracking
      n.intakeOscA.frequency.setTargetAtTime(freq * 2.0, now, 0.045);
      n.intakeOscB.frequency.setTargetAtTime(freq * 2.01, now, 0.045);
      n.intakeFilter.frequency.setTargetAtTime(p.intakeHz * (0.55 + rpmNorm * 1.45), now, 0.05);
      n.intakeGain.gain.setTargetAtTime(0.16 + (throttle ? 0.34 : 0.06) + rpmNorm * 0.20, now, 0.05);

      n.exhaustOsc.frequency.setTargetAtTime(freq, now, 0.04);
      n.subPulseOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
      n.exhaustFilter.frequency.setTargetAtTime(
        p.exhaustHz * (0.65 + rpmNorm * 1.65 + (throttle ? 0.45 : 0) + (nitro ? 0.4 : 0)),
        now,
        0.045
      );
      n.exhaustGain.gain.setTargetAtTime(0.32 + (throttle ? 0.36 : 0.08) + rpmNorm * 0.22, now, 0.045);
      n.lopeGain.gain.setTargetAtTime((1 - rpmNorm) * 0.09, now, 0.08);
    }

    // Exhaust airflow breath
    n.exNoiseFilt.frequency.setTargetAtTime(240 + rpmNorm * 950 + (nitro ? 600 : 0), now, 0.05);
    n.exNoiseGain.gain.setTargetAtTime(0.06 + rpmNorm * 0.22 + (throttle ? 0.14 : 0), now, 0.05);

    // Turbo spool + Hybrid electric whine
    const turboFreq = 900 + rpmNorm * 2800 + speedRatio * 900;
    n.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.06);
    const whineAmt = Math.max(p.turbo * (throttle ? 0.08 : 0.02) * rpmNorm, p.ev * speedRatio * 0.11);
    n.turboGain.gain.setTargetAtTime(whineAmt, now, 0.06);

    // Trigger deceleration exhaust overrun crackles & turbo blow-off when lifting off throttle at high RPM!
    if (this.lastThrottle && !throttle && rpmNorm > 0.48) {
      this.playExhaustPop(p.crackle);
      if (p.turbo > 0.5) this.playTurboBlowOff();
    }
    this.lastThrottle = throttle;

    // Tyre screech
    n.tyreGain.gain.setTargetAtTime(Math.min(0.45, driftIntensity * 0.36), now, 0.04);

    // Nitro jet roar
    n.nitroFilter.frequency.setTargetAtTime(420 + speedRatio * 680, now, 0.06);
    n.nitroGain.gain.setTargetAtTime(nitro ? 0.46 : 0.0, now, 0.05);

    // Wind & rain ambience
    const ambGain = Math.min(0.24, speedRatio * 0.15 + (raining ? 0.08 : 0));
    n.windGain.gain.setTargetAtTime(ambGain, now, 0.08);
  }

  playExhaustPop(intensity = 0.8) {
    if (!this.ctx || !this.unlocked || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const burstCount = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < burstCount; i++) {
      const t = now + i * (0.055 + Math.random() * 0.04);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(190 + Math.random() * 140, t);
      filt.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32 * intensity, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.exhaustMasterGain);
      src.start(t);
      src.stop(t + 0.09);
    }
  }

  playTurboBlowOff() {
    if (!this.ctx || !this.unlocked || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(3200, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
    filt.Q.value = 4.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.engineMasterGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  stopEngine() {
    if (this.activeSampleNodes) {
      for (const item of this.activeSampleNodes.sampleLoops) {
        try { item.src.stop(); } catch { /* noop */ }
      }
      this.activeSampleNodes = null;
    }
    if (!this.engineNodes) return;
    const n = this.engineNodes;
    [
      n.intakeOscA, n.intakeOscB, n.exhaustOsc, n.subPulseOsc, n.lopeOsc,
      n.turboOsc, n.exhaustNoise, n.tyreNoise, n.nitroNoise, n.windNoise
    ].forEach((node) => {
      try { node.stop(); } catch { /* noop */ }
    });
    this.engineNodes = null;
  }

  playGearShift() {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.095);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.exhaustMasterGain);
    osc.start(now);
    osc.stop(now + 0.12);
    this.playExhaustPop(0.55);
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
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.26);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  playCollision(intensity = 1.0) {
    if (!this.ctx || !this.unlocked || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(680, now);
    filt.frequency.exponentialRampToValueAtTime(75, now + 0.30);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5 * Math.min(1, intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.34);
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
    const pack = this.samplePacks.get('core_recorded');
    if (pack?.start) {
      const startSrc = this.ctx.createBufferSource();
      startSrc.buffer = pack.start;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.85, now);
      startSrc.connect(g);
      g.connect(this.exhaustMasterGain);
      startSrc.start(now);
      return;
    }
    const prof = ENGINE_PROFILES.v12_hyper;
    const wave = this.getEngineWave('v12_hyper', prof);

    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    osc.setPeriodicWave(wave);
    sub.type = 'triangle';

    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(245, now + 1.05);
    osc.frequency.exponentialRampToValueAtTime(95, now + 1.85);
    sub.frequency.setValueAtTime(26, now);
    sub.frequency.exponentialRampToValueAtTime(122, now + 1.05);
    sub.frequency.exponentialRampToValueAtTime(48, now + 1.85);

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeWarmExhaustCurve(18);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(280, now);
    filt.frequency.exponentialRampToValueAtTime(1850, now + 1.05);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

    osc.connect(shaper);
    sub.connect(shaper);
    shaper.connect(filt);
    filt.connect(g);
    g.connect(this.exhaustMasterGain);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 2.15);
    sub.stop(now + 2.15);
    setTimeout(() => this.playExhaustPop(0.9), 1150);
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
      filt.frequency.setValueAtTime(340, now);
      filt.frequency.exponentialRampToValueAtTime(120, now + 0.18);
      g.gain.setValueAtTime(0.22, now);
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
